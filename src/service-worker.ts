/// <reference lib="webworker" />
import { localeCookie, readLocale } from './lib/i18n/preferences';
import { base, build, files, prerendered, version } from '$service-worker';

const worker = self as unknown as ServiceWorkerGlobalScope;
const cachePrefix = 'egra-shell-';
const cacheName = cachePrefix + 'locations-v2-' + version;
const offlinePage = (locale: 'en' | 'bn') => `${base}/offline/${locale}`;
const offlineNotice = base + '/offline-site-notice';
const offlinePreference = base + '/offline-language';
const legalPages = ['/privacy', '/terms', '/grievance'];
const shell = new Set([
  ...prerendered,
  ...files.filter((path) => /\/(?:icon-\d+\.png|locations\.v2\.json)$/.test(path))
]);
const buildPaths = new Set(build);

async function cacheShell() {
  const cache = await caches.open(cacheName);
  await cache.addAll([...shell]);
  const dependencies = new Set<string>();
  for (const locale of ['en', 'bn'] as const) {
    for (const suffix of ['', ...legalPages]) {
      const path = offlinePage(locale) + suffix;
      const offline = await cache.match(path);
      if (!offline) throw new Error('Offline shell is missing');
      const html = await offline.text();
      for (const [, href] of html.matchAll(/<link\s+href="([^"]+)"\s+rel="(?:modulepreload|stylesheet)"/g)) {
        const url = new URL(href, worker.location.origin + path);
        if (url.origin === worker.location.origin && buildPaths.has(url.pathname)) {
          dependencies.add(url.pathname);
        }
      }
    }
  }
  await cache.addAll([...dependencies]);
}

worker.addEventListener('install', (event) => {
  event.waitUntil(cacheShell());
});

worker.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
          .map((key) => caches.delete(key))
      )
    )
  );
});

async function showOfflineNotice(cache: Cache, response: Response, locale: 'en' | 'bn') {
  const cached = await cache.match(offlineNotice);
  if (!cached) return response;
  try {
    const notices = JSON.parse(decodeURIComponent(await cached.text())) as [string[], string[]];
    const messages = notices[locale === 'en' ? 0 : 1].filter(Boolean);
    if (!messages.length) return response;
    const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const html = (await response.clone().text()).replace(/<div id="offline-site-notice" hidden(?:="")?><\/div>/,
      () => messages.map(message => `<p class="empty-state" role="status">${escape(message)}</p>`).join(''));
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    headers.delete('content-encoding');
    return new Response(html, { status: response.status, headers });
  } catch {
    return response;
  }
}

worker.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== worker.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(async (response) => {
        const locale = response.headers.get('content-language');
        if (locale === 'en' || locale === 'bn') {
          try {
            const cache = await caches.open(cacheName);
            await cache.put(offlinePreference, new Response(locale));
            const notice = response.headers.get('x-egra-notice');
            if (notice) await cache.put(offlineNotice, new Response(notice));
          } catch { /* Storage is optional for online navigation. */ }
        }
        return response;
      }).catch(async () => {
        const cache = await caches.open(cacheName);
        const path = url.pathname.replace(/\/$/, '') || '/';
        const cookieStore = (worker as unknown as {
          cookieStore?: { get(name: string): Promise<{ value: string } | null> };
        }).cookieStore;
        const choice = await cookieStore?.get(localeCookie).catch(() => null);
        const stored = await cache.match(offlinePreference);
        const locale = readLocale(choice?.value ?? await stored?.text());
        const fallback = (legalPages.some(document => path === base + document))
          ? offlinePage(locale) + path.slice(base.length)
          : offlinePage(locale);
        const response = (await cache.match(path)) ?? (await cache.match(fallback));
        return response ? showOfflineNotice(cache, response, locale) : Response.error();
      })
    );
  } else if (shell.has(url.pathname) || buildPaths.has(url.pathname)) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request))
    );
  }
});
