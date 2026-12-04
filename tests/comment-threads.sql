insert into public.comments (id, post_id, author_id, body, created_at)
select (concat('66000000-0000-4000-8000-', lpad(number::text, 12, '0')))::uuid,
  '63000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000002',
  'Top level ' || number, now() - interval '1 hour' + number * interval '1 second'
from generate_series(1,21) number;

set local role authenticated;
select set_config('request.jwt.claim.sub', '62000000-0000-0000-0000-000000000001', true);
insert into public.comments (post_id, body, parent_comment_id)
values ('63000000-0000-0000-0000-000000000001', 'Direct reply', '66000000-0000-4000-8000-000000000001');
insert into public.comments (post_id, body, parent_comment_id)
select '63000000-0000-0000-0000-000000000001', 'Nested request', id
from public.comments where body = 'Direct reply' and post_id = '63000000-0000-0000-0000-000000000001';
select pg_temp.assert(
  (select parent_comment_id = '66000000-0000-4000-8000-000000000001' and reply_to_name = 'Ward User'
    from public.comments where body = 'Nested request' and post_id = '63000000-0000-0000-0000-000000000001'),
  'Replying to a reply flattens to the top-level parent and records its addressed display name');

do $$
begin
  begin
    insert into public.comments (post_id, body, parent_comment_id)
      values ('63000000-0000-0000-0000-000000000002', 'Cross post', '66000000-0000-4000-8000-000000000001');
    raise exception 'Accepted a cross-post reply';
  exception when sqlstate 'PEG05' then null; end;
  begin
    insert into public.comments (post_id, body, parent_comment_id)
      values ('63000000-0000-0000-0000-000000000001', 'fuck', '66000000-0000-4000-8000-000000000001');
    raise exception 'Accepted abusive reply';
  exception when sqlstate 'PAB01' then null; end;
end
$$;

insert into public.comments (post_id, body, parent_comment_id)
select '63000000-0000-0000-0000-000000000001', 'Extra reply ' || number,
  '66000000-0000-4000-8000-000000000001'::uuid from generate_series(1,4) number;

reset role;
update auth.users set created_at = now() - interval '2 days' where id = '62000000-0000-0000-0000-000000000001';
insert into egra_private.daily_post_usage(account_id, day, used)
values ('62000000-0000-0000-0000-000000000001', (now() at time zone 'Asia/Kolkata')::date, 3)
on conflict (account_id,day) do update set used=excluded.used;
set local role authenticated;
do $$
begin
  begin
    insert into public.comments (post_id, body, parent_comment_id)
      values ('63000000-0000-0000-0000-000000000001', 'Over the limit', '66000000-0000-4000-8000-000000000001');
    raise exception 'Accepted a reply above the rate limit';
  exception when sqlstate 'PEG04' then null; end;
end
$$;
reset role;
update public.profiles set is_banned = true where id = '62000000-0000-0000-0000-000000000001';
set local role authenticated;
do $$
begin
  begin
    insert into public.comments (post_id, body, parent_comment_id)
      values ('63000000-0000-0000-0000-000000000001', 'Banned reply', '66000000-0000-4000-8000-000000000001');
    raise exception 'Accepted a reply from a banned account';
  exception when insufficient_privilege then null; end;
end
$$;

select set_config('request.jwt.claim.sub', '', true);
set local role anon;
select pg_temp.assert((select jsonb_array_length(result->'threads') = 20 and (result->>'moreTop')::boolean
  and (result->>'total')::int = 27 and jsonb_array_length(result->'threads'->0->'replies') = 0
  from public.list_comment_threads('63000000-0000-0000-0000-000000000001') result),
  'Top-level comments paginate, replies default to collapsed, and total includes replies');
select pg_temp.assert((select jsonb_array_length(result->'threads'->0->'replies') = 5
  from public.list_comment_threads('63000000-0000-0000-0000-000000000001', 1, '66000000-0000-4000-8000-000000000001') result),
  'First reply page holds five comments');
select pg_temp.assert((select jsonb_array_length(result->'threads'->0->'replies') = 1
  from public.list_comment_threads('63000000-0000-0000-0000-000000000001', 1, '66000000-0000-4000-8000-000000000001', 2) result),
  'Second reply page holds the remaining comment');
select pg_temp.assert((select (result->>'topPage')::int = 2
  from public.list_comment_threads('63000000-0000-0000-0000-000000000001', 1, null, 1, '66000000-0000-4000-8000-000000000021') result),
  'Focusing a new comment resolves its top-level page');

reset role;
update public.comments set deleted_at = now() where id = '66000000-0000-4000-8000-000000000001';
set local role anon;
select pg_temp.assert((select result->'threads'->0->>'placeholder' = 'deleted'
  and result->'threads'->0->>'body' is null
  and jsonb_array_length(result->'threads'->0->'replies') = 5
  and (result->>'total')::int = 26
  from public.list_comment_threads('63000000-0000-0000-0000-000000000001', 1, '66000000-0000-4000-8000-000000000001') result),
  'Deleted roots are redacted and leave visible replies accessible');
select pg_temp.assert((select (item->>'comment_count')::int = 26
  from public.list_feed('events') where item->>'body' = 'Subdivision event'),
  'Feed count includes replies under the deleted placeholder');

reset role;
update public.comments set is_hidden = true where id = '66000000-0000-4000-8000-000000000001';
set local role anon;
select pg_temp.assert((select result->'threads'->0->>'placeholder' = 'removed'
  and (result->'threads'->0->>'replyCount')::int = 0 and (result->>'total')::int = 20
  from public.list_comment_threads('63000000-0000-0000-0000-000000000001', 1, '66000000-0000-4000-8000-000000000001') result),
  'Moderator-hidden roots display a marker and suppress their replies');
select pg_temp.assert((select (item->>'comment_count')::int = 20
  from public.list_feed('events') where item->>'body' = 'Subdivision event'),
  'Feed count excludes replies beneath moderator-hidden roots');
select pg_temp.assert(not exists (select 1 from public.comments where parent_comment_id = '66000000-0000-4000-8000-000000000001'),
  'RLS does not expose a moderator-hidden thread');
