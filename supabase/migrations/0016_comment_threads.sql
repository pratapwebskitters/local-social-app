alter table public.comments
  add column parent_comment_id uuid references public.comments(id) on delete cascade,
  add column reply_to_name text;

create index comments_top_thread_idx on public.comments(post_id, created_at, id) where parent_comment_id is null;
create index comments_replies_idx on public.comments(parent_comment_id, created_at, id)
  where parent_comment_id is not null;

grant insert (parent_comment_id) on public.comments to authenticated;

create function egra_private.thread_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  addressed public.comments;
  root public.comments;
begin
  if tg_op = 'UPDATE' then
    if (new.post_id, new.parent_comment_id, new.reply_to_name) is distinct from
       (old.post_id, old.parent_comment_id, old.reply_to_name) then
      raise exception 'Comment thread is immutable' using errcode = 'PEG05';
    end if;
    return new;
  end if;

  new.reply_to_name := null;
  if new.parent_comment_id is null then return new; end if;
  select * into addressed from public.comments where id = new.parent_comment_id
    and post_id = new.post_id and not is_hidden and deleted_at is null for share;
  if not found then raise exception 'Reply target unavailable' using errcode = 'PEG05'; end if;

  if addressed.parent_comment_id is not null then
    select * into root from public.comments where id = addressed.parent_comment_id
      and post_id = new.post_id and parent_comment_id is null and not is_hidden for share;
    if not found then raise exception 'Reply thread unavailable' using errcode = 'PEG05'; end if;
    select display_name into new.reply_to_name from public.public_profiles where id = addressed.author_id;
    new.parent_comment_id := root.id;
  end if;

  perform egra_private.author_edit_slot(new.author_id);
  return new;
end
$$;

create trigger thread_comment before insert or update of post_id, parent_comment_id, reply_to_name
  on public.comments for each row execute function egra_private.thread_comment();
revoke all on function egra_private.thread_comment() from public, anon, authenticated;

