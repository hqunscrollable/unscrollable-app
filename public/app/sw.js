/* Unscrollable app shell: app files kept by content hash (a file whose hash is unchanged is never downloaded again),
   saved data and the app page for a bad connection. Hashes come from scripts/build-assets.mjs (npm run deploy runs it). */
var V = 'uns-shell-1.9.51';  // label
/* BUILD:START (written by scripts/build-assets.mjs, do not edit by hand) */
var BUILD = '5971d592';
var FILES = {
  '/app/app.css': '9e46afdb',
  '/app/early.js': 'dd902e32',
  '/app/eye.js': 'b882b695',
  '/app/favicon.svg': '5b81378e',
  '/app/icon-180.png': '9e2747ce',
  '/app/icon-192.png': '81df5dc6',
  '/app/js/accountview.js': '6a870e21',
  '/app/js/analytics.js': '3c182dfa',
  '/app/js/anview.js': '2b899a50',
  '/app/js/api.js': 'b6d3e5c1',
  '/app/js/billing.js': '253762dc',
  '/app/js/boot.js': '2486b2e3',
  '/app/js/build.js': '601df8ed',
  '/app/js/busyview.js': '304b90ac',
  '/app/js/calendar.js': '1420e19f',
  '/app/js/calview.js': '8c7e3d85',
  '/app/js/clients.js': '29f532d5',
  '/app/js/clip.js': 'd69ec284',
  '/app/js/contracts.js': '954ef302',
  '/app/js/core.js': 'b4fe1fb6',
  '/app/js/creator.js': 'd305fbac',
  '/app/js/delivery.js': '31eedaae',
  '/app/js/editorview.js': '2d86561d',
  '/app/js/feed.js': '44bb7904',
  '/app/js/feel.js': '84872f1b',
  '/app/js/fmt.js': '7a091734',
  '/app/js/inspire.js': 'd1badea8',
  '/app/js/insview.js': '523ddca9',
  '/app/js/intake.js': '530a7edd',
  '/app/js/live.js': '689890b6',
  '/app/js/mention.js': '323ebd38',
  '/app/js/mobile.js': '1ebb1496',
  '/app/js/outbox.js': '9987862c',
  '/app/js/phone.js': 'b716026b',
  '/app/js/pillars.js': '6aebdbb5',
  '/app/js/releases.js': '6df51ae3',
  '/app/js/screens_a.js': '945c58fd',
  '/app/js/screens_b.js': '32601798',
  '/app/js/screens_c.js': 'a2e7fc2b',
  '/app/js/screens_d.js': 'f80930af',
  '/app/js/version.js': '83d6c088',
  '/app/refresh.js': '3efb4d84'
};
var CORE = [
  '/app/js/boot.js',
  '/app/app.css',
  '/app/eye.js',
  '/app/early.js',
  '/app/refresh.js',
  '/app/js/version.js',
  '/app/js/creator.js',
  '/app/js/core.js',
  '/app/js/feel.js',
  '/app/js/screens_a.js',
  '/app/js/screens_b.js',
  '/app/js/screens_c.js',
  '/app/js/accountview.js',
  '/app/js/live.js',
  '/app/js/mobile.js',
  '/app/js/phone.js'
];
/* BUILD:END */
var FILES_CACHE = 'uns-files', DATA_CACHE = 'uns-data', HASH_KEY = '/__uns_hashes';
var DATA = ['/app/api/me', '/app/api/data'];
/* saved list calls: never add anything with a link or secret */
var API_READ = /^\/app\/api\/(clients|calendar|delivery|inspiration|intake|pillars|analytics)$/;
var WAIT = self.UNS_SW_WAIT || 3000;

