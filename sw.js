const CACHE = 'redquill-static-v8';
const SHELL = [
  './',
  './index.html',
  './review-engine.js',
  './manifest.webmanifest',
  './icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './img/paper-light.jpg',
  './img/paper-dark.jpg',
  './vendor/gsap.min.js',
  './vendor/ScrollTrigger.min.js',
  './vendor/three.module.js',
  './vendor/three.core.js',
  './vendor/lenis.mjs',
  './assets/fonts/fraunces-latin-400-normal.woff2',
  './assets/fonts/fraunces-latin-400-italic.woff2',
  './assets/fonts/fraunces-latin-600-normal.woff2',
  './assets/fonts/fraunces-latin-800-normal.woff2',
  './assets/fonts/caveat-latin-500-normal.woff2',
  './assets/fonts/caveat-latin-700-normal.woff2',
  './assets/fonts/jetbrains-mono-latin-400-normal.woff2',
  './assets/fonts/jetbrains-mono-latin-500-normal.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map((path) => new URL(path, self.registration.scope)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => (name.startsWith('redquill-static-') || name.startsWith('marginalia-static-')) && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const page = new URL('./index.html', self.registration.scope);
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(page, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(page)) || new Response('Redquill is not available offline yet.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const own = /\.(?:html|js|webmanifest)$/.test(new URL(request.url).pathname) && !request.url.includes('/vendor/');
    const cached = own ? null : await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      const stale = await caches.match(request);
      if (stale) return stale;
      return new Response('This local asset is not available offline.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
