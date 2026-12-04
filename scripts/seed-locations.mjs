import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parseLocations } from './lib/location-data.mjs';
import { runSql, sqlJson } from './lib/seed-csv.mjs';

const output = new URL('../static/locations.v2.json', import.meta.url);
const pending = new URL(`../static/.locations.v2.${process.pid}.tmp`, import.meta.url);

try {
  const csv = readFileSync(new URL('../data/locations.csv', import.meta.url), 'utf8');
  const locations = parseLocations(csv, { prod: process.argv.includes('--prod') });
  const unverified = locations.filter(({ bn_verified }) => !bn_verified).length;
  if (unverified) console.warn(`Warning: ${unverified} locations have unverified Bengali names.`);

  const seed = `
begin;
create temp table location_seed on commit drop as
select value as row, ordinal
from jsonb_array_elements(${sqlJson(locations)}) with ordinality as seed(value, ordinal);

do $$
declare
  location record;
begin
  for location in
    select (jsonb_populate_record(null::public.locations, seed.row)).*, seed.row->>'parent_slug' as parent_slug
    from location_seed seed order by ordinal
  loop
    insert into public.locations (id, parent_id, level, name_bn, name_en, display_bn, display_en,
      slug, ward_no, is_launch_zone, is_placeholder, bn_verified)
    values (md5('egra-community/location/' || location.slug)::uuid,
      (select id from public.locations where slug = location.parent_slug),
      location.level, location.name_bn, location.name_en, location.display_bn, location.display_en,
      location.slug, location.ward_no, location.is_launch_zone, location.is_placeholder, location.bn_verified)
    on conflict (slug) do update set
      parent_id = excluded.parent_id, level = excluded.level, name_bn = excluded.name_bn, name_en = excluded.name_en,
      display_bn = excluded.display_bn, display_en = excluded.display_en, ward_no = excluded.ward_no,
      is_launch_zone = excluded.is_launch_zone, is_placeholder = excluded.is_placeholder, bn_verified = excluded.bn_verified;

    if (select path from public.locations where slug = location.slug) <> location.path then
      raise exception 'Unexpected database path for slug %', location.slug;
    end if;
  end loop;
end;
$$;

select jsonb_build_object('version', 2, 'locations', jsonb_agg(to_jsonb(l) order by l.path))
from public.locations l join location_seed s on l.slug = s.row->>'slug';
commit;
`;
  const tree = JSON.parse(runSql(seed));
  writeFileSync(pending, JSON.stringify(tree) + '\n');
  renameSync(pending, output);
  console.log(`Exported ${tree.locations.length} locations to static/locations.v2.json.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
