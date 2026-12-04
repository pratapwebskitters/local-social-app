-- Retire a preview only when it no longer matches the first displayed image.
-- Secondary-image removal does not invalidate the preview. Slot changes use
-- the same rule if an editor later supports reordering.
create or replace function egra_private.retire_share_preview() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.post_media preview set removed_at = statement_timestamp()
  where preview.post_id = new.post_id and preview.kind = 'og' and preview.removed_at is null
    and preview.object_path is distinct from (
      select regexp_replace(image.object_path, '[.](webp|jpg)$', '-og.jpg')
      from public.post_media image
      where image.post_id = new.post_id and image.kind = 'image' and image.removed_at is null
      order by image.image_slot
      limit 1
    );
  return new;
end
$$;

drop trigger retire_share_preview on public.post_media;
create trigger retire_share_preview after update of removed_at, image_slot, object_path on public.post_media
for each row when (new.kind = 'image' and (old.removed_at, old.image_slot, old.object_path)
  is distinct from (new.removed_at, new.image_slot, new.object_path))
execute function egra_private.retire_share_preview();
