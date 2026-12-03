import { spawnSync } from 'node:child_process';
import { renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('../static/locations.v1.json', import.meta.url);
const pending = new URL(`../static/.locations.v1.${process.pid}.tmp`, import.meta.url);

// psql reads its destination and credentials through standard libpq connection settings.
const seed = String.raw`
begin;

create temp table location_csv (
  level public.location_level not null,
  parent_slug text,
  name_bn text not null,
  name_en text not null,
  ward_no integer
) on commit drop;
\copy location_csv(level,parent_slug,name_bn,name_en,ward_no) from 'data/locations.csv' with (format csv, header match)

create temp table location_seed on commit drop as
select level, nullif(btrim(parent_slug), '') as parent_slug, btrim(name_bn) as name_bn,
  btrim(name_en) as name_en, ward_no,
  btrim(regexp_replace(lower(btrim(name_en)), '[^a-z0-9]+', '-', 'g'), '-') as slug
from location_csv;
alter table location_seed add primary key (slug);

do $$
declare
  seed_row record;
  imported integer := 0;
begin
  for seed_row in
    with recursive ordered as (
      select seed.*, 0 as depth from location_seed seed where seed.parent_slug is null
      union all
      select seed.*, parent.depth + 1
      from location_seed seed join ordered parent on seed.parent_slug = parent.slug
    )
    select * from ordered order by depth, slug
  loop
    -- Preserve the ID of existing slugs and give new seed rows repeatable IDs across environments.
    insert into public.locations (id, parent_id, level, name_bn, name_en, display_bn, display_en, slug, ward_no)
    values (
      md5('egra-community/location/' || seed_row.slug)::uuid,
      (select id from public.locations where slug = seed_row.parent_slug),
      seed_row.level, seed_row.name_bn, seed_row.name_en, seed_row.name_bn, seed_row.name_en,
      seed_row.slug, seed_row.ward_no
    )
    on conflict (slug) do update set
      parent_id = excluded.parent_id, level = excluded.level,
      name_bn = excluded.name_bn, name_en = excluded.name_en,
      display_bn = excluded.display_bn, display_en = excluded.display_en,
      ward_no = excluded.ward_no;
    imported := imported + 1;
  end loop;

  if imported = 0 or imported <> (select count(*) from location_seed) then
    raise exception 'Location CSV is empty or includes an unknown parent or cycle';
  end if;
end;
$$;

select jsonb_build_object(
  'version', 1,
  'locations', coalesce(jsonb_agg(to_jsonb(locations) order by path), '[]'::jsonb)
) from public.locations;
commit;
`;

const result = spawnSync('psql', ['-XqAt', '-w', '-v', 'ON_ERROR_STOP=1'], {
  cwd: root,
  input: seed,
  encoding: 'utf8',
  maxBuffer: 32 * 1024 * 1024
});

if (result.error) throw result.error;
if (result.status !== 0) {
  process.stderr.write(result.stderr);
  process.exit(result.status ?? 1);
}

const tree = JSON.parse(result.stdout);
writeFileSync(pending, JSON.stringify(tree) + '\n');
renameSync(pending, output);
console.log(`Exported ${tree.locations.length} locations to static/locations.v1.json.`);
