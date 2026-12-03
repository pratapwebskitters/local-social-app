import { error } from '@sveltejs/kit';
import { getPostImage, isImageFilename, isUuid } from '$lib/data/posts';
import { postRequest } from '$lib/data/supabase.server';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
  const { owner, file } = event.params;
  if (!isUuid(owner) || !isImageFilename(file)) error(404);
  const response = await getPostImage(postRequest(event), `${owner}/${file}`);
  if (!response.ok) error(404);

  return new Response(response.body, {
    headers: {
      'Content-Type': file.endsWith('.jpg') ? 'image/jpeg' : 'image/webp',
      'X-Content-Type-Options': 'nosniff'
    }
  });
};
