import { redirect } from '@sveltejs/kit';
import { postReturnPath, returnPostCookie } from '$lib/data/post-navigation';
import { finishGoogleSignIn, signInDestination } from '$lib/data/auth.server';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
  const ok = await finishGoogleSignIn(event);
  const target = event.cookies.get(returnPostCookie);
  if (ok) redirect(303, signInDestination(event));
  redirect(303, postReturnPath(target) === '/' ? '/sign-in?failed=1' : `/sign-in?failed=1&post=${target}`);
};
