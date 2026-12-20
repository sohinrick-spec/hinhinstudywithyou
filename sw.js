/* HinHin Study With You — PWA Service Worker
 * - Never intercepts POST / cross-origin API calls (GAS, Arena, Google Sign-In)
 * - Cache-first for hashed build assets & MCQ figures / pet art (with bounded cache)
 * - Network-first for HTML & JSON snapshots (falls back to cache when offline)
 */

const CACHE_PREFIX = 'hinhin-bio-';
const BUILD_VERSION = 'v1';
const STATIC_CACHE = `${CACHE_PREFIX}static-${BUILD_VERSION}`;
const PET_CACHE = `${CACHE_PREFIX}pet-v1`;
const MEDIA_CACHE = `${CACHE_PREFIX}media-v1`;
const MAX_MEDIA_ENTRIES = 800;

// The build fills this list with the exact hashed assets used by index.html.
const SHELL = [];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(STATIC_CACHE);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  const keep = new Set([STATIC_CACHE, PET_CACHE, MEDIA_CACHE]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && !keep.has(key))
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache version.json or large PDF guides inside SW media slots
  if (url.pathname.endsWith('/version.json') || /\.pdf$/i.test(url.pathname)) return;

  // Cache-first for Vite hashed assets & static media (MCQ figures, pet sprites)
  const isMedia = /\.(webp|png|jpg|jpeg|svg|ico|woff2)$/i.test(url.pathname);
  const isHashedAsset = url.pathname.includes('/assets/') && /\.(js|css)$/i.test(url.pathname);

  if (isHashedAsset || isMedia) {
    const isPetOrIcon = isMedia && (url.pathname.includes('/cat-room-art/') || /\/(?:hin-hin-icon\.jpg|study-flask\.svg)$/i.test(url.pathname));
    const targetCache = isPetOrIcon ? PET_CACHE : isMedia ? MEDIA_CACHE : STATIC_CACHE;
    event.respondWith(
      caches.open(targetCache).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
          if (isMedia && !isPetOrIcon) void trimCache(MEDIA_CACHE, MAX_MEDIA_ENTRIES);
        }
        return response;
      })
    );
    return;
  }

  // Network-first for HTML pages and JSON data (e.g. past-paper questions.json)
  if (request.mode === 'navigate' || url.pathname.endsWith('.json')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const saved = await caches.match(request, {ignoreSearch:true});
          if (saved) return saved;
          const root = new URL(self.registration.scope);
          if (url.pathname === root.pathname || url.pathname === root.pathname + 'index.html') {
            return (await caches.match('./index.html')) || Response.error();
          }
          return Response.error();
        })
    );
  }
});
