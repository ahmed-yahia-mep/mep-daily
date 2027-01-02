/* MEP Daily service worker — v14
   Page + app code: network-first (a stale UI must never survive an update).
   Fonts + icons: cache-first (they never change).
   Offline: falls back to the last cached copy. */
var CACHE = 'mep-daily-v125';
var PAGE = ['./', './index.html', './app.js', './styles.css', './fonts-extra.css', './manifest.webmanifest', './bank-parts.json', './hv41.json', './hv42.json', './hv43.json', './hv44.json', './hv45.json', './hv46.json', './fire01.json', './fire02.json', './fire03.json', './fire04.json', './fire05.json', './essay.json', './tf.json', './facts.json', './meta.json'];
var STATIC = ['./cairo-arabic.woff2', './cairo-latin.woff2', './icon-192-v2.png', './icon-512-v2.png', './icon-maskable-512-v2.png', './apple-touch-icon.png', './favicon-32.png'];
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
  var net = fetch(req, { cache: 'no-store' }).then(function (res) {
    put(req, res);
    return res;
  });
  var slow = new Promise(function (resolve, reject) {
    setTimeout(function () { reject(new Error('timeout')); }, TIMEOUT);
  });
  return Promise.race([net, slow]).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return net.catch(function () { return caches.match('./index.html'); });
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
  if (url.origin !== self.location.origin) return;

  var path = url.pathname;
  var isPage = req.mode === 'navigate' || /\.html$/.test(path) || path === '/mep-daily/';
  var isCode = /\.(js|css|json|webmanifest)$/.test(path);

  if (isPage || isCode) { e.respondWith(networkFirst(req)); }
  else { e.respondWith(cacheFirst(req)); }
});

/* ---- notifications: default channel, so the phone plays its own sound ---- */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var slot = (e.notification.data && e.notification.data.slot) || '';
  var url = './' + (slot ? ('?slot=' + slot) : '');
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf('mep-daily') !== -1) { list[i].focus(); return; }
    }
    return clients.openWindow(url);
  }));
});
self.addEventListener('push', function (e) {
  var d = { title: 'MEP Daily', body: 'أسئلة النهاردة مستنياك', slot: '' };
  try { if (e.data) d = Object.assign(d, e.data.json()); } catch (err) {}
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body, tag: 'mep-slot-' + (d.slot || 'now'),
    icon: './icon-192-v2.png', badge: './favicon-32.png',
    silent: false, vibrate: [80, 40, 80], data: { slot: d.slot || '' }
  }));
});
