import { redirect } from '@sveltejs/kit';
import { googleSignInUrl } from '$lib/data/auth.server';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({ failed: url.searchParams.has('failed') });

export const actions: Actions = {
  default: async (event) => {
    const authorize = await googleSignInUrl(event);
    redirect(303, authorize.href);
  }
};