create function egra_private.comment_thread_open(target_parent uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select target_parent is null or exists (
    select 1 from public.comments where id = target_parent and not is_hidden and parent_comment_id is null
  )
$$;
revoke all on function egra_private.comment_thread_open(uuid) from public;
grant execute on function egra_private.comment_thread_open(uuid) to anon, authenticated;

create or replace function egra_private.is_comment_public(target_comment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.comments where id = target_comment and not is_hidden
    and deleted_at is null and egra_private.is_post_public(post_id)
    and egra_private.comment_thread_open(parent_comment_id))
$$;

-- Readers cannot retrieve replies under moderator-hidden roots, including their own replies.
-- Moderators retain their separate scoped access for review.
alter policy comments_read on public.comments using (
  egra_private.can_review_post(post_id) or (deleted_at is null
    and egra_private.comment_thread_open(parent_comment_id) and (
      (not is_hidden and egra_private.is_post_public(post_id))
      or (author_id = (select auth.uid()) and exists (select 1 from public.posts where id = post_id))
    ))
);

-- Root markers expose no original text or author. A deleted root stays as a marker
-- while it has children; a moderator-hidden root never exposes its replies here.
create function public.list_comment_threads(target_post uuid,
  top_page integer default 1, expanded_root uuid default null, reply_page integer default 1,
  focus_comment uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with children as materialized (
    select parent_comment_id as root_id, count(*)::integer as total
    from public.comments where post_id = target_post and parent_comment_id is not null
      and deleted_at is null and not is_hidden
    group by parent_comment_id
  ),
  roots as materialized (
    select c.*, coalesce(ch.total, 0) as reply_count,
      row_number() over (order by c.created_at, c.id) as position
    from public.comments c left join children ch on ch.root_id = c.id
    where c.post_id = target_post and c.parent_comment_id is null
      and ((not c.is_hidden and c.deleted_at is null) or ch.total > 0)
  ),
  focus as (
    select c.id, c.parent_comment_id, c.created_at, r.position
    from public.comments c join roots r on r.id = coalesce(c.parent_comment_id, c.id)
    where c.id = focus_comment and c.post_id = target_post
      and not c.is_hidden and c.deleted_at is null and not r.is_hidden
  ),
  selection as (
    select coalesce(((focus.position - 1) / 20 + 1)::int, greatest(top_page, 1)) as top_number,
      coalesce(focus.parent_comment_id, expanded_root) as expanded,
      case when focus.parent_comment_id is not null then (
        select (count(*) / 5 + 1)::int from public.comments c where c.parent_comment_id = focus.parent_comment_id
          and c.deleted_at is null and not c.is_hidden and (c.created_at, c.id) < (focus.created_at, focus.id)
      ) else greatest(reply_page, 1) end as reply_number,
      focus.id as focus_id
    from (select 1) seed left join focus on true
  ),
  root_page as (
    select r.* from roots r cross join selection s
    where r.position > (s.top_number::bigint - 1) * 20 and r.position <= s.top_number::bigint * 20
  )
  select case when not egra_private.is_post_public(target_post) then null else jsonb_build_object(
    'topPage', s.top_number, 'replyPage', s.reply_number, 'expandedRoot', s.expanded,
    'moreTop', exists(select 1 from roots r where r.position > s.top_number::bigint * 20),
    'total', (select count(*) + coalesce(sum(r.reply_count),0) from roots r
      where not r.is_hidden) - (select count(*) from roots r where r.deleted_at is not null and not r.is_hidden),
    'focusName', (select p.display_name from public.comments c join public.public_profiles p on p.id = c.author_id
      where c.id = s.focus_id),
    'threads', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'created_at', r.created_at,
        'edited_at', case when not r.is_hidden and r.deleted_at is null then r.edited_at end,
        'body', case when not r.is_hidden and r.deleted_at is null then r.body end,
        'author_name', case when not r.is_hidden and r.deleted_at is null then p.display_name end,
        'ownedByMe', not r.is_hidden and r.deleted_at is null and coalesce(r.author_id = (select auth.uid()), false),
        'placeholder', case when r.is_hidden then 'removed' when r.deleted_at is not null then 'deleted' end,
        'replyCount', case when r.is_hidden then 0 else r.reply_count end,
        'replies', case when r.id = s.expanded and not r.is_hidden then coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', c.id, 'body', c.body, 'created_at', c.created_at, 'edited_at', c.edited_at,
            'author_name', a.display_name, 'reply_to_name', c.reply_to_name,
            'ownedByMe', coalesce(c.author_id = (select auth.uid()), false)
          ) order by c.created_at, c.id)
          from (select * from public.comments c where c.parent_comment_id = r.id
            and not c.is_hidden and c.deleted_at is null
            order by c.created_at, c.id offset (s.reply_number::bigint - 1) * 5 limit 5) c
          join public.public_profiles a on a.id = c.author_id
        ), '[]'::jsonb) else '[]'::jsonb end
      ) order by r.position)
      from root_page r join public.public_profiles p on p.id = r.author_id
    ), '[]'::jsonb)
  ) end
  from selection s
$$;

revoke all on function public.list_comment_threads(uuid, integer, uuid, integer, uuid) from public;
grant execute on function public.list_comment_threads(uuid, integer, uuid, integer, uuid) to anon, authenticated;

