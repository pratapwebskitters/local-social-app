insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-previews', 'post-previews', false, 200000, array['image/jpeg']);

-- Social previews are separate from the two on-page image slots.
alter table public.post_media drop constraint post_media_format;
alter table public.post_media add constraint post_media_format check (
  (kind = 'image' and image_slot between 1 and 2 and image_slot is not null
    and object_path is not null and object_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+[.](webp|jpg)$'
    and link_url is null)
  or (kind = 'link' and image_slot is null and object_path is null
    and link_url is not null and link_url ~ '^https?://[^[:space:]]+$')
  or (kind = 'og' and image_slot is null and object_path is not null
    and object_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}-og[.]jpg$' and link_url is null)
);
create unique index post_media_one_share_preview on public.post_media(post_id) where kind = 'og';

-- Anonymous crawlers can only read attached previews while the post is public.
create or replace function public.is_public_post_image(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.post_media media where media.object_path = object_name
      and media.kind in ('image', 'og') and media.removed_at is null
      and egra_private.is_post_public(media.post_id)
  )
$$;

-- The original bucket keeps its 80 KiB limit and reserves the preview filename namespace.
alter policy egra_images_upload on storage.objects with check (
  bucket_id = 'images' and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+[.](webp|jpg)$'
  and name !~ '/[0-9a-f-]{36}-og[.]jpg$'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and not (select egra_private.current_user_is_banned())
  and not egra_private.image_is_attached(name, false)
);

-- The owner can read an unattached draft to retry an interrupted upload.
create policy egra_previews_read on storage.objects for select to anon, authenticated
using (bucket_id = 'post-previews' and (
  public.is_public_post_image(name)
  or (split_part(name, '/', 1) = (select auth.uid())::text and not egra_private.image_is_attached(name, false))
));

-- Only eligible signed-in users can create a preview under their own prefix.
create policy egra_previews_upload on storage.objects for insert to authenticated
with check (bucket_id = 'post-previews' and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}-og[.]jpg$'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and not (select egra_private.current_user_is_banned())
  and not egra_private.image_is_attached(name, false)
);

-- Deletion needs SELECT in Storage. Permit that lookup only during DELETE, never during a download.
create policy egra_previews_retired_delete_lookup on storage.objects for select to authenticated
using (bucket_id = 'post-previews' and split_part(name, '/', 1) = (select auth.uid())::text
  and storage.allow_only_operation('object.delete') and egra_private.image_is_attached(name, true));

-- Authors can clean up drafts and retired previews. Active post previews are immutable.
create policy egra_previews_delete on storage.objects for delete to authenticated
using (bucket_id = 'post-previews' and split_part(name, '/', 1) = (select auth.uid())::text
  and (not egra_private.image_is_attached(name, false) or egra_private.image_is_attached(name, true)));

create function public.publish_post_with_preview(
  post_id uuid, post_category public.post_category, post_scope uuid, post_title text,
  post_body text, image_paths text[], preview_path text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  publisher uuid := auth.uid();
  published_id uuid;
  already_published boolean;
begin
  if publisher is null or post_id is null then
    raise exception 'Sign-in and a post ID are required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(publisher::text || '/' || post_id::text, 0));
  select exists (select 1 from public.posts post where post.id = post_id and post.author_id = publisher)
  into already_published;
  published_id := public.publish_post(post_id, post_category, post_scope, post_title, post_body, image_paths);

  -- A missing or rejected optional variant does not roll back the post.
  if not already_published and preview_path is not null
    and preview_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}-og[.]jpg$'
    and preview_path = regexp_replace(image_paths[1], '[.](webp|jpg)$', '-og.jpg')
    and exists (
      select 1 from storage.objects object
      where object.bucket_id = 'post-previews' and object.name = preview_path
        and object.owner_id = publisher::text and object.metadata->>'mimetype' = 'image/jpeg'
        and case when jsonb_typeof(object.metadata->'size') = 'number'
          then (object.metadata->>'size')::numeric between 1 and 200000 else false end
    ) then
    insert into public.post_media (post_id, kind, object_path)
    values (published_id, 'og', preview_path) on conflict do nothing;
  end if;
  return published_id;
end
$$;

revoke all on function public.publish_post_with_preview(uuid, public.post_category, uuid, text, text, text[], text) from public;
grant execute on function public.publish_post_with_preview(uuid, public.post_category, uuid, text, text, text[], text) to authenticated;

create function egra_private.retire_share_preview() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.post_media set removed_at = new.removed_at
    where post_id = new.post_id and kind = 'og' and removed_at is null;
  return new;
end
$$;
revoke all on function egra_private.retire_share_preview() from public;
create trigger retire_share_preview after update of removed_at on public.post_media
for each row when (old.removed_at is null and new.removed_at is not null and new.kind = 'image')
execute function egra_private.retire_share_preview();

create or replace function public.expired_post_media()
returns table (post_id uuid, image_paths text[]) language sql stable security definer set search_path = '' as $$
  select post.id, coalesce(array_agg(media.object_path) filter (where media.object_path is not null), array[]::text[])
  from public.posts post left join public.post_media media on media.post_id = post.id and media.kind in ('image', 'og')
  where post.deleted_at < statement_timestamp() - interval '30 days'
  group by post.id order by min(post.deleted_at), post.id limit 100
$$;

create or replace function public.purge_deleted_content(target_posts uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare removed integer;
begin
  delete from public.posts post
    where post.id = any(target_posts) and post.deleted_at < statement_timestamp() - interval '30 days'
    and not exists (
      select 1 from public.post_media media join storage.objects object
      on object.bucket_id = case when media.kind = 'og' then 'post-previews' else 'images' end and object.name = media.object_path
      where media.post_id = post.id and media.kind in ('image', 'og')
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
