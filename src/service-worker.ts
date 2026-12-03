/// <reference lib="webworker" />
import { base, build, files, prerendered, version } from '$service-worker';

const worker = self as unknown as ServiceWorkerGlobalScope;
const cachePrefix = 'egra-shell-';
const cacheName = cachePrefix + version;
const shell = new Set([
  ...build,
  ...prerendered,
  ...files.filter((path) => /\/(?:manifest\.webmanifest|icon-\d+\.png|locations\.v\d+\.json)$/.test(path))
]);

worker.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...shell])));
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
        return (await cache.match(path)) ?? (await cache.match(base + '/')) ?? Response.error();
      })
    );
  } else if (shell.has(url.pathname)) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request))
    );
  }
});
