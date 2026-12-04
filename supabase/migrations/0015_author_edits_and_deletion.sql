alter table public.posts add column edited_at timestamptz, add column deleted_at timestamptz;
alter table public.comments add column edited_at timestamptz, add column deleted_at timestamptz;
alter table public.post_media add column removed_at timestamptz;
create index posts_purge_idx on public.posts(deleted_at) where deleted_at is not null;
create index comments_purge_idx on public.comments(deleted_at) where deleted_at is not null;

create table public.post_revisions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  title text,
  body text not null,
  category public.post_category not null,
  edited_at timestamptz,
  replaced_at timestamptz not null default statement_timestamp()
);
create index post_revisions_post_idx on public.post_revisions(post_id);
alter table public.post_revisions enable row level security;
revoke all on public.post_revisions from public, anon, authenticated;
grant select on public.post_revisions to authenticated;

create function egra_private.can_review_post(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts where id = target and egra_private.can_moderate(scope_location_id))
$$;
revoke all on function egra_private.can_review_post(uuid) from public;
grant execute on function egra_private.can_review_post(uuid) to authenticated, anon;

-- Only admins and moderators responsible for the post's scope can read its revisions.
create policy revisions_moderator_read on public.post_revisions for select to authenticated
using (egra_private.can_review_post(post_id));

-- Remove direct author writes so every update or deletion goes through the guarded RPCs.
drop policy posts_own_update on public.posts;
drop policy posts_own_delete on public.posts;
drop policy comments_own_update on public.comments;
drop policy comments_own_delete on public.comments;
drop policy media_own_delete on public.post_media;
drop policy media_own_insert on public.post_media;
revoke update (category, title, body), delete on public.posts from authenticated;
revoke update (body), delete on public.comments from authenticated;
revoke insert (post_id, kind, image_slot, object_path, link_url), delete on public.post_media from authenticated;
-- The existing publisher validates ownership of all uploads and the insert triggers enforce bans and the posting limit.
alter function public.publish_post(uuid, public.post_category, uuid, text, text, text[]) security definer;

create or replace function egra_private.is_post_public(target_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts
    where id = target_post and not is_hidden and deleted_at is null
      and not egra_private.is_account_banned(author_id)
  )
$$;

create or replace function egra_private.is_comment_public(target_comment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.comments where id = target_comment and not is_hidden
    and deleted_at is null and egra_private.is_post_public(post_id))
$$;

-- Deleted posts are omitted from ordinary reads. Moderation queues use their existing restricted RPC.
alter policy posts_read on public.posts using (deleted_at is null and (
  egra_private.is_post_public(id) or author_id = (select auth.uid()) or egra_private.can_moderate(scope_location_id)
));
-- Only moderators can review deleted comments. Ordinary authors may still see their own moderator-hidden comments.
alter policy comments_read on public.comments using (
  egra_private.can_review_post(post_id) or (deleted_at is null and (
    (not is_hidden and egra_private.is_post_public(post_id))
    or (author_id = (select auth.uid()) and exists (select 1 from public.posts where id = post_id))
  ))
);
-- Keep removed media metadata for purge, while excluding it from all client reads.
alter policy media_read on public.post_media using (
  removed_at is null and exists (select 1 from public.posts where id = post_id)
);

create or replace function public.is_public_post_image(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.post_media media where media.object_path = object_name
    and media.kind = 'image' and media.removed_at is null and egra_private.is_post_public(media.post_id))
$$;

