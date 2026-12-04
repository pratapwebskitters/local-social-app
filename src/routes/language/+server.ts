import { redirect } from '@sveltejs/kit';
import { localizedError } from '$lib/i18n/errors.server';
import { languageReturnTo, localeCookie } from '$lib/i18n/preferences';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies, locals, request, url }) => {
  if (request.headers.get('origin') !== url.origin) localizedError(locals.locale, 403);
  const form = await request.formData();
  const locale = form.get('locale');
  if (locale !== 'en' && locale !== 'bn') localizedError(locals.locale, 400);
  cookies.set(localeCookie, locale, {
    path: '/', sameSite: 'lax', httpOnly: false, maxAge: 365 * 24 * 60 * 60,
    secure: url.protocol === 'https:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  });
  redirect(303, languageReturnTo(form.get('returnTo'), url.origin));
};
