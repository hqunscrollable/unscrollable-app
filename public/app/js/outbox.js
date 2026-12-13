/* Slow network stage 3: edits that survive a bad connection.
   Every save gets a random key, so the server does it once however often it is sent.
   A small edit that cannot reach the server is kept on the phone and sent, in order, when the signal is back.
   Only repeatable updates may wait. Creates, sends, publishes, approvals, uploads and sign-in never do. */
(function () {
  'use strict';
  var W = window, API = '/app/api', KEY = 'uns-outbox', FKEY = 'uns-outbox-failed', MAX = 50, FMAX = 10, BODY_MAX = 50000;
  var orig = W.fetch, flushing = null, timer = null, timerAt = 0, fails = 0, lastQueued = 0, pill = null;

  var PATCH_OK = /^\/(clients|tasks|leads|pillars|calendar|inspiration|templates|watch|radar|inbox)\/\w+$|^\/intake\/forms\/\w+$|^\/posts\/\w+$/;
  var PUT_OK = /^\/posts\/\w+\/(stats|takeaway|comment-plan)$|^\/me\/headline$/;
  var POST_OK = /^\/clients\/\w+\/touch$|^\/posts\/\w+\/comment-plan\/\w+\/done$/;
  var NO_KEY = /^\/(login|logout|reset|forgot|password|2fa|linkedin|google|save|door|admin)(\/|$)/;

  function uid() { return (W.UNS_ME && W.UNS_ME.id) || ''; }
  function read(k) { try { var a = JSON.parse(W.localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function write(k, a) { try { if (a.length) W.localStorage.setItem(k, JSON.stringify(a)); else W.localStorage.removeItem(k); return true; } catch (e) { return false; } }
  function newKey() {
    var s = '';
    try { var b = new Uint8Array(16); W.crypto.getRandomValues(b); for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); } catch (e) { s = ''; }
    if (!s) for (var j = 0; j < 32; j++) s += Math.floor(Math.random() * 16).toString(16);
    return 'k' + s;
  }
  function toast(m) { try { if (W.U && W.U.toast) W.U.toast(m); } catch (e) { /* no screen yet */ } }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* path is what comes after /app/api. body is the JSON text. */
  function queueable(method, path, body) {
    if (typeof body !== 'string' || body.length > BODY_MAX || path.indexOf('..') >= 0) return false;
    var b; try { b = JSON.parse(body); } catch (e) { return false; }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return false;
    if (method === 'PATCH') { if (!PATCH_OK.test(path)) return false; if (/^\/posts\/\w+$/.test(path) && 'status' in b) return false; return true; }
    if (method === 'PUT') return PUT_OK.test(path);
    if (method === 'POST') return POST_OK.test(path);
    return false;
  }
  function keyable(method, path, init) {
    if (method === 'GET' || method === 'HEAD' || NO_KEY.test(path)) return false;
    var h = init.headers; if (!h || typeof h !== 'object' || typeof h.get === 'function') return false;
    return typeof init.body === 'string' && init.body.length <= 100000 && /json/i.test(h['content-type'] || '');
  }
  function withKey(init, key) {
    var h = {}, o = {}, k;
    for (k in init.headers) h[k] = init.headers[k];
    h['x-uns-key'] = key;
    for (k in init) o[k] = init[k];
    o.headers = h; return o;
  }
  function tm(fn, ms) { var t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; }   /* unref: only so the tests can end; browsers ignore it */
  function limit(p, ms) {
    return new Promise(function (resolve, reject) {
      var t = tm(function () { reject(new TypeError('Timed out')); }, ms);
      p.then(function (r) { clearTimeout(t); resolve(r); }, function (e) { clearTimeout(t); reject(e); });
    });
  }
  function ms() { return W.UNS_OUTBOX_TIMEOUT || 25000; }
  function down(status) { return status === 502 || status === 503 || status === 504 || status === 408; }

  function enqueue(method, path, body, key) {
    var q = read(KEY), u = uid(), i;
    if (method !== 'POST') {
      for (i = 0; i < q.length; i++) {
        if (q[i].m === method && q[i].p === API + path && q[i].u === u) {
          try {
            var a = JSON.parse(q[i].b), b = JSON.parse(body), k;
            for (k in b) a[k] = b[k];
            q[i].b = JSON.stringify(a); q[i].k = newKey();
            return write(KEY, q);
          } catch (e) { break; }
        }
      }
    }
    if (q.length >= MAX) return false;
    q.push({ k: key, m: method, p: API + path, b: body, t: Date.now(), u: u });
    return write(KEY, q);
  }
  function queuedAnswer() { return new W.Response(JSON.stringify({ ok: true, queued: true }), { status: 202, headers: { 'content-type': 'application/json' } }); }

  function paint() {
    var n = read(KEY).length, f = read(FKEY).length, d = W.document;
    if (!d || !d.body || !d.createElement) return;
    if (!n && !f) { if (pill && pill.parentNode) pill.parentNode.removeChild(pill); pill = null; return; }
    if (!pill) {
      pill = d.createElement('button'); pill.id = 'uns-outbox-pill'; pill.type = 'button'; pill.setAttribute('role', 'status');
      pill.style.cssText = 'position:fixed;left:12px;bottom:76px;z-index:9999;border:0;border-radius:999px;padding:8px 14px;font:600 13px/1 system-ui,sans-serif;background:#0F1115;color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.25)';
      pill.addEventListener('click', function () { if (read(FKEY).length) copyFailed(); else flush(); });
      d.body.appendChild(pill);
    }
    pill.textContent = f ? f + (f === 1 ? ' edit not sent. Tap to copy it.' : ' edits not sent. Tap to copy them.') : n + ' waiting to send';
  }
  function copyFailed() {
    var f = read(FKEY), text = f.map(function (e) { var b = e.b; try { var o = JSON.parse(e.b); b = Object.keys(o).map(function (k) { return k + ': ' + o[k]; }).join('\n'); } catch (x) { /* keep the raw text */ } return b; }).join('\n\n');
    try { W.navigator.clipboard.writeText(text).then(function () { write(FKEY, []); paint(); toast('<b>Copied.</b> Paste it where it belongs.'); }, function () { toast('Could not copy. Try again.'); }); }
    catch (e) { toast('Could not copy. Try again.'); }
  }
  function later(delay) {
    var at = Date.now() + delay;
    if (timer) { if (timerAt <= at) return; clearTimeout(timer); }
    timerAt = at; timer = tm(function () { timer = null; flush(); }, delay);
  }

  function removeKey(key) { var q = read(KEY).filter(function (e) { return e.k !== key; }); write(KEY, q); }
  function firstMine() { var q = read(KEY), u = uid(); for (var i = 0; i < q.length; i++) if (q[i].u === u) return q[i]; return null; }

  function flush() {
    if (flushing) return flushing;
    if (!firstMine()) { paint(); return Promise.resolve(0); }
    var sent = 0, failedNow = [];
    function step() {
      var e = firstMine();
      if (!e) return Promise.resolve('done');
      if (typeof e.p !== 'string' || e.p.indexOf(API + '/') !== 0 || !queueable(String(e.m), e.p.slice(API.length), e.b)) {   /* a changed list can never send a publish, approval or anything else that may not wait */
        removeKey(e.k); return step();
      }
      return limit(orig.call(W, e.p, { method: e.m, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1', 'x-uns-key': e.k }, body: e.b }), ms()).then(function (r) {
        if (r.status === 401 || r.status === 425 || r.status === 429 || r.status >= 500 || down(r.status)) return 'retry';
        if (r.ok) { removeKey(e.k); sent++; return step(); }
        return r.json().catch(function () { return {}; }).then(function (j) {
          removeKey(e.k);
          var f = read(FKEY); f.push({ m: e.m, p: e.p, b: e.b, msg: String((j && j.error) || 'Refused'), t: Date.now(), u: e.u }); write(FKEY, f.slice(-FMAX));
          failedNow.push(String((j && j.error) || 'Refused'));
          return step();
        });
      }, function () { return 'retry'; });
    }
    flushing = step().then(function (how) {
      flushing = null;
      if (how === 'retry') { fails++; later(Math.min(60000, 5000 * Math.pow(2, Math.min(fails, 4)))); } else { fails = 0; }
      if (sent) {
        try { if (W.document.dispatchEvent && W.CustomEvent) W.document.dispatchEvent(new W.CustomEvent('uns-outbox-sent')); } catch (e) { /* no listeners */ }
        try { if (W.U && W.U.reloadLive) W.U.reloadLive(); } catch (e) { /* the next open reloads */ }
        toast('<b>Sent.</b> ' + sent + (sent === 1 ? ' edit that was waiting is' : ' edits that were waiting are') + ' saved.');
      }
      if (failedNow.length) toast('<b>' + failedNow.length + (failedNow.length === 1 ? ' edit' : ' edits') + ' could not be saved.</b> ' + esc(failedNow[0]) + '. It is kept on this phone. Tap the black button to copy it.');
      paint();
      return sent;
    });
    return flushing;
  }

  function clearAll() { write(KEY, []); write(FKEY, []); paint(); }

  W.fetch = function (input, init) {
    init = init || {};
    var method = String(init.method || 'GET').toUpperCase();
    if (typeof input !== 'string' || input.indexOf(API + '/') !== 0 || method === 'GET' || method === 'HEAD') return orig.call(W, input, init);
    var path = input.slice(API.length);
    if (path === '/logout' && method === 'POST') {
      return Promise.race([flush(), new Promise(function (r) { tm(r, 4000); })]).then(function () { return orig.call(W, input, init); })
        .then(function (r) { clearAll(); return r; });
    }
    if (!keyable(method, path, init)) return orig.call(W, input, init);
    var key = newKey(), req = withKey(init, key), canWait = queueable(method, path, init.body);
    if (!canWait) return orig.call(W, input, req);
    return limit(orig.call(W, input, req), ms()).then(function (r) {
      if (down(r.status)) throw new TypeError('Gateway ' + r.status);
      if (read(KEY).length) later(10);
      return r;
    }).catch(function (e) {
      if (!enqueue(method, path, init.body, key)) throw e;
      lastQueued = Date.now(); paint();
      toast('<b>Saved on this phone.</b> It sends when the signal is back.');
      later(5000);
      return queuedAnswer();
    });
  };

  W.UNS_OUTBOX = {
    queueable: queueable, keyable: keyable, flush: flush, clear: clearAll,
    pending: function () { return read(KEY).length; }, failedCount: function () { return read(FKEY).length; },
    justQueued: function () { return Date.now() - lastQueued < 4000; }
  };
  if (W.addEventListener) W.addEventListener('online', function () { flush(); });
  if (W.document && W.document.addEventListener) {
    W.document.addEventListener('visibilitychange', function () { if (W.document.visibilityState === 'visible') flush(); });
    W.document.addEventListener('DOMContentLoaded', paint);
  }
  if (read(KEY).length) later(1500);
})();
