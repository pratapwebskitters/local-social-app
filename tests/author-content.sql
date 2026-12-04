reset role;
insert into public.post_media (post_id, kind, image_slot, object_path) values
  ('63000000-0000-0000-0000-000000000001', 'image', 1, '62000000-0000-0000-0000-000000000002/remove.webp'),
  ('63000000-0000-0000-0000-000000000001', 'image', 2, '62000000-0000-0000-0000-000000000002/keep.webp');
select pg_temp.assert(public.is_public_post_image('62000000-0000-0000-0000-000000000002/remove.webp'),
  'An active image is public through the media proxy check');
insert into public.reports (post_id, reporter_id, reason) values
  ('63000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001', 'spam');

set local role authenticated;
select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000001', true);
do $$
begin
  begin
    perform public.author_edit_post('63000000-0000-0000-0000-000000000001', null, 'Spoofed', 'events');
    raise exception 'Unexpected other-user edit';
  exception when sqlstate 'PEG01' then null; end;
  begin
    perform public.author_remove_post('63000000-0000-0000-0000-000000000001');
    raise exception 'Unexpected other-user deletion';
  exception when sqlstate 'PEG01' then null; end;
  begin
    perform public.author_remove_comment('64000000-0000-0000-0000-000000000001',
      '63000000-0000-0000-0000-000000000001');
    raise exception 'Unexpected other-user comment deletion';
  exception when sqlstate 'PEG01' then null; end;
end
$$;

select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000002', true);
select public.author_edit_post('63000000-0000-0000-0000-000000000001', ' Updated ', ' Updated event ', 'news',
  array['62000000-0000-0000-0000-000000000002/remove.webp']);
select pg_temp.assert(not public.is_public_post_image('62000000-0000-0000-0000-000000000002/remove.webp'),
  'Removing an attachment invalidates the media proxy check');
select pg_temp.assert(
  (select title = 'Updated' and body = 'Updated event' and edited_at is not null and category = 'news'
      and scope_location_id = '61000000-0000-0000-0000-000000000002'
   from public.posts where id = '63000000-0000-0000-0000-000000000001'),
  'Author can edit inside 24 hours and cannot alter scope');
select pg_temp.assert(
  (select (item->>'comment_count')::int = 1 from public.list_feed('news') where item->>'body' = 'Updated event'),
  'Changing category preserves comments');
select pg_temp.assert(not exists (select from public.post_revisions), 'Authors cannot read revisions');
do $$
begin
  begin
    perform public.author_edit_post('63000000-0000-0000-0000-000000000001', null, 'fuck', 'news');
    raise exception 'Unexpected abusive edit';
  exception when sqlstate 'PAB01' then null; end;
end
$$;

reset role;
select pg_temp.assert(
  (select count(*) = 1 and min(body) = 'Subdivision event'
    from public.post_revisions where post_id = '63000000-0000-0000-0000-000000000001'),
  'The prior revision is saved and rejected edits do not leave revisions');
update public.profiles set role = 'admin' where id = '62000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000001', true);
select pg_temp.assert(
  (select count(*) = 1 from public.post_revisions where post_id = '63000000-0000-0000-0000-000000000001'),
  'An admin can read the revision');
reset role;
update auth.users set created_at = now() - interval '1 day' where id = '62000000-0000-0000-0000-000000000002';
insert into egra_private.daily_post_usage(account_id, day, used)
values ('62000000-0000-0000-0000-000000000002', (now() at time zone 'Asia/Kolkata')::date, 3)
on conflict (account_id,day) do update set used=excluded.used;
set local role authenticated;
select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000002', true);
do $$
begin
  begin
    perform public.author_edit_post('63000000-0000-0000-0000-000000000001', null, 'Over limit', 'news');
    raise exception 'Unexpected edit above rate limit';
  exception when sqlstate 'PEG04' then null; end;
end
$$;
reset role;
update public.posts set created_at = now() - interval '25 hours' where id = '63000000-0000-0000-0000-000000000001';
update public.posts set is_hidden = true where id = '63000000-0000-0000-0000-000000000002';
set local role authenticated;
do $$
begin
  begin
    perform public.author_edit_post('63000000-0000-0000-0000-000000000001', null, 'Expired', 'events');
    raise exception 'Unexpected expired edit';
  exception when sqlstate 'PEG03' then null; end;
  begin
    perform public.author_edit_post('63000000-0000-0000-0000-000000000002', null, 'Hidden', 'events');
    raise exception 'Unexpected hidden edit';
  exception when sqlstate 'PEG02' then null; end;
  begin
    delete from public.posts where id = '63000000-0000-0000-0000-000000000001';
    raise exception 'Unexpected direct physical deletion';
  exception when insufficient_privilege then null; end;
end
$$;

select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000003', true);
select public.author_edit_comment('64000000-0000-0000-0000-000000000001',
  '63000000-0000-0000-0000-000000000001', ' Revised comment ');
select pg_temp.assert(
  (select edited_at is not null and body = 'Revised comment' from public.comments
   where id = '64000000-0000-0000-0000-000000000001'), 'Comment edits are normalized and dated');
reset role;
update public.comments set created_at = now() - interval '16 minutes' where id = '64000000-0000-0000-0000-000000000001';
set local role authenticated;
do $$
begin
  begin
    perform public.author_edit_comment('64000000-0000-0000-0000-000000000001',
      '63000000-0000-0000-0000-000000000001', 'Expired');
    raise exception 'Unexpected expired comment edit';
  exception when sqlstate 'PEG03' then null; end;
end
$$;
select public.author_remove_comment('64000000-0000-0000-0000-000000000001', '63000000-0000-0000-0000-000000000001');
select pg_temp.assert(
  (select (item->>'comment_count')::int = 0 from public.list_feed('news') where item->>'body' = 'Updated event'),
  'Deleted and hidden comments are excluded from counts');

select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000002', true);
select public.author_remove_post('63000000-0000-0000-0000-000000000001');
select pg_temp.assert(not exists (select from public.posts where id = '63000000-0000-0000-0000-000000000001'),
  'The author cannot read the deleted post via REST');
select pg_temp.assert(not exists (select from public.list_feed(null) where item->>'body' = 'Updated event'),
  'The deleted post is absent from the feed');
select pg_temp.assert(not public.is_public_post_image('62000000-0000-0000-0000-000000000002/keep.webp'),
  'Soft deletion invalidates the remaining image at the media proxy');
reset role;
select pg_temp.assert(exists (select from public.reports where post_id = '63000000-0000-0000-0000-000000000001'),
  'Soft deletion preserves reports');
select pg_temp.assert(public.purge_deleted_content(array['63000000-0000-0000-0000-000000000001'::uuid]) = 0,
  'The purge leaves recent deletions');
update public.posts set deleted_at = now() - interval '31 days' where id = '63000000-0000-0000-0000-000000000001';
select pg_temp.assert(public.purge_deleted_content(array['63000000-0000-0000-0000-000000000001'::uuid]) = 1,
  'The purge removes the old deletion');
select pg_temp.assert(not exists (select from public.post_revisions where post_id = '63000000-0000-0000-0000-000000000001'),
  'Permanent purge removes revision history');