create function egra_private.author_edit_slot(actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  at_time timestamptz := statement_timestamp();
begin
  if exists (select 1 from auth.users where id = actor and at_time < created_at + interval '168 hours') then
    insert into egra_private.daily_post_usage as usage (account_id, day, used)
    values (actor, (at_time at time zone 'Asia/Kolkata')::date, 1)
    on conflict (account_id, day) do update set used = usage.used + 1 where usage.used < 3;
    if not found then raise exception 'New account write limit reached' using errcode = 'PEG04'; end if;
  end if;
end
$$;
revoke all on function egra_private.author_edit_slot(uuid) from public, anon, authenticated;

create function public.author_edit_post(target uuid, new_title text, new_body text,
  new_category public.post_category, remove_images text[] default array[]::text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  previous public.posts;
begin
  if actor is null or egra_private.is_account_banned(actor) then
    raise exception 'Author access required' using errcode = '42501';
  end if;
  select * into previous from public.posts where id = target and author_id = actor and deleted_at is null for update;
  if not found then raise exception 'Post unavailable' using errcode = 'PEG01'; end if;
  if previous.is_hidden then raise exception 'Post hidden' using errcode = 'PEG02'; end if;
  if statement_timestamp() >= previous.created_at + interval '24 hours' then
    raise exception 'Post edit window expired' using errcode = 'PEG03';
  end if;
  if exists (select 1 from unnest(remove_images) as image(path) where not exists (
    select 1 from public.post_media where post_id = target and kind = 'image'
      and object_path = image.path and removed_at is null
  )) then raise exception 'Invalid image selection' using errcode = '23514'; end if;

  perform egra_private.author_edit_slot(actor);
  insert into public.post_revisions (post_id, title, body, category, edited_at)
  values (target, previous.title, previous.body, previous.category, previous.edited_at);
  -- Existing triggers normalize text and reject abuse. Any error rolls back the slot and revision.
  update public.posts set title = new_title, body = new_body, category = new_category,
    edited_at = statement_timestamp() where id = target;
  update public.post_media set removed_at = statement_timestamp()
    where post_id = target and kind = 'image' and object_path = any(remove_images);
end
$$;

create function public.author_remove_post(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or egra_private.is_account_banned(actor) then
    raise exception 'Author access required' using errcode = '42501';
  end if;
  update public.posts set deleted_at = statement_timestamp()
    where id = target and author_id = actor and deleted_at is null;
  if not found then raise exception 'Post unavailable' using errcode = 'PEG01'; end if;
end
$$;

create function public.author_edit_comment(target uuid, parent_post uuid, new_body text)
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
  if previous.is_hidden or not egra_private.is_post_public(parent_post) then
    raise exception 'Comment hidden' using errcode = 'PEG02';
  end if;
  if statement_timestamp() >= previous.created_at + interval '15 minutes' then
    raise exception 'Comment edit window expired' using errcode = 'PEG03';
  end if;
  perform egra_private.author_edit_slot(actor);
  update public.comments set body = new_body, edited_at = statement_timestamp() where id = target;
end
$$;

create function public.author_remove_comment(target uuid, parent_post uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or egra_private.is_account_banned(actor) then
    raise exception 'Author access required' using errcode = '42501';
  end if;
  update public.comments set deleted_at = statement_timestamp()
    where id = target and post_id = parent_post and author_id = actor and deleted_at is null;
  if not found then raise exception 'Comment unavailable' using errcode = 'PEG01'; end if;
end
$$;

revoke all on function public.author_edit_post(uuid, text, text, public.post_category, text[]),
  public.author_remove_post(uuid), public.author_edit_comment(uuid, uuid, text),
  public.author_remove_comment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.author_edit_post(uuid, text, text, public.post_category, text[]),
  public.author_remove_post(uuid), public.author_edit_comment(uuid, uuid, text),
  public.author_remove_comment(uuid, uuid) to authenticated;

-- Two phases let the caller delete actual binaries through the Storage API.
create function public.expired_post_media()
returns table (post_id uuid, image_paths text[]) language sql stable security definer set search_path = '' as $$
  select post.id, coalesce(array_agg(media.object_path) filter (where media.object_path is not null), array[]::text[])
  from public.posts post left join public.post_media media on media.post_id = post.id and media.kind = 'image'
  where post.deleted_at < statement_timestamp() - interval '30 days'
  group by post.id order by min(post.deleted_at), post.id limit 100
$$;

create function public.purge_deleted_content(target_posts uuid[])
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
    select id from public.comments where deleted_at < statement_timestamp() - interval '30 days'
    order by deleted_at, id limit 100
  );
  return removed;
end
$$;

revoke all on function public.expired_post_media(), public.purge_deleted_content(uuid[])
  from public, anon, authenticated;
grant execute on function public.expired_post_media(), public.purge_deleted_content(uuid[]) to service_role;

create or replace function public.record_post_view(target_post uuid, guest_browser uuid default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
begin
  if not exists (select 1 from public.feature_flags where key = 'view_counts' and enabled) then
    return false;
  end if;

  if not exists (
    select 1 from public.posts
    where id = target_post and author_id is distinct from viewer
      and deleted_at is null and not is_hidden and not egra_private.is_account_banned(author_id)
  ) then
    return false;
  end if;

  if viewer is not null then
    insert into egra_private.member_post_views (post_id, viewer_id)
    values (target_post, viewer) on conflict do nothing;
  elsif guest_browser is not null then
    insert into egra_private.guest_post_views (post_id, view_day, browser_id)
    values (target_post, (now() at time zone 'UTC')::date, guest_browser) on conflict do nothing;
  else
    return false;
  end if;
  if not found then return false; end if;

  update public.posts set view_count = view_count + 1 where id = target_post;
  return true;
end
$$;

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
  ) visible_comments
  order by page.rank, page.created_at desc, page.id desc
$$;

-- Owners may recover moderator-hidden uploads, but only the purge runner can
-- remove retained attachments. An existing attachment path cannot be reused.
create function egra_private.image_is_attached(object_name text, retained_only boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.post_media media join public.posts post on post.id = media.post_id
    where media.object_path = object_name
      and (not retained_only or post.deleted_at is not null or media.removed_at is not null)
  )
$$;
revoke all on function egra_private.image_is_attached(text, boolean) from public;
grant execute on function egra_private.image_is_attached(text, boolean) to anon, authenticated;

alter policy egra_images_read on storage.objects using (
  bucket_id = 'images' and (
    (split_part(name, '/', 1) = (select auth.uid())::text and not egra_private.image_is_attached(name, true))
    or public.is_public_post_image(name)
  )
);
alter policy egra_images_delete on storage.objects using (
  bucket_id = 'images' and split_part(name, '/', 1) = (select auth.uid())::text
  and not egra_private.image_is_attached(name, false)
);
alter policy egra_images_upload on storage.objects with check (
  bucket_id = 'images' and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+[.](webp|jpg)$'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and not (select egra_private.current_user_is_banned())
  and not egra_private.image_is_attached(name, false)
);
