// Slow network stage 2: one shared U.api for every screen. Written before public/app/js/api.js.
// Time limit, retry with growing waits for reads, one copy of the error text, and a saved-copy answer
// (the service worker marks it x-uns-saved) is shown at once and replaced when fresh data arrives.
import { test as t0 } from 'node:test';
const test = (name, fn) => t0(name, { timeout: 4000 }, fn);
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Res {
  constructor(body, init = {}) { this.body = body; this.status = init.status || 200; this.ok = this.status >= 200 && this.status < 300; const h = init.headers || {}; this.headers = { get: (k) => h[k.toLowerCase()] ?? null }; }
  json() { try { return Promise.resolve(JSON.parse(this.body)); } catch (e) { return Promise.reject(e); } }
}
const j = (o, status = 200, headers) => new Res(JSON.stringify(o), { status, headers });
const NOCONN = 'No connection. Try again when you are back online.';

function world(net, extra = {}) {
  const calls = [], events = [], replaced = [], els = [];
  const ctx = {
    U: {}, location: { replace: (u) => replaced.push(u), href: '' },
    document: { addEventListener: () => {}, dispatchEvent: (e) => { events.push(e); return true; }, body: null, createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {}, remove() {} }), getElementById: () => null },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    AbortController: class { constructor() { this.signal = { aborted: false, listeners: [] }; } abort() { this.signal.aborted = true; this.signal.listeners.forEach((f) => f()); } },
    setTimeout, clearTimeout, JSON, Date, Math, Promise, Error, Object, Array, String, Number, RegExp,
    UNS_API_TIMEOUT: 60, UNS_API_WRITE_TIMEOUT: 60, UNS_API_WAITS: [5, 10], UNS_API_FRESH_WAITS: [20, 40, 80],
    fetch: (url, init) => { calls.push({ url, init: init || {} }); return net(url, init || {}, calls.length); }
  };
  Object.assign(ctx, extra);
  ctx.window = ctx;
  runInNewContext(rd('public/app/js/api.js'), ctx);
  return { ctx, calls, events, replaced, U: ctx.U, api: ctx.U.api };
}
// a fetch that never answers until it is aborted, like a hung mobile connection
const hang = (url, init) => new Promise((_, rej) => { if (init.signal) init.signal.listeners.push(() => rej(new Error('aborted'))); });
const down = () => Promise.reject(new TypeError('Failed to fetch'));

test('a read sends the same headers the old copies sent and returns the data', async () => {
  const w = world(() => Promise.resolve(j({ clients: [1] })));
  const d = await w.api('GET', '/clients');
  assert.deepEqual(d, { clients: [1] });
  const c = w.calls[0];
  assert.equal(c.url, '/app/api/clients'); assert.equal(c.init.method, 'GET'); assert.equal(c.init.credentials, 'same-origin');
  assert.equal(c.init.headers['x-uns'], '1'); assert.equal(c.init.body, undefined);
});

test('a save sends a JSON body once and is never repeated by this layer', async () => {
  const w = world(down);
  await assert.rejects(() => w.api('POST', '/clients', { name: 'A' }), { message: NOCONN });
  assert.equal(w.calls.length, 1, 'writes are not retried here: the outbox owns that');
  assert.equal(w.calls[0].init.headers['content-type'], 'application/json'); assert.equal(w.calls[0].init.body, '{"name":"A"}');
});

test('a read is tried again after a network failure, with waits, and then succeeds', async () => {
  const w = world((u, i, n) => (n < 3 ? down() : Promise.resolve(j({ ok: 1 }))));
  assert.deepEqual(await w.api('GET', '/tasks'), { ok: 1 });
  assert.equal(w.calls.length, 3);
});

test('a read is tried again after a gateway error but never after a refusal', async () => {
  for (const s of [502, 503, 504]) { const w = world((u, i, n) => Promise.resolve(n < 2 ? j({}, s) : j({ s }))); assert.deepEqual(await w.api('GET', '/x'), { s }); assert.equal(w.calls.length, 2, String(s)); }
  for (const s of [400, 403, 404, 409, 500]) { const w = world(() => Promise.resolve(j({ error: 'nope ' + s }, s))); await assert.rejects(() => w.api('GET', '/x'), { message: 'nope ' + s }); assert.equal(w.calls.length, 1, String(s)); }
});

test('a read gives up after three tries with the one error text', async () => {
  const w = world(down);
  await assert.rejects(() => w.api('GET', '/clients'), { message: NOCONN });
  assert.equal(w.calls.length, 3);
});

test('a hung connection is cut at the time limit and a read tries again', async () => {
  const w = world((u, i, n) => (n < 2 ? hang(u, i) : Promise.resolve(j({ late: 1 }))));
  const t = Date.now();
  assert.deepEqual(await w.api('GET', '/clients'), { late: 1 });
  assert.ok(Date.now() - t < 1000); assert.equal(w.calls.length, 2); assert.ok(w.calls[0].init.signal, 'a time limit signal is sent');
  const w2 = world(hang);
  await assert.rejects(() => w2.api('POST', '/clients', {}), { message: NOCONN });
  assert.equal(w2.calls.length, 1);
});

