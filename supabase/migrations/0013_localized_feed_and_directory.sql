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
      where not post.is_hidden and (feed_category is null or post.category = feed_category)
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
      'scope_name', location.display_bn, 'scope_name_en', location.display_en, 'author_name', author.display_name,
      'images', coalesce(images.paths, '[]'::jsonb)
    )
  from page join public.locations location on location.id = page.scope_location_id
  join public.public_profiles author on author.id = page.author_id
  left join lateral (
    select jsonb_agg(media.object_path order by media.image_slot) paths
    from public.post_media media where media.post_id = page.id and media.kind = 'image'
  ) images on true
  order by page.rank, page.created_at desc, page.id desc
$$;
create or replace function public.list_businesses(directory_category text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with listings as (
    select business.id, business.name_bn, business.name_en, business.category, business.verified_level, business.address_bn,
      location.display_bn as area_bn, location.display_en as area_en, business.phone, business.whatsapp,
      coalesce(business.is_featured and business.featured_until > now(), false) as featured
    from public.businesses business
    join public.locations location on location.id = business.location_id
    where directory_category is null or business.category = directory_category
  )
  select jsonb_build_object(
    'categories', coalesce((
      select jsonb_agg(category order by category)
      from (select distinct category from public.businesses) categories
    ), '[]'::jsonb),
    'businesses', coalesce((
      select jsonb_agg(to_jsonb(listings) order by featured desc, name_bn, id) from listings
    ), '[]'::jsonb)
  )
$$;
