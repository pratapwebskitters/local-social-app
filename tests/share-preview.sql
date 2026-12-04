insert into storage.objects (bucket_id, name, owner_id, metadata) values
 ('images', '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001.webp',
  '62000000-0000-0000-0000-000000000001', '{"mimetype":"image/webp","size":20000}'),
 ('post-previews', '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg',
  '62000000-0000-0000-0000-000000000001', '{"mimetype":"image/jpeg","size":120000}'),
 ('images', '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000002.webp',
  '62000000-0000-0000-0000-000000000001', '{"mimetype":"image/webp","size":20000}'),
 ('post-previews', '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000002-og.jpg',
  '62000000-0000-0000-0000-000000000002', '{"mimetype":"image/jpeg","size":120000}');

insert into storage.objects (bucket_id, name, owner_id, metadata)
select bucket, '62000000-0000-0000-0000-000000000001/' || filename,
  '62000000-0000-0000-0000-000000000001', metadata::jsonb
from (values
  ('images', '67000000-0000-0000-0000-000000000003.webp', '{"mimetype":"image/webp","size":20000}'),
  ('images', '67000000-0000-0000-0000-000000000004.webp', '{"mimetype":"image/webp","size":20000}'),
  ('post-previews', '67000000-0000-0000-0000-000000000003-og.jpg', '{"mimetype":"image/jpeg","size":120000}')
) fixture(bucket, filename, metadata);

set local role authenticated;
select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000001', true);
select public.publish_post_with_preview('68000000-0000-0000-0000-000000000001', 'events',
 '61000000-0000-0000-0000-000000000002', 'Preview fixture', 'Body',
 array['62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001.webp'],
 '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg');
select public.publish_post_with_preview('68000000-0000-0000-0000-000000000002', 'events',
 '61000000-0000-0000-0000-000000000002', 'Unowned preview fixture', 'Body',
 array['62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000002.webp'],
 '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000002-og.jpg');

select public.publish_post_with_preview('68000000-0000-0000-0000-000000000003', 'events',
 '61000000-0000-0000-0000-000000000002', 'Two-photo fixture', 'Body',
 array['62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000003.webp',
       '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000004.webp'],
 '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000003-og.jpg');
select public.publish_post_with_preview('68000000-0000-0000-0000-000000000004', 'events',
 '61000000-0000-0000-0000-000000000002', 'No-photo fixture', 'Body',
 array[]::text[], '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000003-og.jpg');
select pg_temp.assert(
  (select count(*) filter(where kind='image') = 2 and count(*) filter(where kind='og' and image_slot is null) = 1
   from public.post_media where post_id = '68000000-0000-0000-0000-000000000003'),
  'Two display photos and one separate preview fit the two-photo cap');
select pg_temp.assert(
  (select jsonb_array_length(item->'images') = 2 from public.list_feed('events') where
    item->>'id' = '68000000-0000-0000-0000-000000000003'), 'Only two display photos appear in the feed');
select pg_temp.assert(
  not exists(select 1 from public.post_media where post_id = '68000000-0000-0000-0000-000000000004'),
  'A post with no display photo cannot attach a preview');
savepoint before_two_photo_edit;
select public.author_edit_post('68000000-0000-0000-0000-000000000003', 'Edited two-photo fixture', 'Body', 'events',
  array['62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000004.webp']);
select pg_temp.assert(public.is_public_post_image(
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000003-og.jpg'),
  'Removing the second image preserves the first image preview');
rollback to before_two_photo_edit;

savepoint before_two_photo_reorder;
reset role;
-- Use a temporary unique path to simulate a privileged reorder. The author UI cannot reorder.
update public.post_media set object_path =
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000009.webp'
where post_id='68000000-0000-0000-0000-000000000003' and image_slot=1;
update public.post_media set object_path =
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000003.webp'
where post_id='68000000-0000-0000-0000-000000000003' and image_slot=2;
update public.post_media set object_path =
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000004.webp'
where post_id='68000000-0000-0000-0000-000000000003' and image_slot=1;
select pg_temp.assert(not public.is_public_post_image(
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000003-og.jpg'),
  'Changing the first source invalidates the old preview');
rollback to before_two_photo_reorder;

select pg_temp.assert(
  (select count(*) = 1 from public.post_media where post_id = '68000000-0000-0000-0000-000000000001'
    and kind = 'og' and image_slot is null), 'Publication attaches exactly one separate preview');
select pg_temp.assert(
  (select count(*) = 1 and bool_and(kind = 'image') from public.post_media where
    post_id = '68000000-0000-0000-0000-000000000002'), 'An unowned variant is ignored and the post still publishes');
select pg_temp.assert(
  (select jsonb_array_length(item->'images') = 1 from public.list_feed('events') where
    item->>'id' = '68000000-0000-0000-0000-000000000001'), 'The preview does not appear as a body image');
select pg_temp.assert(public.is_public_post_image(
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg'),
  'The preview is public for a visible post');

reset role;
update public.posts set is_hidden = true where id = '68000000-0000-0000-0000-000000000001';
select pg_temp.assert(not public.is_public_post_image(
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg'),
  'Hidden post previews are private');
update public.posts set is_hidden = false where id = '68000000-0000-0000-0000-000000000001';
update public.profiles set is_banned = true where id = '62000000-0000-0000-0000-000000000001';
select pg_temp.assert(not public.is_public_post_image(
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg'),
  'Banned author post previews are private');
update public.profiles set is_banned = false where id = '62000000-0000-0000-0000-000000000001';

savepoint before_retirement;
set local role authenticated;
select public.author_edit_post('68000000-0000-0000-0000-000000000001', 'Fixture edit', 'Body', 'events',
  array['62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001.webp']);
select pg_temp.assert(not public.is_public_post_image(
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg'),
  'Removing a body image retires the preview too');
select pg_temp.assert(not exists (select 1 from storage.objects where bucket_id = 'post-previews'
  and name = '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg'),
  'An author cannot download their retired preview');
select set_config('storage.operation', 'storage.object.delete', true);
select pg_temp.assert(exists (select 1 from storage.objects where bucket_id = 'post-previews'
  and name = '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg'),
  'Only the Storage delete operation can look up the retired preview as its author');
rollback to before_retirement;

set local role authenticated;
select public.author_remove_post('68000000-0000-0000-0000-000000000001');
select pg_temp.assert(not public.is_public_post_image(
  '62000000-0000-0000-0000-000000000001/67000000-0000-0000-0000-000000000001-og.jpg'),
  'Soft-deleted post previews are private');
reset role;
update public.posts set deleted_at = now() - interval '31 days' where id = '68000000-0000-0000-0000-000000000001';
select pg_temp.assert(
  (select cardinality(image_paths) = 2 from public.expired_post_media() where post_id = '68000000-0000-0000-0000-000000000001'),
  'Purge lists both the body image and the preview');
select pg_temp.assert(public.purge_deleted_content(array['68000000-0000-0000-0000-000000000001'::uuid]) = 0,
  'Purge refuses to remove a post until its Storage objects have been removed');
