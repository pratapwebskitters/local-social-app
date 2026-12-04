import type { RequestEvent } from '@sveltejs/kit';
import { getPostImage, postImageUrl } from './posts';
import { previewDimensions, previewText } from './post-preview';
import { supabaseRequest } from './supabase.server';

export async function postPreview(event: RequestEvent, origin: string, post: {
  title: string | null; body: string; previewPath: string | null;
}) {
  let image = { url: origin + '/share-card.jpg', width: 1200, height: 630, type: 'image/jpeg' as const };
  if (post.previewPath) {
    try {
      const response = await getPostImage((path, options) =>
        supabaseRequest(event.fetch, path, { ...options, signal: AbortSignal.timeout(3000) }), post.previewPath);
      const dimensions = response.ok ? previewDimensions(await response.arrayBuffer()) : null;
      if (dimensions?.type === 'image/jpeg') image = { url: origin + postImageUrl(post.previewPath), ...dimensions, type: 'image/jpeg' };
    } catch {
      // The default card also covers unavailable or corrupt preview objects.
    }
  }
  return { ...previewText(post.title, post.body), image };
}
