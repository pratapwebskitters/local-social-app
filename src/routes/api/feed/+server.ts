import { error, json } from '@sveltejs/kit';
import { isPostCategory, listFeed, readFeedCursor } from '$lib/data/posts';
import { postRequest } from '$lib/data/supabase.server';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
  const category = event.url.searchParams.get('category');
  if (!isPostCategory(category)) error(400);
  let cursor;
  try {
    cursor = readFeedCursor(event.url.searchParams);
  } catch {
    error(400);
  }
  return json(await listFeed(postRequest(event), category, cursor));
};
