/* Service worker: agar aplikasi bisa dipasang di layar HP/tablet dan cepat dibuka.
   Data selalu diambil langsung dari server (tidak disimpan di HP). */
const CACHE = 'ppai-v1';
const INTI = ['/', '/index.html', '/gas-shim.js', '/qrcode.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(INTI); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') === 0) return;
  // Utamakan jaringan (versi terbaru), pakai simpanan bila sedang luring
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok && INTI.indexOf(u.pathname) >= 0) { const salin = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, salin); }); }
    return r;
  }).catch(function () {
    return caches.match(e.request).then(function (m) { return m || caches.match('/index.html'); });
  }));
});