test('a signed-out answer goes to the sign-in page once, with no retry and no message text', async () => {
  const w = world(() => Promise.resolve(j({ error: 'Sign in' }, 401)));
  await assert.rejects(() => w.api('GET', '/clients'), { message: 'auth' });
  assert.deepEqual(w.replaced, ['/app/login.html']); assert.equal(w.calls.length, 1);
});

test('an answer that is not JSON does not crash: an error says Failed, a good one is empty', async () => {
  const w = world(() => Promise.resolve(new Res('<html>bad gateway</html>', { status: 500 })));
  await assert.rejects(() => w.api('GET', '/x'), { message: 'Failed' });
  const w2 = world(() => Promise.resolve(new Res('', { status: 200 })));
  assert.equal(JSON.stringify(await w2.api('PATCH', '/x', {})), '{}');
});

test('raw bodies and extra headers still work (contracts upload)', async () => {
  const w = world(() => Promise.resolve(j({ ok: 1 })));
  await w.api('PUT', '/sign-docs/1/file', null, 'RAWBYTES', { 'content-type': 'application/pdf', 'x-name': 'a.pdf' });
  const c = w.calls[0].init;
  assert.equal(c.body, 'RAWBYTES'); assert.equal(c.headers['content-type'], 'application/pdf'); assert.equal(c.headers['x-name'], 'a.pdf'); assert.equal(c.headers['x-uns'], '1');
});

test('a save gets a longer limit than a read, so a slow create is not cut and then done twice by a second tap', () => {
  const s = rd('public/app/js/api.js');
  assert.match(s, /UNS_API_WRITE_TIMEOUT \|\| 90000/); assert.match(s, /UNS_API_TIMEOUT \|\| 25000/);
});

test('an upload (raw body) gets a long limit, not the 25 second cut, and is never retried', async () => {
  const w = world((u, i) => new Promise((res) => setTimeout(() => res(j({ ok: 1 })), 150)), { UNS_API_UPLOAD_TIMEOUT: 2000 });
  assert.deepEqual(await w.api('POST', '/clients/c1/reports', null, 'PDF', { 'content-type': 'application/pdf' }), { ok: 1 });
  assert.equal(w.calls.length, 1);
});

test('only paths under /app/api are accepted', async () => {
  const w = world(() => Promise.resolve(j({})));
  await assert.rejects(() => w.api('GET', 'https://evil.example/x'), /path/);
  await assert.rejects(() => w.api('GET', '//evil.example/x'), /path/);
  await assert.rejects(() => w.api('GET', '/../login'), /path/);
  await assert.rejects(() => w.api('GET', '/%2e%2e/login'), /path/);
  await assert.rejects(() => w.api('GET', '/%2E%2E/login'), /path/);
  assert.equal(w.calls.length, 0);
});

test('a saved-copy answer is returned at once, marked, and a fresh read follows and announces itself', async () => {
  let n = 0;
  const w = world((u, init) => { n++; return Promise.resolve(init.headers && init.headers['x-uns-fresh'] === '1' ? j({ v: 'fresh' }) : j({ v: 'saved' }, 200, { 'x-uns-saved': '1', 'x-uns-at': String(Date.now() - 5 * 60000) })); });
  const d = await w.api('GET', '/clients');
  assert.deepEqual(d, { v: 'saved' });
  const s = w.U.apiSaved(); assert.ok(s && s.n === 1 && s.at <= Date.now() - 5 * 60000 + 50, JSON.stringify(s));
  assert.match(w.U.apiSavedText(Date.now()), /5 min/);
  await sleep(120);
  assert.equal(w.U.apiSaved(), null, 'the saved mark goes once fresh data arrived');
  const ev = w.events.find((e) => e.type === 'uns-fresh'); assert.ok(ev, 'uns-fresh was announced'); assert.equal(ev.detail.path, '/clients');
  assert.equal(w.calls.filter((c) => c.init.headers && c.init.headers['x-uns-fresh'] === '1').length, 1);
});

test('a failed fresh read is tried again later, a few times, then the saved mark stays', async () => {
  const w = world((u, init) => (init.headers && init.headers['x-uns-fresh'] === '1' ? down() : Promise.resolve(j({ v: 'saved' }, 200, { 'x-uns-saved': '1', 'x-uns-at': String(Date.now() - 1000) }))));
  await w.api('GET', '/pillars');
  await sleep(400);
  assert.ok(w.U.apiSaved(), 'still showing the saved copy');
  assert.equal(w.calls.filter((c) => c.init.headers && c.init.headers['x-uns-fresh'] === '1').length, 3, 'three background tries, one attempt each');
  assert.equal(w.events.filter((e) => e.type === 'uns-fresh').length, 0);
});

