-- Serve small canvas JPEGs when a browser cannot encode WebP.
update storage.buckets
set allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'images';

alter table public.post_media drop constraint post_media_check;
alter table public.post_media add constraint post_media_format check (
  (kind = 'image' and image_slot is not null and image_slot between 1 and 2
    and object_path is not null and object_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+[.](webp|jpg)$'
    and link_url is null)
  or
  (kind = 'link' and image_slot is null and object_path is null
    and link_url is not null and link_url ~ '^https?://[^[:space:]]+$')
);

drop policy egra_images_upload on storage.objects;
-- Eligible users may upload either canvas format under their own UUID prefix.
create policy egra_images_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'images' and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+[.](webp|jpg)$'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and not (select egra_private.current_user_is_banned())
);

create index posts_category_scope_cursor_idx
  on public.posts(category, scope_location_id, created_at desc, id desc) where not is_hidden;
create index posts_category_cursor_idx
  on public.posts(category, created_at desc, id desc) where not is_hidden;

create function public.list_feed(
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
    select null::uuid, 0 where (select auth.uid()) is null
  ),
  page as (
    select posts.*, scopes.rank
    from scopes
    cross join lateral (
      select post.* from public.posts post
      where not post.is_hidden and post.category = feed_category
        and (scopes.id is null or post.scope_location_id = scopes.id)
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
      'scope_name', location.display_bn, 'author_name', author.display_name,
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

-- RLS still applies to the feed. The anonymous feed is a public category overview.
revoke all on function public.list_feed(public.post_category, integer, timestamptz, uuid) from public;
grant execute on function public.list_feed(public.post_category, integer, timestamptz, uuid) to anon, authenticated;

grant insert (id) on public.posts to authenticated;

create function public.publish_post(
  post_id uuid,
  post_category public.post_category,
  post_scope uuid,
  post_title text,
  post_body text,
  image_paths text[]
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  publisher uuid := auth.uid();
  attachment text;
  attachment_count integer := coalesce(cardinality(image_paths), 0);
  position smallint := 0;
begin
  if publisher is null or post_id is null then
    raise exception 'Sign-in and a post ID are required' using errcode = '42501';
  end if;

  -- Serialize retries so a lost response never creates a second post or uses a second daily slot.
  perform pg_advisory_xact_lock(hashtextextended(publisher::text || '/' || post_id::text, 0));
  if exists (select 1 from public.posts where id = post_id and author_id = publisher) then
    return post_id;
  end if;

  if attachment_count > 2 then
    raise exception 'At most two images are allowed' using errcode = '23514';
  end if;

  insert into public.posts (id, author_id, category, scope_location_id, title, body)
  values (post_id, publisher, post_category, post_scope, post_title, post_body);

  foreach attachment in array coalesce(image_paths, array[]::text[]) loop
    if attachment is null or split_part(attachment, '/', 1) <> publisher::text
      or not exists (
        select 1 from storage.objects
        where bucket_id = 'images' and name = attachment
      ) then
      raise exception 'Attachment must be an existing upload owned by the author' using errcode = '23514';
    end if;

    position := position + 1;
    insert into public.post_media (post_id, kind, image_slot, object_path)
    values (publish_post.post_id, 'image', position, attachment);
  end loop;
  return post_id;
end;
$$;

revoke all on function public.publish_post(uuid, public.post_category, uuid, text, text, text[]) from public;
grant execute on function public.publish_post(uuid, public.post_category, uuid, text, text, text[]) to authenticated;
