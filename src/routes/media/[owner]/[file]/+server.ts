import { getPostImage, isImageFilename, isPublicPostImage, isUuid } from '$lib/data/posts';
import { supabaseRequest } from '$lib/data/supabase.server';
import type { RequestHandler } from './$types';

const notFound = () => new Response(null, {
  status: 404,
  headers: { 'Cache-Control': 'private, no-store' }
});

export const GET: RequestHandler = async (event) => {
  const { owner, file } = event.params;
  if (!isUuid(owner) || !isImageFilename(file)) return notFound();

  // Use the anonymous access rules for everyone so shared caches never store owner-only images.
  const request: Parameters<typeof getPostImage>[0] = (path, options) =>
    supabaseRequest(event.fetch, path, options);
  const path = `${owner}/${file}`;
  if (!await isPublicPostImage(request, path)) return notFound();
  const response = await getPostImage(request, path);
  if (!response.ok) return notFound();

  const bytes = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const etag = `"${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}"`;
  const headers = {
    'Cache-Control': 'public, max-age=0, must-revalidate',
    ETag: etag,
    'Content-Type': file.endsWith('.jpg') ? 'image/jpeg' : 'image/webp',
    'X-Content-Type-Options': 'nosniff'
  };
  const tags = event.request.headers.get('if-none-match')?.split(',') ?? [];
  if (tags.some((tag) => {
    const value = tag.trim();
    return value === '*' || value.replace(/^W\//, '') === etag;
  })) return new Response(null, { status: 304, headers });

  return new Response(bytes, { headers });
};
