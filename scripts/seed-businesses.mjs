import { readFileSync } from 'node:fs';
import { parseBusinesses } from './lib/business-data.mjs';
import { parseLocations } from './lib/location-data.mjs';
import { runSql, sqlJson } from './lib/seed-csv.mjs';

try {
  const locations = parseLocations(readFileSync(new URL('../data/locations.csv', import.meta.url), 'utf8'));
  const csv = readFileSync(new URL('../data/businesses.csv', import.meta.url), 'utf8');
  const listings = parseBusinesses(csv, locations, { prod: process.argv.includes('--prod') });
  const count = runSql(`
begin;
create temp table business_seed on commit drop as
select (jsonb_populate_record(null::public.businesses, seed.value)).*,
  seed.value->>'location_slug' as location_slug, (seed.value->>'line')::integer as line
from jsonb_array_elements(${sqlJson(listings)}) seed(value);

do $$
declare
  missing record;
begin
  select seed.line, seed.location_slug into missing from business_seed seed
  left join public.locations l on l.slug = seed.location_slug
  where l.id is null order by seed.line limit 1;
  if found then
    raise exception 'Line %: location "%" has not been imported', missing.line, missing.location_slug;
  end if;
end;
$$;

-- Keep IDs of listings created by the previous seed script.
update public.businesses business set listing_key = seed.listing_key
from business_seed seed where business.listing_key is null
  and business.id = md5('egra-community/business/' || seed.listing_key)::uuid;

with imported as (
  insert into public.businesses (id, listing_key, location_id, name_bn, name_en, category, address_bn, phone,
    whatsapp, landmark_bn, opening_hours, verified_level, is_featured, featured_until, is_placeholder)
  select md5('egra-community/business/' || seed.listing_key)::uuid, seed.listing_key, l.id,
    seed.name_bn, seed.name_en, seed.category, seed.address_bn, seed.phone, seed.whatsapp, seed.landmark_bn,
    seed.opening_hours, seed.verified_level, seed.is_featured, seed.featured_until, seed.is_placeholder
  from business_seed seed join public.locations l on l.slug = seed.location_slug
  on conflict (listing_key) do update set
    location_id = excluded.location_id, name_bn = excluded.name_bn, name_en = excluded.name_en,
    category = excluded.category, address_bn = excluded.address_bn, phone = excluded.phone,
    whatsapp = excluded.whatsapp, landmark_bn = excluded.landmark_bn, opening_hours = excluded.opening_hours,
    verified_level = excluded.verified_level, is_featured = excluded.is_featured,
    featured_until = excluded.featured_until, is_placeholder = excluded.is_placeholder
  returning id
)
select count(*) from imported;
commit;
`);
  console.log(`Imported ${count} business listings.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
