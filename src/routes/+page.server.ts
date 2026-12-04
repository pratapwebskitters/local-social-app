import { isRuleIssue } from '$lib/data/rule-failures';
import { takeSignOutConfirmation } from '$lib/data/auth.server';
import { siteOrigin } from '$lib/data/post-engagement.server';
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
  const deleted = event.cookies.get('egra-delete-confirmation');
  if (deleted) event.cookies.delete('egra-delete-confirmation', { path: '/' });
  const likeIssue = event.url.searchParams.get('like-issue');
  const { locale } = event.locals;
  return {
    category, locale, deleted,
    signedOut: takeSignOutConfirmation(event),
    reported: event.url.searchParams.get('reported') === '1',
    signedIn: !!event.locals.session,
    banned: Boolean(event.locals.profile?.is_banned),
    siteOrigin: siteOrigin(event.url),
    feedQuery: event.url.searchParams.toString(),
    likeIssue: isRuleIssue(likeIssue) ? likeIssue : undefined,
    likeError: event.url.searchParams.get('like-error'),
    feed: hasSupabase()
      ? await listFeed(postRequest(event), category, cursor)
      : { posts: [], next: null }
  };
};
