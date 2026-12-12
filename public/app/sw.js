/* Unscrollable app shell. Keeps the screens and the last loaded data on the device,
   so a bad connection shows "offline, showing saved data" instead of a blank page or a sign-in screen.
   Network first: online you always get the newest files. Cleared when you sign out. */
var V = 'uns-shell-1.9.33';
var SHELL = ['/app/', '/app/app.css', '/app/eye.js', '/app/early.js', '/app/favicon.svg', '/app/icon-192.png',
  '/app/js/boot.js', '/app/js/core.js', '/app/js/feel.js', '/app/js/screens_a.js', '/app/js/screens_b.js', '/app/js/screens_c.js', '/app/js/screens_d.js',
  '/app/js/releases.js', '/app/js/live.js', '/app/js/build.js', '/app/js/intake.js', '/app/js/clients.js', '/app/js/contracts.js', '/app/js/calview.js', '/app/js/calendar.js', '/app/js/feed.js', '/app/js/fmt.js', '/app/js/clip.js', '/app/js/editorview.js', '/app/js/delivery.js', '/app/js/insview.js', '/app/js/inspire.js', '/app/js/pillars.js', '/app/js/anview.js', '/app/js/analytics.js', '/app/js/mobile.js', '/app/js/phone.js', '/app/js/creator.js'];
var DATA = ['/app/api/me', '/app/api/data'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function keep(req, res) {
  if (res && res.ok && !res.redirected && res.type === 'basic') {
    var copy = res.clone();
    caches.open(V).then(function (c) { c.put(req, copy); }).catch(function () {});   // req may be a path such as '/app/'
  }
  return res;
}

var WAIT = self.UNS_SW_WAIT || 3000;   // ms to wait for the network before the saved copy

/* the network, but give up waiting after ms (the request keeps going and still updates the saved copy) */
function race(req, saveAs, ms) {
  var net = fetch(req).then(function (res) { return keep(saveAs, res); });
  return caches.match(saveAs).then(function (hit) {
    if (!hit) return net.catch(function () { return offline(); });
    var marked = function () { var r = new Response(hit.body, { status: hit.status, headers: { 'content-type': (hit.headers && hit.headers.get && hit.headers.get('content-type')) || 'application/json', 'x-uns-saved': '1' } }); return r; };
    return new Promise(function (resolve) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; resolve(marked()); } }, ms);
      net.then(function (res) { if (!done) { done = true; clearTimeout(t); resolve(res); } }, function () { if (!done) { done = true; clearTimeout(t); resolve(marked()); } });
    });
  });
}
function offline() { return new Response('You are offline.', { status: 503, headers: { 'content-type': 'text/plain' } }); }

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.indexOf('/app') !== 0) return;
  if (url.pathname === '/app/api/logout' && req.method === 'POST') {
    e.respondWith(fetch(req).then(function (res) { if (res.ok) caches.delete(V); return res; }));
    return;
  }
  if (req.method !== 'GET') return;
  if (url.pathname.indexOf('/app/api/') === 0 && DATA.indexOf(url.pathname) < 0) return;
  if (url.pathname === '/app/sw.js' || url.pathname.indexOf('/app/login') === 0 || url.pathname.indexOf('/app/forgot') === 0 || url.pathname.indexOf('/app/reset') === 0 || url.pathname.indexOf('/app/r/') === 0 || url.pathname.indexOf('/app/c/') === 0 || url.pathname === '/app/c' || url.pathname.indexOf('/app/door') === 0 || url.pathname.indexOf('/app/review') === 0 || url.pathname.indexOf('/app/s/') === 0 || url.pathname.indexOf('/app/sign') === 0) return;
  var fresh = req.headers && req.headers.get && req.headers.get('x-uns-fresh') === '1';
  if (DATA.indexOf(url.pathname) >= 0) { e.respondWith(fresh ? fetch(req).then(function (res) { return keep(req, res); }) : race(req, req, WAIT)); return; }
  if (req.mode === 'navigate') { e.respondWith(race(req, '/app/', WAIT)); return; }
  /* app files: the phone's copy at once, the network refreshes it for next time */
  e.respondWith(caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) { return keep(req, res); });
    if (hit) { net.catch(function () {}); return hit; }
    return net.catch(function () { return offline(); });
  }));
});
