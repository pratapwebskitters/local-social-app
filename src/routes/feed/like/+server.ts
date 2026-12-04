import { json, redirect } from '@sveltejs/kit';
import { feedHref, isPostCategory, isUuid, readFeedCursor, setUpvote } from '$lib/data/posts';
import { postRequest } from '$lib/data/supabase.server';
import { localizedError } from '$lib/i18n/errors.server';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
  const { request, url, locals } = event;
  if (request.headers.get('origin') !== url.origin) localizedError(locals.locale, 403);
  const form = await request.formData();
  const id = form.get('post_id');
  const vote = form.get('vote');
  if (!isUuid(id) || (vote !== 'yes' && vote !== 'no')) localizedError(locals.locale, 400);

  const enhanced = request.headers.get('accept') === 'application/json';
  if (!locals.session) {
    const signIn = `/sign-in?post=${id}`;
    if (enhanced) return json({ signIn }, { status: 401 });
    redirect(303, signIn);
  }

  const params = new URLSearchParams(String(form.get('feed_query') ?? ''));
  const category = params.get('category');
  let href: string;
  try {
    href = feedHref(isPostCategory(category) ? category : null, readFeedCursor(params) ?? undefined);
  } catch {
    href = '/';
  }

  let saved = false;
  if (!locals.profile?.is_banned) {
    saved = await setUpvote(postRequest(event), id, locals.session.id, vote === 'yes').catch(() => false);
  }
  if (enhanced) return new Response(null, { status: saved ? 204 : locals.profile?.is_banned ? 403 : 400 });

  const back = new URL(href, url.origin);
  if (!saved) back.searchParams.set('like-error', id);
  back.hash = 'post-' + id;
  redirect(303, back.pathname + back.search + back.hash);
};
