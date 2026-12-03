import { redirect } from '@sveltejs/kit';
import { finishGoogleSignIn } from '$lib/data/auth.server';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
  const ok = await finishGoogleSignIn(event);
  redirect(303, ok ? '/' : '/sign-in?failed=1');
};
