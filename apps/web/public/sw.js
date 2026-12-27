/**
 * Bengal Safety Map - Service Worker (v2)
 * Uses separate caches for the application shell vs. persistent regional offline packages,
 * caches runtime Next.js static chunks for full offline hydration, and never fakes 200 OK offline responses.
 */

const SHELL_CACHE = 'bsm-shell-v2';
const DATA_CACHE = 'bsm-data-v1';

// Support both root hosting ("") and subpath deployments such as GitHub Pages ("/repo")
const SCOPE_PATH =
  self.registration && self.registration.scope
    ? new URL(self.registration.scope).pathname.replace(/\/$/, '')
    : '';

const withScope = (p) => `${SCOPE_PATH}${p}`;

const PRECACHE_URLS = [
  withScope('/'),
  withScope('/privacy/'),
  withScope('/terms/'),
  withScope('/license/'),
  withScope('/manifest.json'),
  withScope('/icon.svg'),
  withScope('/icons/icon-192.png'),
  withScope('/icons/icon-512.png'),
  withScope('/icons/icon-192-maskable.png'),
  withScope('/icons/icon-512-maskable.png'),
  withScope('/icons/apple-touch-icon.png'),
  withScope('/data/kolkata_metro_demo.json'),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function networkFirstApi(request) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && request.method === 'GET') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    return new Response(
      JSON.stringify({
        error: 'offline',
        message: 'Network unavailable and no cached API response found.',
        is_offline: true,
      }),
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'X-BSM-Offline': '1',
        },
      }
    );
  }
}

async function staleWhileRevalidateShell(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then((response) => {
      if (response.ok) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => cached);
  return cached || fetchPromise;
}

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return (await cache.match(request)) || (await cache.match(withScope('/'))) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never intercept or fake responses for non-GET mutations (e.g., POST /api/v1/feedback)
  if (request.method !== 'GET') {
    return;
  }

  if (url.pathname.startsWith('/api/') || url.pathname.startsWith(withScope('/api/'))) {
    event.respondWith(networkFirstApi(request));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (
    url.pathname.startsWith(withScope('/_next/static/')) ||
    url.pathname.startsWith(withScope('/icons/')) ||
    url.pathname.startsWith(withScope('/data/')) ||
    url.pathname === withScope('/manifest.json') ||
    url.pathname === withScope('/icon.svg')
  ) {
    event.respondWith(staleWhileRevalidateShell(request));
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
