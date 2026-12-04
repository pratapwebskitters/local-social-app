import { signInDestination } from '$lib/data/auth.server';
import { fail, redirect } from '@sveltejs/kit';
import { createProfile } from '$lib/data/profiles.server';
import { isSelectableLocation } from '$lib/data/locations';
import { locationLabels, locationTree } from '$lib/data/locations.server';
import { validatePublicName } from '$lib/text/names';
import { suggestName } from '$lib/text/suggestions';
import type { Actions, PageServerLoad } from './$types';

export const csr = true;

const consentVersion = 'v2';

export const load: PageServerLoad = async ({ fetch, locals }) => {
  const labels = new Map(locationTree.locations.map(row => [row.id, row]));
  const changed = (await locationLabels(fetch)).filter(row => {
    const saved = labels.get(row.id);
    return saved && (row.display_bn !== saved.display_bn || row.display_en !== saved.display_en);
  });
  return { suggestion: suggestName(locals.locale), changed };
};

export const actions: Actions = {
  default: async (event) => {
    const { fetch, locals, request } = event;
    if (!locals.session) redirect(303, '/sign-in');
    if (locals.profile) redirect(303, '/');

    const values = await request.formData();
    const publicName = values.get('display_name');
    const locationId = values.get('location_id');
    const name = validatePublicName(typeof publicName === 'string' ? publicName : '');
    if (!name.valid) return fail(400, { issue: name.error });
    if (typeof locationId !== 'string' || !isSelectableLocation(locationTree.locations, locationId)) {
      return fail(400, { issue: 'locationRequired' as const });
    }
    if (values.get('consent') !== 'yes') return fail(400, { issue: 'consentRequired' as const });

    const result = await createProfile(fetch, locals.session, {
      display_name: name.name,
      location_id: locationId
    }, consentVersion);

    if (result === 'created' || result === 'alreadyExists') redirect(303, signInDestination(event, true));
    if (result === 'closed') return fail(403, { issue: 'signupsClosed' as const });
    if (result === 'readOnly') return fail(403, { issue: 'readOnlyNotice' as const });
    return fail(result === 'rejected' ? 400 : 503, { issue: 'profileSaveFailed' as const });
  }
};
