// Minimal service worker — enables install-to-home-screen without caching
// (avoids stale auth state). Requests pass straight through to the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* passthrough */ });
