// The Spooner Garage — offline-capable service worker.
// Strategy:
//   • map tiles (OpenStreetMap)      -> cache-first (so a viewed/downloaded route works offline)
//   • /_next/static, icons, uploads  -> cache-first (immutable-ish assets)
//   • same-origin navigations/RSC    -> network-first, fall back to cache
//   • /api/* and non-GET             -> network only (never cached)
const VERSION = 'sg-v2';
const SHELL = `${VERSION}-shell`;
const TILES = `${VERSION}-tiles`;
const TILE_LIMIT = 1500;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > max) {
    for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
  }
}

function isTile(url) {
  return /(^|\.)tile\.openstreetmap\.org$/.test(url.hostname) || /tile\.opentopomap\.org$/.test(url.hostname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Map tiles: cache-first.
  if (isTile(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(TILES);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.status === 200) { cache.put(req, res.clone()); trim(TILES, TILE_LIMIT); }
        return res;
      } catch {
        return hit || Response.error();
      }
    })());
    return;
  }

  if (url.origin !== self.location.origin) return; // other cross-origin: let it pass

  if (url.pathname.startsWith('/api/')) return; // never cache API/auth

  // Static assets & uploads: cache-first.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/uploads/') ||
      /\.(png|jpg|jpeg|webp|svg|ico|woff2?|css|js)$/.test(url.pathname) ||
      url.pathname === '/manifest.webmanifest') {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.status === 200) cache.put(req, res.clone());
        return res;
      } catch {
        return hit || Response.error();
      }
    })());
    return;
  }

  // Navigations & everything else same-origin: network-first, fall back to cache.
  event.respondWith((async () => {
    const cache = await caches.open(SHELL);
    try {
      const res = await fetch(req);
      if (res && res.status === 200) cache.put(req, res.clone());
      return res;
    } catch {
      const hit = await cache.match(req);
      if (hit) return hit;
      // last resort: cached home page
      const home = await cache.match('/');
      return home || Response.error();
    }
  })());
});
