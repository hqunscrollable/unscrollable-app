// 1.9.32: the app must open on slow mobile data. The service worker serves the app files from the phone
// at once, gives the data a few seconds and then the saved copy, and boot.js downloads all scripts together.
import { test as t0 } from 'node:test';
const test = (name, fn) => t0(name, { timeout: 2000 }, fn);
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ORIGIN = 'https://unscrollable.studio';

/* ---------- a tiny service worker world ---------- */
class Res {
  constructor(body, init = {}) { this.body = body; this.status = init.status || 200; this.ok = this.status >= 200 && this.status < 300; this.redirected = false; this.type = 'basic'; this.headers = new Map(Object.entries(init.headers || {})); this.headers.get = Map.prototype.get.bind(this.headers); }
  clone() { const r = new Res(this.body, { status: this.status }); r.headers = new Map(this.headers); r.headers.get = Map.prototype.get.bind(r.headers); return r; }
  text() { return Promise.resolve(this.body); }
}
class Req { constructor(u, o = {}) { this.url = typeof u === 'string' ? new URL(u, ORIGIN).href : u.url; this.method = o.method || 'GET'; this.mode = o.mode || 'cors'; this.headers = new Map(Object.entries(o.headers || {})); this.headers.get = Map.prototype.get.bind(this.headers); } }
function world(net) {
  const store = new Map();   // path -> Res
  const key = (r) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).pathname;
  const cache = { put: (r, res) => { store.set(key(r), res); return Promise.resolve(); }, add: () => Promise.resolve(), match: (r) => Promise.resolve(store.get(key(r))) };
  const handlers = {};
  const self = { addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting() {}, clients: { claim() {} }, UNS_SW_WAIT: 40, UNS_SW_RETRY: [5, 10, 15] };
  const ctx = { self, caches: { open: () => Promise.resolve(cache), match: (r) => cache.match(r), keys: () => Promise.resolve([]), delete: () => Promise.resolve(true) },
    fetch: (r) => net(key(r), r), Response: Res, Request: Req, URL, location: { origin: ORIGIN }, setTimeout, clearTimeout, Promise };
  runInNewContext(rd('public/app/sw.js'), ctx);
  const go = (path, o) => new Promise((resolve, reject) => {
    let used = false;
    handlers.fetch({ request: new Req(path, o), respondWith: (p) => { used = true; Promise.resolve(p).then(resolve, reject); } });
    if (!used) resolve('passthrough');
  });
  return { store, go };
}
const never = () => new Promise(() => {});
const FILES_HASH = (p) => rd('public/app/sw.js').match(new RegExp("'" + p + "': '([0-9a-f]+)'"))[1];

