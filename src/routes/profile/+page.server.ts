import { redirect } from '@sveltejs/kit';
import { locationTree } from '$lib/data/locations.server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
  if (!locals.session) redirect(303, '/sign-in');
  const profile = locals.profile;
  if (!profile) redirect(303, '/onboarding');
  const location = locationTree.locations.find(({ id }) => id === profile.location_id);
  return { displayName: profile.display_name, location: locals.locale === 'bn' ? location?.display_bn : location?.display_en };
};
