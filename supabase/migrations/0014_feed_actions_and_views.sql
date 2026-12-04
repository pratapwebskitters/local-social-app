alter table public.posts add column view_count bigint not null default 0 check (view_count >= 0);

insert into public.feature_flags (key, enabled) values ('view_counts', true)
on conflict (key) do nothing;

-- Only the view RPC can access these ledgers. RLS denies direct reads and writes.
create table egra_private.member_post_views (
  post_id uuid not null references public.posts(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  primary key (post_id, viewer_id)
);

create index member_post_views_viewer_idx on egra_private.member_post_views(viewer_id);

create table egra_private.guest_post_views (
  post_id uuid not null references public.posts(id) on delete cascade,
  view_day date not null,
  browser_id uuid not null,
  primary key (post_id, view_day, browser_id)
);

create index guest_post_views_day_idx on egra_private.guest_post_views(view_day);

alter table egra_private.member_post_views enable row level security;
alter table egra_private.guest_post_views enable row level security;
revoke all on egra_private.member_post_views, egra_private.guest_post_views from public, anon, authenticated;

create or replace function egra_private.is_post_public(target_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts
    where id = target_post and not is_hidden and not egra_private.is_account_banned(author_id)
  )
$$;

create function egra_private.feed_post_liked(target_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.upvotes where post_id = target_post and user_id = (select auth.uid()))
$$;
revoke all on function egra_private.feed_post_liked(uuid) from public;
grant execute on function egra_private.feed_post_liked(uuid) to anon, authenticated;

create function public.record_post_view(target_post uuid, guest_browser uuid default null)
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
      and not is_hidden and not egra_private.is_account_banned(author_id)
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
revoke all on function public.record_post_view(uuid, uuid) from public;
grant execute on function public.record_post_view(uuid, uuid) to anon, authenticated;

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
      where not post.is_hidden and egra_private.is_post_public(post.id)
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
      'scope_name', location.display_bn, 'scope_name_en', location.display_en, 'author_name', author.display_name,
      'images', coalesce(images.paths, '[]'::jsonb)
    )
  from page join public.locations location on location.id = page.scope_location_id
  join public.public_profiles author on author.id = page.author_id
  left join lateral (
    select jsonb_agg(media.object_path order by media.image_slot) paths
    from public.post_media media where media.post_id = page.id and media.kind = 'image'
  ) images on true
  cross join lateral (
    select count(*) as total from public.comments comment
    where comment.post_id = page.id and not comment.is_hidden
  ) visible_comments
  order by page.rank, page.created_at desc, page.id desc
$$;
