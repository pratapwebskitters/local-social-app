import { building } from '$app/environment';
import { redirect, type Handle } from '@sveltejs/kit';
import { readSession } from '$lib/data/auth.server';
import { getProfile } from '$lib/data/profiles.server';

const communityRoutes = new Set(['/', '/directory', '/profile', '/onboarding', '/sign-in', '/posts/new', '/posts/[id]', '/api/feed', '/api/post-images/[file]', '/media/[owner]/[file]']);
const privateRoutes = new Set(['/profile', '/onboarding', '/posts/new', '/api/post-images/[file]']);

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.session = null;
  event.locals.profile = null;

  // The prerender crawler can reach auth routes through the public pages' navigation.
  if (building) return resolve(event);

  const route = event.route.id ?? '';
  if (route.startsWith('/auth/') || communityRoutes.has(route)) {
    event.setHeaders({ 'cache-control': 'private, no-store' });
  }
  if (!communityRoutes.has(route)) return resolve(event);

  const session = await readSession(event);
  event.locals.session = session;
  if (!session) {
    if (privateRoutes.has(route)) redirect(303, '/sign-in');
    return resolve(event);
  }

  // Image downloads use Storage RLS and do not need a separate profile lookup.
  if (route === '/media/[owner]/[file]') return resolve(event);

  event.locals.profile = await getProfile(event.fetch, session);
  if (!event.locals.profile && route !== '/onboarding') redirect(303, '/onboarding');
  if (event.locals.profile && (route === '/onboarding' || route === '/sign-in')) redirect(303, '/');
  return resolve(event);
};
