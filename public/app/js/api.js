/* One data layer for every screen (slow-network plan, Stage 2).
   U.api(method, path, body, raw, headers): a time limit, reads tried again with growing waits, one copy of the error text.
   When the service worker answers a read with its saved copy (x-uns-saved) the screen draws it at once, a small button says how old it is,
   and a fresh read follows in the background; when it arrives the page hears 'uns-fresh' and the screen reloads itself.
   Saves are never repeated here: the outbox (outbox.js) owns that. Nothing from the server is put into HTML here. */
(function () {
  'use strict';
  var W = window, U = W.U, d = W.document;
  var NOCONN = 'No connection. Try again when you are back online.';
  var TIMEOUT = W.UNS_API_TIMEOUT || 25000, UPLOAD = W.UNS_API_UPLOAD_TIMEOUT || 300000, WRITE = W.UNS_API_WRITE_TIMEOUT || 90000, WAITS = W.UNS_API_WAITS || [1000, 3000], FRESH = W.UNS_API_FRESH_WAITS || [4000, 15000, 45000];
  var saved = {}, chasing = {}, pill = null;

  function tm(fn, ms) { var h = setTimeout(fn, ms); if (h && h.unref) h.unref(); return h; }
  function goodPath(p) { return typeof p === 'string' && /^\/(?!\/)/.test(p) && !/\.\.|\\|%2e/i.test(p); }
  function gateway(s) { return s === 502 || s === 503 || s === 504; }

  /* one try: the answer and its JSON, cut at the time limit (a hung mobile connection never answers) */
  function once(url, init, limit) {
    var ac = new AbortController(), t = tm(function () { ac.abort(); }, limit || TIMEOUT);
    init.signal = ac.signal;
    var stop = function () { clearTimeout(t); };
    return fetch(url, init).then(function (r) {
      return r.json().then(function (j) { return { r: r, j: j }; }, function () { return { r: r, j: {} }; });
    }).then(function (x) { stop(); return x; }, function (e) { stop(); throw e; });
  }

  function savedHeader(r) { return !!(r.headers && r.headers.get && r.headers.get('x-uns-saved') === '1'); }

  U.apiSaved = function () {
    var n = 0, at = 0;
    for (var k in saved) { n++; if (saved[k] && (!at || saved[k] < at)) at = saved[k]; }
    return n ? { n: n, at: at } : null;
  };
  U.apiSavedText = function (now, at) {
    var s = U.apiSaved(); if (at === undefined) at = s ? s.at : 0;
    if (!at) return 'Showing the copy saved on this phone. Tap to refresh.';
    var m = Math.round(((now || Date.now()) - at) / 60000), age;
    if (m < 1) age = 'just now'; else if (m < 60) age = m + ' min ago'; else if (m < 1440) { var h = Math.round(m / 60); age = h + (h === 1 ? ' hour ago' : ' hours ago'); } else { var dd = Math.round(m / 1440); age = dd + (dd === 1 ? ' day ago' : ' days ago'); }
    return 'Showing the copy saved ' + age + '. Tap to refresh.';
  };
  U.apiForget = function () { saved = {}; chasing = {}; draw(); };

  function draw() {
    var s = U.apiSaved();
    if (!s) { if (pill && pill.parentNode) pill.parentNode.removeChild(pill); pill = null; return; }
    if (!d || !d.body || !d.createElement) return;
    if (!pill) {
      pill = d.createElement('button'); pill.id = 'uns-saved-pill'; pill.type = 'button'; pill.setAttribute('role', 'status');
      pill.style.cssText = 'position:fixed;left:12px;bottom:120px;z-index:9998;border:0;border-radius:999px;padding:8px 14px;font:600 13px/1 system-ui,sans-serif;background:#55606A;color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.25);max-width:calc(100vw - 24px)';
      pill.addEventListener('click', again);
      d.body.appendChild(pill);
    }
    pill.textContent = U.apiSavedText(Date.now());
  }

  /* a fresh read in the background, after a saved copy was shown. A few tries with growing waits, then the saved mark stays. */
  function chase(path, now) {
    if (chasing[path] && !now) return;
    var mine = chasing[path] = {}, i = 0;   // a newer chase for the same path (the line came back) replaces an older one
    (function next() {
      if (chasing[path] !== mine) return;
      var wait = now ? 0 : FRESH[i];
      if (wait === undefined) { delete chasing[path]; return; }
      i++; now = false;
      tm(function () {
        if (chasing[path] !== mine) return;
        if (!(path in saved)) { delete chasing[path]; return; }
        once('/app/api' + path, { method: 'GET', credentials: 'same-origin', headers: { 'x-uns': '1', 'x-uns-fresh': '1' } }).then(function (x) {
          if (chasing[path] !== mine) return;
          if (x.r.status === 401) { delete chasing[path]; W.location.replace('/app/login.html'); return; }
          if (x.r.ok && !savedHeader(x.r)) { delete saved[path]; delete chasing[path]; draw(); try { d.dispatchEvent(new W.CustomEvent('uns-fresh', { detail: { path: path, data: x.j } })); } catch (e) {} } else next();
        }, next);
      }, wait);
    })();
  }
  /* the line came back: fetch fresh copies of everything still showing a saved one */
  function again() { for (var k in saved) chase(k, true); }
  if (W.addEventListener) { W.addEventListener('online', again); }

  U.api = function (method, path, body, raw, headers) {
    if (!goodPath(path)) return Promise.reject(new Error('Bad path'));
    method = String(method || 'GET').toUpperCase();
    var h = { 'x-uns': '1' }; if (!raw && method !== 'GET') h['content-type'] = 'application/json';
    for (var k in (headers || {})) h[k] = headers[k];
    var init = { method: method, credentials: 'same-origin', headers: h };
    if (method !== 'GET') { var b = raw || (body === undefined ? undefined : JSON.stringify(body)); if (b !== undefined) init.body = b; }
    var tries = method === 'GET' ? WAITS.slice() : [];
    function go() {
      var i2 = {}; for (var q in init) i2[q] = init[q];
      return once('/app/api' + path, i2, raw ? UPLOAD : method === 'GET' ? 0 : WRITE).then(function (x) {
        if (gateway(x.r.status) && tries.length) return later();
        return x;
      }, function () { if (tries.length) return later(); throw new Error(NOCONN); });
    }
    function later() { return new Promise(function (res) { tm(res, tries.shift()); }).then(go); }
    return go().then(function (x) {
      var r = x.r, j = x.j;
      if (r.status === 401) { W.location.replace('/app/login.html'); throw new Error('auth'); }
      if (!r.ok) throw new Error((j && j.error) || 'Failed');
      if (method === 'GET') {
        if (savedHeader(r)) { saved[path] = Number(r.headers.get('x-uns-at')) || 0; draw(); chase(path); }
        else if (path in saved) { delete saved[path]; draw(); }
      }
      return j;
    });
  };
})();
