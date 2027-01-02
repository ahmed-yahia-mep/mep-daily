/* MEP Engineer Companion service worker — v147
   Page + app code + data: network-first (a stale UI or stale bank must never survive an update).
   Fonts + icons: cache-first (they never change).
   Offline: falls back to the last cached copy. */
var CACHE = 'mep-daily-v132';
var PAGE = ["./", "./index.html", "./app.js", "./app.css", "./fonts-extra.css", "./bites.js", "./manifest.webmanifest", "./hv41.json", "./hv42.json", "./hv43.json", "./hv44.json", "./hv45.json", "./hv46.json", "./fire01.json", "./fire02.json", "./fire03.json", "./fire04.json", "./fire05.json", "./tf.json", "./essay.json", "./facts.json", "./code01.json", "./code02.json", "./code03.json", "./code04.json", "./code05.json", "./code06.json"];
var STATIC = ["./plex-ar-400.woff2", "./plex-ar-500.woff2", "./plex-ar-600.woff2", "./plex-ar-700.woff2", "./plex-la-400.woff2", "./plex-la-600.woff2", "./icon-192-v2.png", "./icon-512-v2.png", "./icon-maskable-512-v2.png", "./apple-touch-icon.png", "./favicon-32.png"];
var TIMEOUT = 6000;

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(PAGE.concat(STATIC).map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function put(req, res) {
  if (!res || res.status !== 200 || res.type === 'opaque') return;
  var copy = res.clone();
  caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
}

function networkFirst(req) {
  var net = fetch(req, { cache: 'no-store' }).then(function (res) { put(req, res); return res; });
  var slow = new Promise(function (resolve, reject) { setTimeout(function () { reject(new Error('timeout')); }, TIMEOUT); });
  return Promise.race([net, slow]).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || net;
    });
  });
}

function cacheFirst(req) {
  return caches.match(req, { ignoreSearch: true }).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) { put(req, res); return res; });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  var p = url.pathname;
  if (/\.(woff2|png|ico)$/.test(p)) { e.respondWith(cacheFirst(req)); return; }
  if (p.endsWith('/') || /\.(html|js|css|json|webmanifest)$/.test(p)) { e.respondWith(networkFirst(req)); return; }
});
