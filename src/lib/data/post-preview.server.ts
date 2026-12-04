import type { RequestEvent } from '@sveltejs/kit';
import { getPostImage, postImageUrl } from './posts';
import { previewDimensions, previewText } from './post-preview';
import { supabaseRequest } from './supabase.server';

export async function postPreview(event: RequestEvent, origin: string, post: {
  title: string | null; body: string; images: string[];
}) {
  const fallback = { url: origin + '/share-card.jpg', width: 1200, height: 630, type: 'image/jpeg' as const };
  let image: { url: string; width: number; height: number; type: 'image/jpeg' | 'image/webp' } = fallback;
  const first = post.images[0];
  if (first) {
    try {
      // Use the same anonymous Storage access as the on-page media proxy.
      const response = await getPostImage((path, options) => supabaseRequest(event.fetch, path, options), first);
      const dimensions = response.ok ? previewDimensions(await response.arrayBuffer()) : null;
      if (dimensions) image = { url: origin + postImageUrl(first), ...dimensions };
    } catch {
      // The post can still render if the image is missing or Storage is temporarily unavailable.
    }
  }
  return { ...previewText(post.title, post.body), image, fallback };
}
