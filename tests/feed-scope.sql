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

reset role;
insert into public.comments(id, post_id, author_id, body) values
  ('64000000-0000-0000-0000-000000000001', '63000000-0000-0000-0000-000000000001',
   '62000000-0000-0000-0000-000000000003', 'A visible comment'),
  ('64000000-0000-0000-0000-000000000002', '63000000-0000-0000-0000-000000000001',
   '62000000-0000-0000-0000-000000000003', 'Another visible comment');

set local role authenticated;
insert into public.upvotes (post_id) values ('63000000-0000-0000-0000-000000000001');
insert into public.upvotes (post_id) values ('63000000-0000-0000-0000-000000000001')
on conflict (post_id, user_id) do nothing;

select pg_temp.assert(
  (select (item->>'like_count')::int = 1 and (item->>'comment_count')::int = 2
    and (item->>'liked_by_me')::boolean and (item->>'view_count')::int = 0
   from public.list_feed('events') where item->>'body' = 'Subdivision event'),
  'Feed RPC includes one like, both comments, the viewer state, and views');

select pg_temp.assert(public.record_post_view('63000000-0000-0000-0000-000000000001'),
  'A signed-in reader can record the first view');
select pg_temp.assert(not public.record_post_view('63000000-0000-0000-0000-000000000001'),
  'A signed-in reader is deduplicated');

delete from public.upvotes where post_id = '63000000-0000-0000-0000-000000000001';
select pg_temp.assert(
  (select (item->>'like_count')::int = 0 and not (item->>'liked_by_me')::boolean
   from public.list_feed('events') where item->>'body' = 'Subdivision event'),
  'Removing a like updates the count and viewer state');

reset role;
update public.comments set is_hidden = true where id = '64000000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.assert(
  (select (item->>'comment_count')::int = 1
   from public.list_feed('events') where item->>'body' = 'Subdivision event'),
  'Feed excludes a hidden comment even for the signed-in author of that comment');

select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000002', true);
select pg_temp.assert(not public.record_post_view('63000000-0000-0000-0000-000000000001'),
  'The post author cannot record a view');

select set_config('request.jwt.claim.sub', '', true);
set local role anon;
select pg_temp.assert(public.record_post_view(
  '63000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000001'),
  'The guest browser records its first view today');
select pg_temp.assert(not public.record_post_view(
  '63000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000001'),
  'The guest browser cannot record a second view today');

reset role;
update egra_private.guest_post_views set view_day = view_day - 1
where browser_id = '65000000-0000-0000-0000-000000000001';
set local role anon;
select pg_temp.assert(public.record_post_view(
  '63000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000001'),
  'A past-day guest view does not block today');
select pg_temp.assert(
  (select (item->>'view_count')::int = 3 and not (item->>'liked_by_me')::boolean
   from public.list_feed('events') where item->>'body' = 'Subdivision event'),
  'Guest feed returns the accumulated view count and a false liked state');

reset role;
update public.feature_flags set enabled = false where key = 'view_counts';
set local role anon;
select pg_temp.assert(not public.record_post_view(
  '63000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000002'),
  'Disabling the flag prevents new views');

reset role;
update public.profiles set is_banned = true where id = '62000000-0000-0000-0000-000000000002';
update public.posts set is_hidden = true where id = '63000000-0000-0000-0000-000000000006';
set local role anon;
select pg_temp.assert(
  not exists (select 1 from public.list_feed(null)
    where item->>'body' in ('Subdivision event', 'Subdivision news')),
  'Hidden posts and banned-author posts stay off the feed');

rollback;