var H = null, hq = Promise.resolve();
function loadHashes() {
  if (H) return Promise.resolve(H);
  return caches.open(FILES_CACHE).then(function (c) { return c.match(HASH_KEY); })
    .then(function (r) { return r ? r.text() : '{}'; })
    .then(function (t) { try { H = JSON.parse(t) || {}; } catch (e) { H = {}; } return H; })
    .catch(function () { H = {}; return H; });
}
function saveHash(path, h) { // one write at a time
  hq = hq.then(loadHashes).then(function (m) {
    if (h === null) delete m[path]; else m[path] = h;
    return caches.open(FILES_CACHE).then(function (c) { return c.put(HASH_KEY, new Response(JSON.stringify(m), { headers: { 'content-type': 'application/json' } })); });
  }).catch(function () {});
  return hq;
}
var VERIFY = self.UNS_VERIFY !== false;
function hex8(buf) { var a = new Uint8Array(buf), o = ''; for (var i = 0; i < 4; i++) o += (a[i] < 16 ? '0' : '') + a[i].toString(16); return o; }
/* 1.9.47.2: line endings do not count (the hash in this file is made with carriage returns removed). */
function noCR(b) { var a = new Uint8Array(b), o = new Uint8Array(a.length), n = 0; for (var i = 0; i < a.length; i++) if (a[i] !== 13) o[n++] = a[i]; return o.subarray(0, n); }
function genuine(path, res) {
  var ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
  if (/text\/html/i.test(ct)) return Promise.resolve(false); // never keep a sign-in page as a script
  if (!VERIFY || typeof crypto === 'undefined' || !crypto.subtle) return Promise.resolve(true);
  return res.clone().arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', noCR(b)); }).then(function (d) { return hex8(d) === FILES[path]; }, function () { return false; });
}
function store(path, res) {
  if (!(res && res.ok && !res.redirected && res.type === 'basic')) return Promise.resolve(false);
  return genuine(path, res).then(function (good) {
    if (!good) return false;
    var copy = res.clone(), want = FILES[path];
    return caches.open(FILES_CACHE).then(function (c) { return c.put(path, copy); }).then(function () { return saveHash(path, want); }).then(function () { return true; });
  }).catch(function () { return false; });
}
/* dropped request or 502/503/504: tried again 3 times, a 404 never */
var RETRY = self.UNS_SW_RETRY || [500, 1500, 3500];
function tryFetch(req, i) {
  var more = i < RETRY.length, again = function () { return new Promise(function (r) { setTimeout(r, RETRY[i]); }).then(function () { return tryFetch(req, i + 1); }); };
  return fetch(req).then(function (res) { return more && (res.status === 502 || res.status === 503 || res.status === 504) ? again() : res; }, function (e) { if (more) return again(); throw e; });
}
function pull(path) {
  return tryFetch(path, 0).then(function (res) { return store(path, res).then(function () { return res; }); });
}
function offline() { return new Response('You are offline.', { status: 503, headers: { 'content-type': 'text/plain' } }); }

