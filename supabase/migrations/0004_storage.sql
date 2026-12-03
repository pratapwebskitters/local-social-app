insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', false, 81920, array['image/webp']);

-- Upload owners can read drafts. Everyone else can read files attached to posts visible to them.
create policy egra_images_read on storage.objects for select to anon, authenticated
using (
  bucket_id = 'images' and (
    split_part(name, '/', 1) = (select auth.uid())::text
    or exists (select 1 from public.post_media where object_path = name and kind = 'image')
  )
);

-- Eligible users can upload WebP files only at their own UUID prefix with a single filename.
create policy egra_images_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'images' and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+[.]webp$'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and not (select egra_private.current_user_is_banned())
);

-- Upload owners can clear their own images. Uploads use new filenames instead of overwrites.
create policy egra_images_delete on storage.objects for delete to authenticated
using (bucket_id = 'images' and split_part(name, '/', 1) = (select auth.uid())::text);
