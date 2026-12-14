// Slow network stage 2: the service worker saves the app's read calls (not only /me and /data), per exact address,
// answers with the saved copy when the line is slow or gone (marked, with its age), and never saves anything private it should not.
import { test as t0 } from 'node:test';
const test = (name, fn) => t0(name, { timeout: 3000 }, fn);
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const SRC = readFileSync(new URL('../../public/app/sw.js', import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ORIGIN = 'https://unscrollable.studio';

class Res {
  constructor(body, init = {}) { this.body = body; this.status = init.status || 200; this.ok = this.status >= 200 && this.status < 300; this.redirected = !!init.redirected; this.type = 'basic'; this.headers = new Map(Object.entries(init.headers || {})); const g = Map.prototype.get.bind(this.headers); this.headers.get = (k) => g(String(k).toLowerCase()) ?? g(k) ?? null; }
  clone() { const r = new Res(this.body, { status: this.status, redirected: this.redirected }); r.headers = new Map(this.headers); const g = Map.prototype.get.bind(r.headers); r.headers.get = (k) => g(String(k).toLowerCase()) ?? g(k) ?? null; return r; }
  text() { return Promise.resolve(this.body); }
}
class Req { constructor(u, o = {}) { this.url = typeof u === 'string' ? new URL(u, ORIGIN).href : u.url; this.method = o.method || 'GET'; this.mode = o.mode || 'cors'; this.headers = new Map(Object.entries(o.headers || {})); const g = Map.prototype.get.bind(this.headers); this.headers.get = (k) => g(k) ?? null; } }
const keyOf = (r) => { const u = new URL(typeof r === 'string' ? r : r.url, ORIGIN); return u.pathname + u.search; };

function world(net, { saved = {} } = {}) {
  const stores = new Map();
  const store = (n) => { if (!stores.has(n)) stores.set(n, new Map()); return stores.get(n); };
  const mk = (n) => ({ put: (r, res) => { store(n).set(keyOf(r), res); return Promise.resolve(); }, match: (r) => Promise.resolve(store(n).get(keyOf(r))), delete: (r) => Promise.resolve(store(n).delete(keyOf(r))), keys: () => Promise.resolve([...store(n).keys()].map((k) => new Req(k))) });
  const handlers = {}, fetches = [];
  const self = { addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting() {}, clients: { claim() {} }, UNS_SW_WAIT: 40, UNS_VERIFY: false };
  const ctx = { self, crypto: globalThis.crypto, Uint8Array, ArrayBuffer, Response: Res, Request: Req, URL, location: { origin: ORIGIN }, setTimeout, clearTimeout, Promise, JSON, Date,
    caches: { open: (n) => Promise.resolve(mk(n)), keys: () => Promise.resolve([...stores.keys()]), delete: (n) => Promise.resolve(stores.delete(n)) },
    fetch: (r) => { fetches.push(keyOf(r)); return net(keyOf(r), r); } };
  for (const [k, v] of Object.entries(saved)) store('uns-data').set(k, new Res(v));
  runInNewContext(SRC, ctx);
  const go = (path, o) => new Promise((resolve, reject) => { let used = false; handlers.fetch({ request: new Req(path, o), respondWith: (p) => { used = true; Promise.resolve(p).then(resolve, reject); } }); if (!used) resolve('passthrough'); });
  return { store, stores, go, fetches, ctx };
}
const never = () => new Promise(() => {});
const ok = (b, h) => () => Promise.resolve(new Res(b, { headers: h }));

const SAVED = ['/app/api/clients', '/app/api/calendar?from=2026-12-01&to=2026-12-31', '/app/api/delivery', '/app/api/inspiration', '/app/api/intake', '/app/api/pillars', '/app/api/pillars?who=Tabish',
  '/app/api/analytics?owner=Tabish'];

test('every daily read call is saved on a good line and kept per exact address (query included)', async () => {
  for (const p of SAVED) {
    const w = world(ok('{"n":"' + p + '"}'));
    const r = await w.go(p);
    assert.equal(await r.text(), '{"n":"' + p + '"}', p); assert.notEqual(r.headers.get('x-uns-saved'), '1', p);
    await sleep(5);
    assert.ok(w.store('uns-data').has(p), 'saved ' + p);
  }
  const w = world(ok('{"a":1}')); await w.go('/app/api/calendar?from=a&to=b'); await sleep(5);
  assert.ok(w.store('uns-data').has('/app/api/calendar?from=a&to=b')); assert.ok(!w.store('uns-data').has('/app/api/calendar?from=c&to=d'));
});

test('a slow line gets the saved copy after the short wait, marked saved, with its age', async () => {
  let up = true; const w = world(() => (up ? Promise.resolve(new Res('{"saved":1}')) : never()));
  await w.go('/app/api/clients'); await sleep(10); up = false;
  const r = await w.go('/app/api/clients');
  assert.equal(await r.text(), '{"saved":1}'); assert.equal(r.headers.get('x-uns-saved'), '1');
  assert.ok(/^\d{12,}$/.test(r.headers.get('x-uns-at') || ''), 'x-uns-at is a time in ms: ' + r.headers.get('x-uns-at'));
});

test('the saved copy carries the time it was saved, not the time it was shown', async () => {
  let up = true; const w = world(() => (up ? Promise.resolve(new Res('{"v":1}')) : never()));
  await w.go('/app/api/clients'); await sleep(15);
  const saved = Date.now(); up = false; await sleep(60);
  const r = await w.go('/app/api/clients');
  const at = Number(r.headers.get('x-uns-at'));
  assert.ok(at <= saved + 20 && at >= saved - 200, at + ' vs ' + saved);
});

test('no connection with a saved copy: the copy, marked. No connection and nothing saved: a clear 503, not a hang', async () => {
  const w = world(() => Promise.reject(new TypeError('offline')), { saved: { '/app/api/delivery': '{"d":1}' } });
  const r = await w.go('/app/api/delivery'); assert.equal(await r.text(), '{"d":1}'); assert.equal(r.headers.get('x-uns-saved'), '1');
  const r2 = await w.go('/app/api/intake'); assert.equal(r2.status, 503);
});

test('a saved copy for one address is never given for another', async () => {
  const w = world(never, { saved: { '/app/api/calendar?from=a&to=b': '{"a":1}' } });
  // no saved copy for this address and a hung network: waits for the network, so it must not have answered with the other month
  const got = await Promise.race([w.go('/app/api/calendar?from=x&to=y', {}).then((r) => r.text()), sleep(150).then(() => 'still waiting')]);
  assert.equal(got, 'still waiting');
});

test('a fresh read (x-uns-fresh) skips the saved copy, waits for the network and updates what is saved', async () => {
  const w = world(() => sleep(80).then(() => new Res('{"late":1}')), { saved: { '/app/api/clients': '{"old":1}' } });
  const r = await w.go('/app/api/clients', { headers: { 'x-uns-fresh': '1' } });
  assert.equal(await r.text(), '{"late":1}'); assert.notEqual(r.headers.get('x-uns-saved'), '1');
  await sleep(10); assert.equal(await w.store('uns-data').get('/app/api/clients').text(), '{"late":1}');
});

test('private or sensitive reads are not saved and go straight to the network', async () => {
  const w = world(never);
  const no = ['/app/api/admin/users', '/app/api/admin/build', '/app/api/linkedin/me', '/app/api/linkedin/clients', '/app/api/save-keys', '/app/api/dev', '/app/api/sign-docs', '/app/api/clients/c_1/items/i_9/share',
    '/app/api/posts/p_1', '/app/api/clients/c_1/items', '/app/api/clients/c_1/items/i_9', '/app/api/clients/c_1/reports', '/app/api/posts/p_1/publish', '/app/api/posts/p_1/compare?from=1&to=2', '/app/api/door/items/x', '/app/api/clients/c_1/items/i_9/files/f_1', '/app/api/2fa', '/app/api/password', '/app/api/me/email'];
  for (const p of no) assert.equal(await w.go(p), 'passthrough', p);
});

test('only plain reads are ever saved: writes and other verbs pass straight through', async () => {
  const w = world(never);
  for (const m of ['POST', 'PATCH', 'PUT', 'DELETE']) assert.equal(await w.go('/app/api/clients', { method: m }), 'passthrough', m);
  assert.equal(w.stores.size === 0 || !w.store('uns-data').size, true);
});

test('an error, a sign-in redirect or a signed-out answer is never saved over good data', async () => {
  for (const [st, red] of [[500, false], [404, false], [200, true]]) {
    const w = world(() => Promise.resolve(new Res('bad', { status: st, redirected: red })), { saved: { '/app/api/clients': '{"good":1}' } });
    await w.go('/app/api/clients', { headers: { 'x-uns-fresh': '1' } }); await sleep(5);
    assert.equal(await w.store('uns-data').get('/app/api/clients').text(), '{"good":1}', st + ' ' + red);
  }
});

test('a signed-out answer (401) erases every saved read, so another person on the same phone sees nothing of the last one', async () => {
  const w = world(() => Promise.resolve(new Res('{"error":"Sign in"}', { status: 401 })), { saved: { '/app/api/clients': '{"private":1}', '/app/api/me': '{"name":"A"}' } });
  const r = await w.go('/app/api/clients', { headers: { 'x-uns-fresh': '1' } });
  assert.equal(r.status, 401); await sleep(10);
  assert.equal(w.stores.has('uns-data') ? w.store('uns-data').size : 0, 0);
});

test('signing out erases the saved reads and their times', async () => {
  const w = world(ok('{}'), { saved: { '/app/api/clients': '{"private":1}' } });
  await w.go('/app/api/delivery'); await sleep(10);
  assert.ok(w.store('uns-data').size >= 1);
  await w.go('/app/api/logout', { method: 'POST' }); await sleep(10);
  assert.ok(!w.stores.has('uns-data'), 'data cache deleted');
});

test('a hung network on a first visit waits for the network (nothing saved, nothing invented)', async () => {
  const w = world(() => sleep(80).then(() => new Res('{"late":1}')));
  const r = await w.go('/app/api/pillars'); assert.equal(await r.text(), '{"late":1}');
});

test('sw.js asks the page for nothing and holds no list of private paths in the open: the allowlist is one short pattern', () => {
  assert.match(SRC, /API_READ\s*=\s*\//);
  assert.doesNotMatch(SRC, /—/);
});