self.addEventListener('install', function (e) {
  e.waitUntil(loadHashes().then(function (m) {
    return caches.open(FILES_CACHE).then(function (c) {
      return Promise.all(CORE.map(function (p) {
        return c.match(p).then(function (hit) { return (hit && m[p] === FILES[p]) ? null : pull(p).catch(function () {}); });
      }));
    });
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== FILES_CACHE && k !== DATA_CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () {
    return caches.open(FILES_CACHE).then(function (c) {
      return c.keys().then(function (reqs) {
        return Promise.all(reqs.map(function (r) {
          var p = new URL(r.url).pathname;
          if (p.indexOf('/app/') === 0 && !FILES[p]) return c.delete(r).then(function () { return saveHash(p, null); });
        }));
      });
    });
  }).then(function () { return self.clients.claim(); }));
});

function warm() {
  return loadHashes().then(function (m) {
    return caches.open(FILES_CACHE).then(function (c) {
      return Promise.all(Object.keys(FILES).filter(function (p) { return p.indexOf('/app/js/') === 0 && CORE.indexOf(p) < 0; }).map(function (p) {
        return c.match(p).then(function (hit) { return (hit && m[p] === FILES[p]) ? null : pull(p).catch(function () {}); });
      }));
    });
  });
}
self.addEventListener('message', function (e) { if (e.data === 'warm' && e.waitUntil) e.waitUntil(warm()); });

function put(saveAs, body, ct, tag) {
  var h = { 'content-type': ct || 'application/json', 'x-uns-at': String(Date.now()) }; if (tag) h['x-uns-etag'] = tag;
  caches.open(DATA_CACHE).then(function (c) { c.put(saveAs, new Response(body, { status: 200, headers: h })); }).catch(function () {});
}
function keep(saveAs, res) {
  if (res && res.ok && !res.redirected && res.type === 'basic') put(saveAs, res.clone().body, res.headers.get('content-type'), res.headers.get('etag'));
  else if (res && res.status === 401) caches.delete(DATA_CACHE).catch(function () {});
  return res;
}
function netRead(req, saveAs, hit) {
  var tag = hit && hit.headers.get('x-uns-etag'), r = req;
  if (tag && req.headers.forEach) { var h = {}; req.headers.forEach(function (v, k) { h[k] = v; }); h['if-none-match'] = tag; r = new Request(req.url, { headers: h, credentials: 'same-origin' }); }
  return fetch(r).then(function (res) {
    if (!(tag && res.status === 304)) return keep(saveAs, res);
    var ct = hit.headers.get('content-type'); put(saveAs, hit.clone().body, ct, tag);
    return new Response(hit.clone().body, { status: 200, headers: { 'content-type': ct } });
  });
}
function saved(saveAs) { return caches.open(DATA_CACHE).then(function (c) { return c.match(saveAs); }); }

function race(req, saveAs, ms, nav) {
  return saved(saveAs).then(function (hit) {
    if (!hit && nav) return tryFetch(req, 0).then(function (res) { return keep(saveAs, res); }).catch(function () { return offline(); });
    var net = netRead(req, saveAs, hit);
    if (!hit) return net.catch(function () { return offline(); });
    var old = hit.clone();
    var marked = function () { var h = { 'content-type': (old.headers && old.headers.get && old.headers.get('content-type')) || 'application/json', 'x-uns-saved': '1' }, at = old.headers && old.headers.get && old.headers.get('x-uns-at'); if (at) h['x-uns-at'] = at; return new Response(old.body, { status: old.status, headers: h }); };
    return new Promise(function (resolve) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; resolve(marked()); } }, ms);
      net.then(function (res) { if (!done) { done = true; clearTimeout(t); resolve(res); } }, function () { if (!done) { done = true; clearTimeout(t); resolve(marked()); } });
    });
  });
}

function fileResponse(path) {
  return Promise.all([loadHashes(), caches.open(FILES_CACHE).then(function (c) { return c.match(path); })]).then(function (a) {
    var hit = a[1];
    if (hit && a[0][path] === FILES[path]) return hit;
    var net = pull(path);
    if (!hit) return net.catch(function () { return offline(); });
    return new Promise(function (resolve) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; resolve(hit); } }, WAIT);
      net.then(function (res) { if (!done) { done = true; clearTimeout(t); resolve(res.ok ? res : hit); } }, function () { if (!done) { done = true; clearTimeout(t); resolve(hit); } });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.indexOf('/app') !== 0) return;
  if (url.pathname === '/app/api/logout' && req.method === 'POST') {
    e.respondWith(fetch(req).then(function (res) { if (res.ok) { H = null; caches.delete(DATA_CACHE); caches.delete(FILES_CACHE); } return res; }));
    return;
  }
  if (req.method !== 'GET') return;
  if (url.pathname.indexOf('/app/api/') === 0 && DATA.indexOf(url.pathname) < 0 && !API_READ.test(url.pathname)) return;
  if (url.pathname === '/app/sw.js' || url.pathname.indexOf('/app/login') === 0 || url.pathname.indexOf('/app/forgot') === 0 || url.pathname.indexOf('/app/reset') === 0 || url.pathname.indexOf('/app/r/') === 0 || url.pathname.indexOf('/app/c/') === 0 || url.pathname === '/app/c' || url.pathname.indexOf('/app/door') === 0 || url.pathname.indexOf('/app/review') === 0 || url.pathname.indexOf('/app/s/') === 0 || url.pathname.indexOf('/app/sign') === 0) return;
  var fresh = req.headers && req.headers.get && req.headers.get('x-uns-fresh') === '1';
  if (DATA.indexOf(url.pathname) >= 0 || API_READ.test(url.pathname)) { e.respondWith(fresh ? saved(req).then(function (hit) { return netRead(req, req, hit); }) : race(req, req, WAIT)); return; }
  if (req.mode === 'navigate') { e.respondWith(race(req, '/app/', WAIT, true)); return; }
  if (FILES[url.pathname] && !url.search) { e.respondWith(fileResponse(url.pathname)); return; }
});
