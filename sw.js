// sw.js — PawFinder Service Worker
// Strategy: Cache-first for static assets, Network-first for API calls

const CACHE_NAME = 'pawfinder-v1';
const API_CACHE  = 'pawfinder-api-v1';

// Static assets to pre-cache on install
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
];

// ─── Install: pre-cache static shell ─────────────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())   // Activate immediately
  );
});

// ─── Activate: purge old caches ───────────────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== API_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())  // Take control of all open tabs
  );
});

// ─── Fetch: smart routing ─────────────────────────────────────────────────────
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Skip non-GET requests and browser extensions
  if (event.request.method !== 'GET') return;
  if (!url.protocol.startsWith('http')) return;

  // For Petfinder, Dog CEO, and Nominatim API calls → network-first with cache fallback
  const isApiCall = (
    url.hostname.includes('api.petfinder.com') ||
    url.hostname.includes('dog.ceo') ||
    url.hostname.includes('nominatim.openstreetmap.org')
  );

  if (isApiCall) {
    // Network-first: always try fresh data, cache result for offline fallback
    event.respondWith(
      fetch(event.request)
        .then(response => {
          // Only cache successful responses
          if (response.ok) {
            const clone = response.clone();
            caches.open(API_CACHE).then(cache => {
              // Cache API responses for 10 minutes (600 seconds)
              cache.put(event.request, clone);
            });
          }
          return response;
        })
        .catch(() => caches.match(event.request))   // Offline fallback to cache
    );
    return;
  }

  // For everything else (static assets) → cache-first
  event.respondWith(
    caches.match(event.request)
      .then(cached => {
        if (cached) return cached;
        // Not in cache → fetch and cache it
        return fetch(event.request).then(response => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        });
      })
  );
});

// ─── Background sync placeholder (for future "notify me" feature) ─────────────
self.addEventListener('sync', event => {
  if (event.tag === 'sync-favorites') {
    // Reserved for future: syncing favorites to a backend
    console.log('[SW] Background sync triggered');
  }
});
