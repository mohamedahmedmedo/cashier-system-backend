/* Cashier System Service Worker
 *
 * Strategy:
 *  - GET /api/* → Network first, fallback to cache (for products, categories)
 *  - GET /static/* → Cache first
 *  - POST/PUT/DELETE → Always go to network (client queues in IndexedDB if offline)
 *  - Pages → Network first, fallback to cached /offline page
 */

const CACHE_VERSION = 'v1';
const STATIC_CACHE = `static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `runtime-${CACHE_VERSION}`;
const API_CACHE = `api-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  '/',
  '/pos',
  '/manifest.json',
  '/offline',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      // Best-effort precache — failures shouldn't block SW install
      return Promise.all(
        PRECACHE_URLS.map((url) =>
          cache.add(url).catch((err) => console.warn('[SW] precache failed:', url, err))
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => ![STATIC_CACHE, RUNTIME_CACHE, API_CACHE].includes(key))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests (POST/PUT/DELETE) — those go straight to network,
  // and the client app queues them in IndexedDB if offline.
  if (request.method !== 'GET') return;

  // Skip Supabase / external APIs that have their own caching
  if (url.hostname.includes('supabase')) return;

  // Skip Next.js RSC payloads (handled by Next.js itself)
  if (url.pathname.startsWith('/_next/')) {
    // Cache static assets within _next
    if (url.pathname.match(/\.(js|css|woff2?|ttf|otf|png|jpg|svg)$/)) {
      event.respondWith(cacheFirst(request));
    }
    return;
  }

  // API GET requests: network first, cache fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirst(request, API_CACHE));
    return;
  }

  // Pages: network first, offline page fallback
  event.respondWith(
    networkFirst(request, RUNTIME_CACHE).catch(() => caches.match('/offline'))
  );
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    return new Response('Offline', { status: 503 });
  }
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw err;
  }
}

// Listen for messages from the app (e.g., to skip waiting)
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

// Push notification handler
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'إشعار', body: event.data.text() };
  }

  const options = {
    body: payload.body ?? '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: payload.tag ?? 'cashier-notification',
    data: { url: payload.url ?? '/' },
    dir: 'rtl',
    lang: 'ar',
    vibrate: [100, 50, 100],
    requireInteraction: payload.type === 'critical',
  };

  event.waitUntil(
    self.registration.showNotification(payload.title ?? 'نظام الكاشير', options)
  );
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // Check if there's already a window open
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      // Open new window
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    })
  );
});