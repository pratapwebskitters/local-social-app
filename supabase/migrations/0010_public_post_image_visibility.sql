-- Apply identical visibility rules to the public image proxy and Storage reads.
create function public.is_public_post_image(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.post_media media
    join public.posts post on post.id = media.post_id
    where media.object_path = object_name
      and media.kind = 'image'
      and not post.is_hidden
      and not egra_private.is_account_banned(post.author_id)
  )
$$;

revoke all on function public.is_public_post_image(text) from public;
grant execute on function public.is_public_post_image(text) to anon, authenticated;

drop policy egra_images_read on storage.objects;
-- Owners can still recover their uploads. Other viewers can read only images on public posts by unbanned authors.
create policy egra_images_read on storage.objects for select to anon, authenticated
using (
  bucket_id = 'images' and (
    split_part(name, '/', 1) = (select auth.uid())::text
    or public.is_public_post_image(name)
  )
);
