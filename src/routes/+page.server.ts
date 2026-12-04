import { takeSignOutConfirmation } from '$lib/data/auth.server';
import { isPostCategory, listFeed, readFeedCursor } from '$lib/data/posts';
import { hasSupabase, postRequest } from '$lib/data/supabase.server';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const csr = false;

export const load: PageServerLoad = async (event) => {
  const requested = event.url.searchParams.get('category');
  if (requested === 'all') redirect(308, '/');
  const category = isPostCategory(requested) ? requested : null;
  let cursor;
  try {
    cursor = readFeedCursor(event.url.searchParams);
  } catch {
    error(400);
  }
  const { locale } = event.locals;
  return {
    category, locale,
    signedOut: takeSignOutConfirmation(event),
    reported: event.url.searchParams.get('reported') === '1',
    signedIn: !!event.locals.session,
    feed: hasSupabase()
      ? await listFeed(postRequest(event), category, cursor)
      : { posts: [], next: null }
  };
};