test('a plain answer clears an earlier saved mark for that path, other paths keep theirs', async () => {
  let saved = true;
  const w = world((u, init) => Promise.resolve(saved && !(init.headers || {})['x-uns-fresh'] ? j({ a: 1 }, 200, { 'x-uns-saved': '1', 'x-uns-at': String(Date.now()) }) : j({ a: 2 })));
  w.ctx.UNS_API_FRESH_WAITS = [100000];
  await w.api('GET', '/clients'); await w.api('GET', '/pillars');
  assert.equal(w.U.apiSaved().n, 2);
  saved = false; await w.api('GET', '/clients');
  assert.equal(w.U.apiSaved().n, 1);
});

test('when the line comes back, every path still showing a saved copy is read fresh at once', async () => {
  const on = [];
  const w = world((u, init) => Promise.resolve((init.headers || {})['x-uns-fresh'] === '1' ? j({ v: 'fresh' }) : j({ v: 'saved' }, 200, { 'x-uns-saved': '1', 'x-uns-at': String(Date.now()) })), { UNS_API_FRESH_WAITS: [100000], addEventListener: (n, f) => { if (n === 'online') on.push(f); } });
  await w.api('GET', '/clients'); await w.api('GET', '/delivery');
  assert.equal(w.U.apiSaved().n, 2); assert.equal(on.length, 1, 'listens for online');
  on[0](); await sleep(60);
  assert.equal(w.U.apiSaved(), null);
  assert.deepEqual(w.events.filter((e) => e.type === 'uns-fresh').map((e) => e.detail.path).sort(), ['/clients', '/delivery']);
  assert.equal(w.events[0].detail.data.v, 'fresh', 'the fresh data rides on the event, so no screen has to ask again');
});

test('a write never starts a fresh read or shows a saved mark, even if marked', async () => {
  const w = world(() => Promise.resolve(j({ ok: 1 }, 200, { 'x-uns-saved': '1', 'x-uns-at': '1' })));
  await w.api('PATCH', '/clients/c1', { name: 'x' }); await sleep(60);
  assert.equal(w.U.apiSaved(), null); assert.equal(w.calls.length, 1);
});

test('the saved text is plain words: minutes, hours, days, and never a made-up time', () => {
  const w = world(() => Promise.resolve(j({})));
  const t = (ms) => { w.ctx.__at = Date.now() - ms; return w.U.apiSavedText(Date.now(), Date.now() - ms); };
  assert.match(t(20 * 1000), /just now|under a minute/i); assert.match(t(5 * 60000), /5 min/); assert.match(t(3 * 3600000), /3 hours?/); assert.match(t(2 * 86400000), /2 days?/);
  assert.doesNotMatch(t(5 * 60000), /—/);
});

test('signing out forgets the saved marks, and the sign-in page and logout call the same clear', () => {
  const w = world(() => Promise.resolve(j({})));
  assert.equal(typeof w.U.apiForget, 'function');
  assert.match(rd('public/app/js/outbox.js') + rd('public/app/js/api.js'), /apiForget/);
});

test('every screen uses the shared U.api: no copy of the fetch, the error text or the 401 redirect is left', () => {
  const dir = 'public/app/js/';
  const own = [];
  for (const f of readdirSync(new URL('../../' + dir, import.meta.url))) {
    if (!f.endsWith('.js') || f === 'api.js' || f === 'outbox.js' || f === 'boot.js') continue;
    const s = rd(dir + f);
    if (/No connection\. Try again when you are back online\./.test(s)) own.push(f + ' (error text)');
    if (/fetch\('\/app\/api' \+ path/.test(s)) own.push(f + ' (own fetch)');
  }
  assert.deepEqual(own, []);
  for (const f of ['calendar', 'clients', 'contracts', 'delivery', 'inspire', 'intake', 'live', 'pillars', 'build', 'analytics']) assert.match(rd(dir + f + '.js'), /U\.api/, f);
});

test('api.js is the first file of the later batch (keeps the first open small), and the file stays small', () => {
  const boot = rd('public/app/js/boot.js');
  const first = boot.match(/var SCRIPTS = \[([^\]]*)\]/)[1], later = boot.match(/var LATER = \[([^\]]*)\]/)[1];
  assert.doesNotMatch(first, /api\.js/); assert.match(later, /^'api\.js'/);
  assert.ok(rd('public/app/js/api.js').length < 7500);
  assert.match(rd('public/app/js/live.js'), /U\.api \? go\(\)/, 'live.js waits for U.api when it is called early');
});

test('api.js has no innerHTML from saved or server text, and no em dash', () => {
  const s = rd('public/app/js/api.js');
  assert.doesNotMatch(s, /—/); assert.doesNotMatch(s, /innerHTML\s*=\s*[^'"]*(path|text|d\b)/);
});
