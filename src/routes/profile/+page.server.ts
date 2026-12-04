import { redirect } from '@sveltejs/kit';
import { locationLabels, locationTree } from '$lib/data/locations.server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals }) => {
  if (!locals.session) redirect(303, '/sign-in');
  const profile = locals.profile;
  if (!profile) redirect(303, '/onboarding');
  const [live] = await locationLabels(fetch, [profile.location_id]);
  const location = live ?? locationTree.locations.find(({ id }) => id === profile.location_id);
  return { displayName: profile.display_name, location: locals.locale === 'bn' ? location?.display_bn : location?.display_en };
};
