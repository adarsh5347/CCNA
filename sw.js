const CACHE_NAME = 'ccna-prep-v100';
const NETWORK_TIMEOUT_MS = 3000;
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
  '/assets/js/bank-meta.js',
  '/assets/js/study-coach.js',
  '/assets/js/srs.js',
  '/assets/js/sync-engine.js',
  '/assets/js/modal-a11y.js',
  '/assets/js/labs-ui.js',
  '/assets/js/videos-ui.js',
  '/assets/js/support-ui.js',
  '/assets/js/mobile-ergonomics.js',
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
  '/assets/js/qb/chapters/v20_blueprint.js',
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

  const isStaticMedia = (pathname) =>
    pathname === '/manifest.json' ||
    pathname === '/assets/icon.svg' ||
    pathname === '/assets/og-image.png' ||
    pathname.startsWith('/assets/icons/');

  const putInCache = (request, response) => {
    if (response && response.status === 200 && response.type === 'basic') {
      const clone = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, clone)).catch(() => {});
    }
    return response;
  };

  // Stale-While-Revalidate for immutable/slow-changing static media & manifest
  if (isStaticMedia(reqUrl.pathname)) {
    e.respondWith(
      caches.match(e.request, { ignoreSearch: true }).then(cached => {
        const networkFetch = fetch(e.request)
          .then(res => putInCache(e.request, res))
          .catch(() => cached);
        if (cached) {
          e.waitUntil(networkFetch);
          return cached;
        }
        return networkFetch.then(res => res || new Response('Offline resource unavailable', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        }));
      })
    );
    return;
  }

  // Lie-Fi-resilient Network-First with timeout fallback for HTML/JS/CSS
  const offlineFallback = async () => {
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
  };

  e.respondWith(
    (async () => {
      const cachedPromise = caches.match(e.request, { ignoreSearch: true });
      const networkPromise = fetch(e.request).then(res => putInCache(e.request, res));
      const cached = await cachedPromise;

      if (cached) {
        let timeoutId;
        const timeoutPromise = new Promise(resolve => {
          timeoutId = setTimeout(() => resolve(cached), NETWORK_TIMEOUT_MS);
        });
        try {
          const winner = await Promise.race([
            networkPromise.then(res => {
              clearTimeout(timeoutId);
              return res;
            }),
            timeoutPromise
          ]);
          // Keep slow background revalidation alive to refresh cache silently
          e.waitUntil(networkPromise.catch(() => {}));
          return winner;
        } catch {
          clearTimeout(timeoutId);
          return cached;
        }
      }

      try {
        return await networkPromise;
      } catch {
        return offlineFallback();
      }
    })()
  );
});
