import { redirect } from '@sveltejs/kit';
import { googleSignInUrl } from '$lib/data/auth.server';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => ({ failed: url.searchParams.has('failed'), signupsOpen: locals.settings.signups_open });

export const actions: Actions = {
  default: async (event) => {
    const authorize = await googleSignInUrl(event);
    redirect(303, authorize.href);
  }
};