test('an app file saved under its current hash is used at once with no network, even when the network hangs', async () => {
  const w = world(never);
  w.store.set('/app/js/core.js', new Res('saved core'));
  w.store.set('/__uns_hashes', new Res(JSON.stringify({ '/app/js/core.js': FILES_HASH('/app/js/core.js') })));
  const t0 = Date.now(); const r = await w.go('/app/js/core.js');
  assert.equal(await r.text(), 'saved core'); assert.ok(Date.now() - t0 < 30, 'no waiting for the network');
});
test('an app file not yet on the phone comes from the network and is kept', async () => {
  const w = world(() => Promise.resolve(new Res('fresh')));
  const r = await w.go('/app/js/feed.js');
  assert.equal(await r.text(), 'fresh'); await sleep(5); assert.equal(await w.store.get('/app/js/feed.js').text(), 'fresh');
});
test('data on a slow line: after a short wait the saved copy, marked as saved', async () => {
  const w = world(never);
  w.store.set('/app/api/data', new Res('{"saved":1}'));
  const r = await w.go('/app/api/data');
  assert.equal(await r.text(), '{"saved":1}'); assert.equal(r.headers.get('x-uns-saved'), '1');
});
test('data on a good line is fresh and saved for next time', async () => {
  const w = world(() => Promise.resolve(new Res('{"fresh":1}')));
  w.store.set('/app/api/data', new Res('{"old":1}'));
  const r = await w.go('/app/api/data');
  assert.equal(await r.text(), '{"fresh":1}'); assert.notEqual(r.headers.get('x-uns-saved'), '1');
  await sleep(5); assert.equal(await w.store.get('/app/api/data').text(), '{"fresh":1}');
});
test('data with nothing saved waits for the network instead of failing', async () => {
  const w = world(() => sleep(80).then(() => new Res('{"late":1}')));
  const r = await w.go('/app/api/data');
  assert.equal(await r.text(), '{"late":1}');
});
test('a fresh-data request (the background refresh) always waits for the network', async () => {
  const w = world(() => sleep(80).then(() => new Res('{"late":1}')));
  w.store.set('/app/api/data', new Res('{"old":1}'));
  const r = await w.go('/app/api/data', { headers: { 'x-uns-fresh': '1' } });
  assert.equal(await r.text(), '{"late":1}');
});
test('opening the app on a slow line shows the saved app page after a short wait', async () => {
  const w = world(never);
  w.store.set('/app/', new Res('<html>app</html>'));
  const r = await w.go('/app/posts', { mode: 'navigate' });
  assert.equal(await r.text(), '<html>app</html>');
});
test('offline with nothing saved still answers, never hangs', async () => {
  const w = world(() => Promise.reject(new TypeError('offline')));
  const r = await w.go('/app/api/me');
  assert.equal(r.status, 503);
});
test('a signed-out answer is never kept as saved data', async () => {
  const w = world(() => Promise.resolve(new Res('no', { status: 401 })));
  const r = await w.go('/app/api/me'); assert.equal(r.status, 401);
  await sleep(5); assert.equal(w.store.get('/app/api/me'), undefined);
});
test('other API calls, sign-in pages and client pages are not touched', async () => {
  const w = world(never);
  for (const p of ['/app/api/posts', '/app/login.html', '/app/c/', '/app/door.html', '/app/review.html']) assert.equal(await w.go(p), 'passthrough', p);
  assert.equal(await w.go('/app/api/data', { method: 'POST' }), 'passthrough');
});

