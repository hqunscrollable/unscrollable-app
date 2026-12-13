/* Unscrollable app shell: app files kept by content hash (a file whose hash is unchanged is never downloaded again),
   saved data and the app page for a bad connection. Hashes come from scripts/build-assets.mjs (npm run deploy runs it). */
var V = 'uns-shell-1.9.33';   // release label only
/* BUILD:START (written by scripts/build-assets.mjs, do not edit by hand) */
var BUILD = '6d667b14';
var FILES = {
  '/app/app.css': 'c43834eb',
  '/app/early.js': 'c22864ec',
  '/app/eye.js': 'b882b695',
  '/app/favicon.svg': '5b81378e',
  '/app/icon-180.png': '3f52085a',
  '/app/icon-192.png': '2fb989f4',
  '/app/js/analytics.js': '7b853d10',
  '/app/js/anview.js': '08a13c53',
  '/app/js/boot.js': '669ff731',
  '/app/js/build.js': 'bc05347f',
  '/app/js/calendar.js': '766358ea',
  '/app/js/calview.js': '582ecc17',
  '/app/js/clients.js': '5c5a2e4f',
  '/app/js/clip.js': 'd69ec284',
  '/app/js/contracts.js': '1e1def6b',
  '/app/js/core.js': '146a7572',
  '/app/js/creator.js': 'aea06910',
  '/app/js/delivery.js': 'b556cc20',
  '/app/js/editorview.js': '1a5fa1ab',
  '/app/js/feed.js': '5d7ce6d2',
  '/app/js/feel.js': 'df0e56d9',
  '/app/js/fmt.js': 'f5bec201',
  '/app/js/inspire.js': 'f16fae60',
  '/app/js/insview.js': '56b247f3',
  '/app/js/intake.js': 'c73c4fa3',
  '/app/js/live.js': 'bb7a1c27',
  '/app/js/mobile.js': '1ebb1496',
  '/app/js/outbox.js': 'bb612258',
  '/app/js/phone.js': 'fa33749f',
  '/app/js/pillars.js': 'a9bba296',
  '/app/js/releases.js': '09976b93',
  '/app/js/screens_a.js': '53b4be25',
  '/app/js/screens_b.js': '717e6cff',
  '/app/js/screens_c.js': 'a2e7fc2b',
  '/app/js/screens_d.js': 'd192293c',
  '/app/js/version.js': 'a0e60b6a'
};
var CORE = [
  '/app/js/boot.js',
  '/app/app.css',
  '/app/eye.js',
  '/app/early.js',
  '/app/js/version.js',
  '/app/js/creator.js',
  '/app/js/core.js',
  '/app/js/feel.js',
  '/app/js/screens_a.js',
  '/app/js/screens_b.js',
  '/app/js/screens_c.js',
  '/app/js/live.js',
  '/app/js/mobile.js',
  '/app/js/phone.js'
];
/* BUILD:END */
var FILES_CACHE = 'uns-files', DATA_CACHE = 'uns-data', HASH_KEY = '/__uns_hashes';
var DATA = ['/app/api/me', '/app/api/data'];
var WAIT = self.UNS_SW_WAIT || 3000;

var H = null, hq = Promise.resolve();
function loadHashes() {
  if (H) return Promise.resolve(H);
  return caches.open(FILES_CACHE).then(function (c) { return c.match(HASH_KEY); })
    .then(function (r) { return r ? r.text() : '{}'; })
    .then(function (t) { try { H = JSON.parse(t) || {}; } catch (e) { H = {}; } return H; })
    .catch(function () { H = {}; return H; });
}
function saveHash(path, h) {   // one write at a time, so two downloads never overwrite each other's record
  hq = hq.then(loadHashes).then(function (m) {
    if (h === null) delete m[path]; else m[path] = h;
    return caches.open(FILES_CACHE).then(function (c) { return c.put(HASH_KEY, new Response(JSON.stringify(m), { headers: { 'content-type': 'application/json' } })); });
  }).catch(function () {});
  return hq;
}
var VERIFY = self.UNS_VERIFY !== false;
function hex8(buf) { var a = new Uint8Array(buf), o = ''; for (var i = 0; i < 4; i++) o += (a[i] < 16 ? '0' : '') + a[i].toString(16); return o; }
function genuine(path, res) {
  var ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
  if (/text\/html/i.test(ct)) return Promise.resolve(false);   // a sign-in or error page must never be kept under a script's name
  if (!VERIFY || typeof crypto === 'undefined' || !crypto.subtle) return Promise.resolve(true);
  return res.clone().arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(function (d) { return hex8(d) === FILES[path]; }, function () { return false; });
}
function store(path, res) {
  if (!(res && res.ok && !res.redirected && res.type === 'basic')) return Promise.resolve(false);
  return genuine(path, res).then(function (good) {
    if (!good) return false;
    var copy = res.clone(), want = FILES[path];
    return caches.open(FILES_CACHE).then(function (c) { return c.put(path, copy); }).then(function () { return saveHash(path, want); }).then(function () { return true; });
  }).catch(function () { return false; });
}
function pull(path) {
  return fetch(path).then(function (res) { return store(path, res).then(function () { return res; }); });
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

function keep(saveAs, res) {
  if (res && res.ok && !res.redirected && res.type === 'basic') {
    var copy = res.clone();
    caches.open(DATA_CACHE).then(function (c) { c.put(saveAs, copy); }).catch(function () {});   // saveAs may be a path such as '/app/'
  }
  return res;
}

function race(req, saveAs, ms) {
  var net = fetch(req).then(function (res) { return keep(saveAs, res); });
  return caches.open(DATA_CACHE).then(function (c) { return c.match(saveAs); }).then(function (hit) {
    if (!hit) return net.catch(function () { return offline(); });
    var marked = function () { var r = new Response(hit.body, { status: hit.status, headers: { 'content-type': (hit.headers && hit.headers.get && hit.headers.get('content-type')) || 'application/json', 'x-uns-saved': '1' } }); return r; };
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
  if (url.pathname.indexOf('/app/api/') === 0 && DATA.indexOf(url.pathname) < 0) return;
  if (url.pathname === '/app/sw.js' || url.pathname.indexOf('/app/login') === 0 || url.pathname.indexOf('/app/forgot') === 0 || url.pathname.indexOf('/app/reset') === 0 || url.pathname.indexOf('/app/r/') === 0 || url.pathname.indexOf('/app/c/') === 0 || url.pathname === '/app/c' || url.pathname.indexOf('/app/door') === 0 || url.pathname.indexOf('/app/review') === 0 || url.pathname.indexOf('/app/s/') === 0 || url.pathname.indexOf('/app/sign') === 0) return;
  var fresh = req.headers && req.headers.get && req.headers.get('x-uns-fresh') === '1';
  if (DATA.indexOf(url.pathname) >= 0) { e.respondWith(fresh ? fetch(req).then(function (res) { return keep(req, res); }) : race(req, req, WAIT)); return; }
  if (req.mode === 'navigate') { e.respondWith(race(req, '/app/', WAIT)); return; }
  if (FILES[url.pathname] && !url.search) { e.respondWith(fileResponse(url.pathname)); return; }
  /* anything else under /app (viewers, vendor files, the manifest) goes straight to the network */
});