create or replace function public.list_feed(
  feed_category public.post_category,
  cursor_rank integer default null,
  cursor_created_at timestamptz default null,
  cursor_id uuid default null
) returns table (scope_rank integer, item jsonb)
language sql stable security invoker set search_path = '' as $$
  with viewer as (
    select location.path from public.public_profiles profile
    join public.locations location on location.id = profile.location_id
    where profile.id = (select auth.uid())
  ),
  scopes as (
    select location.id,
      (row_number() over (order by length(location.path) desc) - 1)::integer as rank
    from public.locations location join viewer on viewer.path like location.path || '%'
    union all
    -- Guests have no neighborhood. Start at each launch subdivision, then include its ancestors.
    select location.id, case when location.level = 'subdivision' then 0 else 1 end
    from public.locations location
    where (select auth.uid()) is null
      and exists (
        select 1 from public.locations launch
        where launch.level = 'subdivision' and launch.is_launch_zone
          and launch.path like location.path || '%'
      )
  ),
  page as (
    select posts.*, scopes.rank
    from scopes
    cross join lateral (
      select post.* from public.posts post
      where post.deleted_at is null and not post.is_hidden and egra_private.is_post_public(post.id)
        and (feed_category is null or post.category = feed_category)
        and post.scope_location_id = scopes.id
        and (cursor_rank is null or scopes.rank > cursor_rank or
          (scopes.rank = cursor_rank and (post.created_at, post.id) < (cursor_created_at, cursor_id)))
      order by post.created_at desc, post.id desc limit 13
    ) posts
    order by scopes.rank, posts.created_at desc, posts.id desc limit 13
  )
  select page.rank,
    jsonb_build_object(
      'id', page.id, 'title', page.title, 'body', left(page.body, 500),
      'category', page.category, 'created_at', page.created_at, 'upvote_count', page.upvote_count,
      'like_count', page.upvote_count, 'comment_count', visible_comments.total,
      'liked_by_me', egra_private.feed_post_liked(page.id), 'view_count', page.view_count,
      'edited_at', page.edited_at, 'owned_by_me', page.author_id = (select auth.uid()),
      'scope_name', location.display_bn, 'scope_name_en', location.display_en, 'author_name', author.display_name,
      'images', coalesce(images.paths, '[]'::jsonb)
    )
  from page join public.locations location on location.id = page.scope_location_id
  join public.public_profiles author on author.id = page.author_id
  left join lateral (
    select jsonb_agg(media.object_path order by media.image_slot) paths
    from public.post_media media where media.post_id = page.id and media.kind = 'image' and media.removed_at is null
  ) images on true
  cross join lateral (
    select count(*) as total from public.comments comment
    where comment.post_id = page.id and not comment.is_hidden and comment.deleted_at is null
      and egra_private.comment_thread_open(comment.parent_comment_id)
  ) visible_comments
  order by page.rank, page.created_at desc, page.id desc
$$;

create or replace function public.purge_deleted_content(target_posts uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  delete from public.posts post
    where post.id = any(target_posts) and post.deleted_at < statement_timestamp() - interval '30 days'
    and not exists (
      select 1 from public.post_media media join storage.objects object
      on object.bucket_id = 'images' and object.name = media.object_path
      where media.post_id = post.id and media.kind = 'image'
    );
  get diagnostics removed = row_count;
  delete from public.comments where id in (
    select c.id from public.comments c where c.deleted_at < statement_timestamp() - interval '30 days'
      and not exists (select 1 from public.comments child where child.parent_comment_id = c.id)
    order by c.deleted_at, c.id limit 100
  );
  update public.comments set body = '–'
    where id in (
      select c.id from public.comments c where c.deleted_at < statement_timestamp() - interval '30 days'
        and c.body <> '–' and exists (select 1 from public.comments child where child.parent_comment_id = c.id)
      order by c.deleted_at, c.id limit 100
    );
  return removed;
end
$$;

create or replace function public.author_edit_comment(target uuid, parent_post uuid, new_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  previous public.comments;
begin
  if actor is null or egra_private.is_account_banned(actor) then
    raise exception 'Author access required' using errcode = '42501';
  end if;
  select * into previous from public.comments where id = target and post_id = parent_post
    and author_id = actor and deleted_at is null for update;
  if not found then raise exception 'Comment unavailable' using errcode = 'PEG01'; end if;
  if previous.is_hidden or not egra_private.is_post_public(parent_post)
    or not egra_private.comment_thread_open(previous.parent_comment_id) then
    raise exception 'Comment hidden' using errcode = 'PEG02';
  end if;
  if statement_timestamp() >= previous.created_at + interval '15 minutes' then
    raise exception 'Comment edit window expired' using errcode = 'PEG03';
  end if;
  perform egra_private.author_edit_slot(actor);
  update public.comments set body = new_body, edited_at = statement_timestamp() where id = target;
end
$$;
