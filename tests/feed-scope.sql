begin;

create function pg_temp.assert(ok boolean, label text) returns void
language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Feed assertion failed: %', label; end if;
end;
$$;

insert into public.locations(id, parent_id, level, name_bn, name_en, display_bn, display_en, slug, is_launch_zone)
select id::uuid, parent_id::uuid, level::public.location_level, slug, slug, slug, slug, slug, launch
from (values
  ('61000000-0000-0000-0000-000000000001', null, 'district', 'test-district', false),
  ('61000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000001', 'subdivision', 'test-subdivision', true),
  ('61000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000002', 'municipality', 'test-municipality', true),
  ('61000000-0000-0000-0000-000000000004', '61000000-0000-0000-0000-000000000003', 'ward', 'test-ward', true),
  ('61000000-0000-0000-0000-000000000005', '61000000-0000-0000-0000-000000000002', 'block', 'test-block', true),
  ('61000000-0000-0000-0000-000000000006', '61000000-0000-0000-0000-000000000005', 'gram_panchayat', 'test-gp-one', true),
  ('61000000-0000-0000-0000-000000000007', '61000000-0000-0000-0000-000000000005', 'gram_panchayat', 'test-gp-two', true)
) as items(id, parent_id, level, slug, launch);

insert into auth.users (id, created_at) values
  ('62000000-0000-0000-0000-000000000001', now() - interval '10 days'),
  ('62000000-0000-0000-0000-000000000002', now() - interval '10 days'),
  ('62000000-0000-0000-0000-000000000003', now() - interval '10 days');

insert into auth.identities (user_id, provider, provider_id, identity_data)
select id, 'google', id::text, jsonb_build_object('sub', id) from auth.users
where id in ('62000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000002',
  '62000000-0000-0000-0000-000000000003');

insert into public.profiles (id, display_name, location_id, consent_version) values
  ('62000000-0000-0000-0000-000000000001', 'Ward User', '61000000-0000-0000-0000-000000000004', 'v1'),
  ('62000000-0000-0000-0000-000000000002', 'First GP User', '61000000-0000-0000-0000-000000000006', 'v1'),
  ('62000000-0000-0000-0000-000000000003', 'Second GP User', '61000000-0000-0000-0000-000000000007', 'v1');

insert into public.posts (id, author_id, scope_location_id, category, body) values
  ('63000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000002', 'events', 'Subdivision event'),
  ('63000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000006', 'events', 'First GP event'),
  ('63000000-0000-0000-0000-000000000003', '62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000004', 'events', 'Ward event'),
  ('63000000-0000-0000-0000-000000000004', '62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000003', 'events', 'Municipality event'),
  ('63000000-0000-0000-0000-000000000005', '62000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000001', 'events', 'District event'),
  ('63000000-0000-0000-0000-000000000006', '62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000002', 'news', 'Subdivision news');

set local role anon;
select pg_temp.assert(
  (select array_agg(item->>'body' order by scope_rank) = array['Subdivision event', 'District event']
   from public.list_feed('events')),
  'Guests see the subdivision and district, never ward or GP posts');
select pg_temp.assert(
  (select array_agg(item->>'body') = array['Subdivision news'] from public.list_feed('news')),
  'The Events post stays off News');
select pg_temp.assert(
  (select array_agg(item->>'body' order by scope_rank, item->>'id' desc) =
    array['Subdivision news', 'Subdivision event', 'District event'] from public.list_feed(null)),
  'The unfiltered feed includes multiple categories without including narrower guest scopes');
select pg_temp.assert(
  (select array_agg(next.item->>'body' order by next.scope_rank, next.item->>'id' desc) =
    array['Subdivision event', 'District event']
    from public.list_feed(null) first
    cross join lateral public.list_feed(null, first.scope_rank, (first.item->>'created_at')::timestamptz,
      (first.item->>'id')::uuid) next
    where first.item->>'body' = 'Subdivision news'),
  'Unfiltered pagination crosses categories and scope ranks without duplicating the cursor');


set local role authenticated;
select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000001', true);
select pg_temp.assert(
  (select array_agg(item->>'body' order by scope_rank) =
    array['Ward event', 'Municipality event', 'Subdivision event', 'District event'] from public.list_feed('events')),
  'Ward users see their ward, then municipality, subdivision and district');
select pg_temp.assert(
  (select count(*) = 1 from public.list_feed(null) where item->>'body' = 'Subdivision event'),
  'The signed-in default feed includes the subdivision Events post');

select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000003', true);
select pg_temp.assert(
  (select array_agg(item->>'body' order by scope_rank) = array['Subdivision event', 'District event']
   from public.list_feed('events')),
  'Another GP sees the shared subdivision post and no posts scoped to the first GP');

rollback;
