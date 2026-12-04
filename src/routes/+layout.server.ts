import type { LayoutServerLoad } from './$types';

export const csr = false;

export const load: LayoutServerLoad = ({ locals }) => ({
  locale: locals.locale,
  settings: locals.settings,
  postingLimitedUntil: locals.profile?.posting_limited_until &&
    Date.parse(locals.profile.posting_limited_until) > Date.now() ? locals.profile.posting_limited_until : null,
  consoleAccess: locals.profile?.role === 'admin' || locals.profile?.role === 'moderator',
  signedIn: Boolean(locals.session)
});
