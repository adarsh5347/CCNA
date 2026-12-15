const CACHE_NAME = 'ccna-prep-v90';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/guide',
  '/labs',
  '/subnet',
  '/videos',
  '/analytics',
  '/support',
  '/privacy',
  '/terms',
  '/assets/css/styles.css',
  '/assets/js/app.js',
  '/assets/js/routes.js',
  '/assets/js/command-palette.js',
  '/assets/js/daily-and-share.js',
  '/assets/js/core.js',
  '/assets/js/auth.js',
  '/assets/js/quiz-engine.js',
  '/assets/js/timer.js',
  '/assets/js/streak.js',
  '/assets/js/review.js',
  '/assets/js/subnetting.js',
  '/assets/js/topology.js',
  '/assets/js/data.js',
  '/assets/js/qb/index.js',
  '/assets/js/qb/build.js',
  '/assets/js/qb/chapters/v1p1.js',
  '/assets/js/qb/chapters/v1p2.js',
  '/assets/js/qb/chapters/v1p3.js',
  '/assets/js/qb/chapters/v2p1.js',
  '/assets/js/qb/chapters/v2p2.js',
  '/assets/js/qb/chapters/v11_elite.js',
  '/assets/js/guide-ui.js',
  '/assets/js/guide/index.js',
  '/assets/js/guide/v1p1.js',
  '/assets/js/guide/v1p2.js',
  '/assets/js/guide/v1p3.js',
  '/assets/js/guide/v2p1.js',
  '/assets/js/guide/v2p2.js',
  '/assets/js/firebase.js',
  '/assets/js/firebase-lazy.js',
  '/assets/js/videos.js',
  '/assets/js/config.js',
  '/assets/js/cli.js',
  '/assets/js/labs.js',
  '/assets/js/subscription.js',
  '/assets/js/account.js',
  '/assets/js/admin.js',
  '/assets/icon.svg',
  '/assets/og-image.png',
  '/assets/icons/icon-180.png',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/icon-maskable-512.png'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(
        ASSETS.map(url =>
          cache.add(url).catch(err => {
            console.warn('Precache skip:', url, err?.message || err);
          })
        )
      )
    )
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  // Only intercept GET requests from the local origin
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) {
    return;
  }

  // Never cache Firebase Auth handler paths, Vercel Analytics/Insights, or sensitive admin routes
  const reqUrl = new URL(e.request.url);
  if (
    reqUrl.pathname.startsWith('/__/auth/') ||
    reqUrl.pathname.startsWith('/_vercel/') ||
    reqUrl.pathname === '/admin' ||
    reqUrl.searchParams.get('page') === 'admin'
  ) {
    return;
  }

  // Network-first strategy: always try the network, fall back to cache (with query-string normalization and SPA navigation fallback)
  e.respondWith(
    fetch(e.request)
      .then(networkResponse => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(e.request, clone));
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(e.request, { ignoreSearch: true });
        if (cached) return cached;
        if (e.request.mode === 'navigate') {
          return (
            (await caches.match('/index.html', { ignoreSearch: true })) ||
            (await caches.match('/', { ignoreSearch: true }))
          );
        }
        return new Response('Offline resource unavailable', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      })
  );
});