/* ---------- boot.js ---------- */
function bootWorld({ me = { role: 'founder', name: 'Tabish' }, data = { ok: 1 }, saved = false, hang = false } = {}) {
  const added = []; const main = { innerHTML: '' }; const calls = [];
  const resp = (body, h = {}) => ({ status: 200, ok: true, headers: { get: (k) => h[k] || null }, json: () => Promise.resolve(body) });
  const win = { addEventListener() {}, UNS_BOOT_WAIT: 60, U: { acts: {}, isLive: (k) => k === 'home', render: () => calls.push('render'), start: () => calls.push('start'), reloadLive: () => { calls.push('reload'); return Promise.resolve(); } } };
  const doc = {
    createElement: (t) => ({ tagName: t, set src(v) { this._src = v; }, get src() { return this._src; } }),
    body: { appendChild: (s) => { added.push(s); } },
    getElementById: (id) => (id === 'main' ? main : id === 'retry' ? {} : null),
    documentElement: { classList: { add() {} } }
  };
  const fetchFn = (p, o) => {
    calls.push('fetch ' + p + (o && o.headers && o.headers['x-uns-fresh'] ? ' fresh' : ''));
    if (hang) return new Promise(() => {});
    if (p === '/app/api/me') return Promise.resolve(resp(me));
    return Promise.resolve(resp(data, saved ? { 'x-uns-saved': '1' } : {}));
  };
  const ctx = { window: win, document: doc, fetch: fetchFn, navigator: { onLine: true }, location: { replace: (u) => calls.push('go ' + u), reload() {} }, setTimeout, clearTimeout, Promise, Error, TypeError };
  Object.assign(win, { document: doc });
  runInNewContext(rd('public/app/js/boot.js'), ctx);
  return { added, main, calls, win };
}
test('boot asks for the first batch of app scripts at once, keeping their order', async () => {
  const b = bootWorld(); await sleep(10);
  assert.equal(b.added.length, 11, 'only the first batch before the app opens (got ' + b.added.length + ')');
  assert.ok(b.added.every((s) => s.async === false), 'async off, so they still run in order');
  assert.match(b.added[0].src, /version\.js$/);
  assert.match(b.added[b.added.length - 1].src, /phone\.js$/);
});
test('boot starts the app once every script of the first batch has loaded', async () => {
  const b = bootWorld(); await sleep(10);
  b.added.slice(0, -1).forEach((s) => s.onload && s.onload());
  assert.ok(!b.calls.includes('start'), 'not before every script ran');
  b.added[b.added.length - 1].onload(); await sleep(5);
  assert.ok(b.calls.includes('start'));
});
test('after the app opens the later screens load in their old order, and the loading card goes away when they arrive', async () => {
  const b = bootWorld(); await sleep(10);
  b.added.forEach((s) => s.onload()); await sleep(10);
  const later = b.added.slice(11);
  assert.equal(later.length, 21); assert.match(later[0].src, /api\.js$/); assert.match(later[1].src, /outbox\.js$/); assert.match(later[2].src, /screens_d\.js$/); assert.match(later[3].src, /releases\.js$/); assert.match(later[later.length - 1].src, /billing\.js$/);
  assert.ok(later.every((s) => s.async === false));
  assert.equal(b.win.UNS_LAZY.pending, true);
  later.forEach((s) => s.onload()); await sleep(5);
  assert.equal(b.win.UNS_LAZY.pending, false);
  assert.ok(b.calls.includes('render'), 'the screen is drawn again');
});
test('while the later screens are on their way the menu does not call them Demo', async () => {
  const b = bootWorld(); await sleep(10);
  b.added.forEach((s) => s.onload()); await sleep(10);
  assert.equal(b.win.U.isLive('clients'), true); assert.equal(b.win.U.isLive('posts'), true);
  assert.equal(b.win.U.isLive('billing'), true, 'Billing is a real screen since 1.9.36'); assert.equal(b.win.U.isLive('contractors'), false, 'screens that are still demo stay demo');
  b.added.slice(11).forEach((s) => s.onload()); await sleep(5);
  assert.equal(b.win.U.isLive('contractors'), false);
});
test('if a later script cannot load, the screen says so and offers Try again', async () => {
  const b = bootWorld(); await sleep(10);
  b.added.forEach((s) => s.onload()); await sleep(10);
  b.added.slice(11).forEach((s, i) => (i === 3 ? s.onerror() : s.onload())); await sleep(5);
  assert.equal(b.win.UNS_LAZY.failed, true); assert.equal(b.win.UNS_LAZY.pending, true);
  assert.equal(typeof b.win.U.acts.lazyretry, 'function');
});
test('boot with saved data says so and fetches fresh data in the background', async () => {
  const b = bootWorld({ saved: true }); await sleep(10);
  b.added.forEach((s) => s.onload && s.onload()); await sleep(10);
  assert.match(b.main.innerHTML + (b.win.UNS_SLOW || ''), /saved data/i);
  assert.ok(b.calls.includes('reload'), 'refreshes the data once the app is up');
});
test('a very slow start shows a message with Try again instead of a stuck screen', async () => {
  const b = bootWorld({ hang: true }); await sleep(120);
  assert.match(b.main.innerHTML, /slow connection/i);
  assert.match(b.main.innerHTML, /Try again/);
});
test('a client account still goes to the client space', async () => {
  const b = bootWorld({ me: { role: 'client' } }); await sleep(10);
  assert.ok(b.calls.includes('go /app/c/'));
  assert.equal(b.added.length, 0);
});

test('Update now lets the service worker fetch the changed files and take over, and erases nothing before it reloads', () => {
  const live = rd('public/app/js/live.js'), i = live.indexOf('U.acts.applyupdate'), body = live.slice(i, live.indexOf('U.acts.laterupdate'));
  assert.ok(i > 0 && body.includes('reg.update()') && body.includes('location.reload()'));
  assert.ok(!/caches\.(delete|keys)/.test(body), 'wiping the saved files first left a phone with a bare page when one request dropped (14 Dec 2026)');
});
