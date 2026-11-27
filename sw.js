/*
 * Offline app shell.
 * Bump CACHE_VERSION whenever a shell file changes, or installed phones keep old files.
 */
const CACHE_VERSION = 'grocery-v22';
const SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/core.js',
  './js/da-prices.js',
  './js/common-items.js',
  './js/icons.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  let backgroundUpdate = null;
  const responsePromise = caches.open(CACHE_VERSION).then(async (cache) => {
    const cached = await cache.match(request, { ignoreSearch: true });
    const network = fetch(request)
      .then((response) => {
        if (response && response.ok) {
          return cache.put(request, response.clone()).then(() => response);
        }
        return response;
      })
      .catch(() => null);
    backgroundUpdate = network;

    if (cached) return cached;

    const response = await network;
    if (response) return response;

    if (request.mode === 'navigate') {
      const fallback = await cache.match('./index.html');
      if (fallback) return fallback;
    }
    return new Response('Offline', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  });

  event.respondWith(responsePromise);
  event.waitUntil(responsePromise.then(() => backgroundUpdate));
});
