import { feedLocale, loadLocale } from '$lib/i18n';
import { isPostCategory, listFeed, readFeedCursor } from '$lib/data/posts';
import { hasSupabase, postRequest } from '$lib/data/supabase.server';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const csr = false;

export const load: PageServerLoad = async (event) => {
  const requested = event.url.searchParams.get('category');
  const category = isPostCategory(requested) ? requested : 'news';
  let cursor;
  try {
    cursor = readFeedCursor(event.url.searchParams);
  } catch {
    error(400);
  }
  const locale = feedLocale(event.url.searchParams);
  await loadLocale(locale);
  return {
    category, locale,
    reported: event.url.searchParams.get('reported') === '1',
    signedIn: !!event.locals.session,
    feed: hasSupabase()
      ? await listFeed(postRequest(event), category, cursor)
      : { posts: [], next: null }
  };
};
