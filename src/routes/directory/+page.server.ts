import type { PageServerLoad } from './$types';

// Client navigation must pass through the server-side onboarding guard.
export const load: PageServerLoad = () => ({});
