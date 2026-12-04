import { redirect } from '@sveltejs/kit';
import { localizedError } from '$lib/i18n/errors.server';
import { confirmSignOut, signOut } from '$lib/data/auth.server';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
  if (event.request.headers.get('origin') !== event.url.origin) localizedError(event.locals.locale, 403);
  await signOut(event);
  confirmSignOut(event);
  redirect(303, '/');
};
