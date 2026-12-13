const CACHE_NAME = 'restaurant-pwa-v2';
const MANIFEST_CACHE = 'restaurant-manifest-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        CORE_ASSETS.map((url) => cache.add(url).catch(() => null))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== MANIFEST_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Skip Google Apps Script API / JSONP calls from caching
  if (url.hostname.includes('script.google.com') || url.search.includes('mode=api')) {
    return;
  }

  // Serve dynamic Google-Sheet-synced manifest.json if saved in MANIFEST_CACHE
  if (url.pathname.endsWith('/manifest.json')) {
    const manifestKey = new URL('./manifest.json', self.location.href).href;
    event.respondWith(
      caches.open(MANIFEST_CACHE).then((mCache) =>
        mCache.match(manifestKey).then((dynamicRes) => {
          if (dynamicRes) return dynamicRes;
          return fetch(req).catch(() => caches.match(manifestKey));
        })
      )
    );
    return;
  }

  // Network-first for HTML pages, cache-first for static assets/images
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
    })
  );
});
