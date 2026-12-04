import { building } from '$app/environment';
import { isHttpError, redirect, type Handle, type HandleServerError } from '@sveltejs/kit';
import { postReturnPath } from '$lib/data/post-navigation';
import { siteOrigin } from '$lib/data/post-engagement.server';
import { readSession } from '$lib/data/auth.server';
import { localizedError } from '$lib/i18n/errors.server';
import { statusMessage, t } from '$lib/i18n';
import { localeCookie, readLocale } from '$lib/i18n/preferences';
import { publicSiteSettings } from '$lib/data/site-settings.server';
import { defaultSiteSettings } from '$lib/data/site-settings';
import { getProfile } from '$lib/data/profiles.server';

const communityRoutes = new Set(['/', '/directory', '/profile', '/onboarding', '/sign-in', '/posts/new', '/posts/[id]', '/posts/[id]/manage/[operation]', '/api/feed', '/feed/like', '/api/post-images/[file]', '/admin']);
const publicShellRoutes = new Set(['/privacy', '/terms', '/grievance', '/offline', '/install', '']);
const privateRoutes = new Set(['/profile', '/onboarding', '/posts/new', '/api/post-images/[file]']);

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.settings = defaultSiteSettings;
  event.locals.session = null;
  event.locals.profile = null;

  const offlineLocale = event.route.id?.startsWith('/offline/[locale]') ? event.params.locale : undefined;
  event.locals.locale = readLocale(offlineLocale ?? event.cookies.get(localeCookie));
  const route = event.route.id ?? '';
  const adminRoute = route.startsWith('/admin');
  if (!building && (communityRoutes.has(route) || publicShellRoutes.has(route) || adminRoute)) {
    event.locals.settings = await publicSiteSettings(event.fetch);
    if (!offlineLocale && !event.cookies.get(localeCookie)) event.locals.locale = event.locals.settings.default_language;
  }
  if (adminRoute) event.locals.locale = 'en';
  const render = async () => {
    const response = await resolve(event, {
      transformPageChunk: ({ html }) => html.replace('<html lang="en">', `<html lang="${event.locals.locale}">`)
    });
    if (response.headers.get('content-type')?.startsWith('text/html')) {
      response.headers.set('content-language', event.locals.locale);
      const settings = event.locals.settings;
      const notices = (['en', 'bn'] as const).map(locale => [
        settings.maintenance_banner_enabled ? settings[`maintenance_banner_text_${locale}`] : '',
        settings.read_only_mode ? t('readOnlyNotice', locale) : ''
      ]);
      if (!building) response.headers.set('x-egra-notice', encodeURIComponent(JSON.stringify(notices)));
    }
    return response;
  };

  if (building) return render();
  siteOrigin(event.url);

  if (route.startsWith('/auth/') || route === '/language' || adminRoute || communityRoutes.has(route) || publicShellRoutes.has(route)) {
    event.setHeaders({ 'cache-control': 'private, no-store' });
  }
  if (!adminRoute && !communityRoutes.has(route) && !publicShellRoutes.has(route)) return render();

  if (publicShellRoutes.has(route)) {
    event.locals.session = await readSession(event).catch(() => null);
    return render();
  }

  const session = await readSession(event).catch((cause: unknown) => {
    if (isHttpError(cause)) localizedError(event.locals.locale, cause.status);
    throw cause;
  });
  event.locals.session = session;
  if (!session) {
    if (privateRoutes.has(route)) redirect(303, '/sign-in');
    return render();
  }

  event.locals.profile = await getProfile(event.fetch, session).catch((cause: unknown) => {
    if (isHttpError(cause)) localizedError(event.locals.locale, cause.status);
    throw cause;
  });
  if (!event.locals.profile && route !== '/onboarding' && !adminRoute && route !== '/profile') redirect(303, '/onboarding');
  if (event.locals.profile && route === '/onboarding') redirect(303, '/');
  if (event.locals.profile && route === '/sign-in') redirect(303, postReturnPath(event.url.searchParams.get('post'), event.url.searchParams.has('comment')));
  return render();
};

export const handleError: HandleServerError = ({ error, event, status }) => {
  if (status >= 500) console.error(error);
  return { message: t(statusMessage(status), event.locals.locale ?? readLocale(event.cookies.get(localeCookie))) };
};
