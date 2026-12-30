/**
 * Bengal Safety Map - Service Worker (v2)
 * Uses separate caches for the application shell vs. persistent regional offline packages,
 * caches runtime Next.js static chunks for full offline hydration, and never fakes 200 OK offline responses.
 */

const SHELL_CACHE = 'bsm-shell-v3';
const DATA_CACHE = 'bsm-data-v1';
const TILE_CACHE = 'bsm-tiles-v1';
const MAX_TILE_CACHE_ENTRIES = 400;
const TILE_HOSTS = new Set(['tiles.openfreemap.org', 'protomaps.github.io', 'api.maptiler.com']);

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
  withScope('/data/kmc_wards.geojson'),
  withScope('/map-assets/sprites/v4/light.json'),
  withScope('/map-assets/sprites/v4/light.png'),
  withScope('/map-assets/sprites/v4/dark.json'),
  withScope('/map-assets/sprites/v4/dark.png'),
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
          .filter((key) => key !== SHELL_CACHE && key !== DATA_CACHE && key !== TILE_CACHE)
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

async function cacheTileWithQuota(request) {
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
        if (typeof cache.keys === 'function') {
          const keys = await cache.keys();
          if (keys.length > MAX_TILE_CACHE_ENTRIES) {
            const overflow = keys.length - MAX_TILE_CACHE_ENTRIES;
            await Promise.all(keys.slice(0, overflow).map((oldReq) => cache.delete(oldReq)));
          }
        }
      }
      return response;
    })
    .catch(() => cached || Response.error());
  return cached || fetchPromise;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // Never intercept or fake responses for non-GET mutations (e.g., POST /api/v1/feedback)
  if (request.method !== 'GET') {
    return;
  }

  if (url.origin !== self.location.origin) {
    if (TILE_HOSTS.has(url.hostname)) {
      event.respondWith(cacheTileWithQuota(request));
    }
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

  // Do not duplicate large .pmtiles binaries in shell cache (managed explicitly via IndexedDB)
  if (url.pathname.endsWith('.pmtiles')) {
    return;
  }

  if (
    url.pathname.startsWith(withScope('/_next/static/')) ||
    url.pathname.startsWith(withScope('/icons/')) ||
    url.pathname.startsWith(withScope('/data/')) ||
    url.pathname.startsWith(withScope('/map-assets/')) ||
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
