const CACHE_NAME = 'step1-cc-pwa-v93';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './assets/week_vibe.jpg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './vendor/pdf.min.js',
  './vendor/pdf.worker.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await cache.addAll(APP_SHELL.filter(u => u !== './index.html' && u !== './'));
      const freshHtml = await fetch('./index.html', { cache: 'reload' });
      if (freshHtml && freshHtml.ok) {
        await cache.put('./index.html', freshHtml.clone());
        await cache.put('./', freshHtml);
      }
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Instant Cache-First + background Stale-While-Revalidate for HTML (0.1s tablet launch!)
  if (req.mode === 'navigate' || url.pathname.endsWith('index.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        cache.match('./index.html').then(cached => {
          const netFetch = fetch('./index.html', { cache: 'no-cache' }).then(async res => {
            if (res && res.ok) {
              const oldTag = cached ? (cached.headers.get('etag') || cached.headers.get('last-modified') || '') : '';
              const newTag = res.headers.get('etag') || res.headers.get('last-modified') || '';
              await cache.put('./index.html', res.clone());
              if (cached && oldTag && newTag && oldTag !== newTag) {
                const clients = await self.clients.matchAll({ type: 'window' });
                clients.forEach(c => c.postMessage({ type: 'SW_APP_UPDATED' }));
              }
            }
            return res;
          }).catch(() => cached);
          if (cached) {
            event.waitUntil(netFetch);
            return cached;
          }
          return netFetch;
        })
      )
    );
    return;
  }

  // Cache-first for vendor PDF.js, icons, and manifest
  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE_NAME).then(c => c.put(req, copy));
      return res;
    }))
  );
});
