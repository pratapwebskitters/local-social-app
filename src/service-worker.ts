/// <reference lib="webworker" />
import { base, build, files, prerendered, version } from '$service-worker';

const worker = self as unknown as ServiceWorkerGlobalScope;
const cachePrefix = 'egra-shell-';
const cacheName = cachePrefix + 'locations-v2-' + version;
const offlinePage = base + '/offline';
const shell = new Set([
  ...prerendered,
  ...files.filter((path) => /\/(?:manifest\.webmanifest|icon-\d+\.png|locations\.v2\.json)$/.test(path))
]);
const buildPaths = new Set(build);

async function cacheShell() {
  const cache = await caches.open(cacheName);
  await cache.addAll([...shell]);
  const offline = await cache.match(offlinePage);
  if (!offline) throw new Error('Offline shell is missing');

  // Precache the offline page's initial modules, leaving lazy features on demand.
  const html = await offline.text();
  const dependencies = new Set<string>();
  for (const [, href] of html.matchAll(/<link\s+href="([^"]+)"\s+rel="(?:modulepreload|stylesheet)"/g)) {
    const url = new URL(href, worker.location.origin + offlinePage);
    if (url.origin === worker.location.origin && buildPaths.has(url.pathname)) {
      dependencies.add(url.pathname);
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

worker.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== worker.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(cacheName);
        const path = url.pathname.replace(/\/$/, '') || '/';
        return (await cache.match(path)) ?? (await cache.match(offlinePage)) ?? Response.error();
      })
    );
  } else if (shell.has(url.pathname) || buildPaths.has(url.pathname)) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request))
    );
  }
});
