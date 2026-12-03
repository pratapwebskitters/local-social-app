import { error, redirect } from '@sveltejs/kit';
import { signOut } from '$lib/data/auth.server';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
  if (event.request.headers.get('origin') !== event.url.origin) error(403);
  await signOut(event);
  redirect(303, '/');
};
