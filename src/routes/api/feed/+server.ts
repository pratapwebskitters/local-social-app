import { feedLocale, loadLocale } from '$lib/i18n';
import { error, json } from '@sveltejs/kit';
import { render } from 'svelte/server';
import FeedResults from '$lib/components/FeedResults.svelte';
import { isPostCategory, listFeed, readFeedCursor } from '$lib/data/posts';
import { hasSupabase, postRequest } from '$lib/data/supabase.server';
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
  const feed = hasSupabase()
    ? await listFeed(postRequest(event), category, cursor)
    : { posts: [], next: null };
  if (event.request.headers.get('accept') !== 'text/html') return json(feed);
  const locale = feedLocale(event.url.searchParams);
  await loadLocale(locale);
  const { body } = render(FeedResults, { props: { feed, category, locale } });
  return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', vary: 'Accept' } });
};
