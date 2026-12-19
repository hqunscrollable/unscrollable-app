// Slow-network plan, Stage 1 (docs/SLOW_NETWORK_PLAN.md): app files are kept on the phone by content hash.
// A file whose hash has not changed is never downloaded again, not on repeat opens and not after a release.
import { test as t0 } from 'node:test';
const test = (name, fn) => t0(name, { timeout: 3000 }, fn);
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ORIGIN = 'https://unscrollable.studio';
const SRC = readFileSync(new URL('../../public/app/sw.js', import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Res {
  constructor(body, init = {}) { this.body = body; this.status = init.status || 200; this.ok = this.status >= 200 && this.status < 300; this.redirected = false; this.type = 'basic'; this.headers = new Map(Object.entries(init.headers || {})); this.headers.get = Map.prototype.get.bind(this.headers); }
  clone() { const r = new Res(this.body, { status: this.status }); r.headers = new Map(this.headers); r.headers.get = Map.prototype.get.bind(r.headers); return r; }
  text() { return Promise.resolve(this.body); }
  arrayBuffer() { const b = Buffer.from(this.body); return Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
}
class Req { constructor(u, o = {}) { this.url = typeof u === 'string' ? new URL(u, ORIGIN).href : u.url; this.method = o.method || 'GET'; this.mode = o.mode || 'cors'; this.cache = o.cache; this.headers = new Map(Object.entries(o.headers || {})); this.headers.get = Map.prototype.get.bind(this.headers); } }
const key = (r) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).pathname;

// manifest = { path: hash }, core = paths downloaded at install. The real BUILD block in sw.js is swapped for this one.
function world({ manifest, core, net, existing = {}, caches0 = {}, verify = false }) {
  const src = SRC.replace(/\/\* BUILD:START[\s\S]*?BUILD:END \*\//, 'var BUILD = "t"; var FILES = ' + JSON.stringify(manifest) + '; var CORE = ' + JSON.stringify(core || Object.keys(manifest)) + ';');
  assert.notEqual(src, SRC, 'sw.js has a BUILD block');
  const stores = new Map(Object.entries(caches0).map(([n, o]) => [n, new Map(Object.entries(o))]));
  const store = (n) => { if (!stores.has(n)) stores.set(n, new Map()); return stores.get(n); };
  const mk = (n) => ({ put: (r, res) => { store(n).set(key(r), res); return Promise.resolve(); }, add: () => Promise.resolve(), match: (r) => Promise.resolve(store(n).get(key(r))), delete: (r) => Promise.resolve(store(n).delete(key(r))), keys: () => Promise.resolve([...store(n).keys()].map((k) => ({ url: ORIGIN + k }))) });
  const fetches = [];
  const handlers = {};
  const self = { addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting() {}, clients: { claim() {} }, UNS_SW_WAIT: 40, UNS_SW_RETRY: [5, 10, 15], UNS_VERIFY: verify, crypto: globalThis.crypto };
  const ctx = {
    self, crypto: globalThis.crypto, Uint8Array, ArrayBuffer, Response: Res, Request: Req, URL, location: { origin: ORIGIN }, setTimeout, clearTimeout, Promise, JSON,
    caches: { open: (n) => Promise.resolve(mk(n)), keys: () => Promise.resolve([...stores.keys()]), delete: (n) => Promise.resolve(stores.delete(n)), match: async (r) => { for (const s of stores.values()) if (s.has(key(r))) return s.get(key(r)); } },
    fetch: (r) => { fetches.push(key(r)); return net(key(r), r); }
  };
  for (const [n, files] of Object.entries(existing)) for (const [p, body] of Object.entries(files)) store(n).set(p, new Res(body));
  runInNewContext(src, ctx);
  const waits = [];
  const fire = (name, ev) => { let p; handlers[name]({ ...ev, waitUntil: (x) => { p = Promise.resolve(x); waits.push(p); } }); return p; };
  const go = (path, o) => new Promise((resolve, reject) => { let used = false; handlers.fetch({ request: new Req(path, o), respondWith: (p) => { used = true; Promise.resolve(p).then(resolve, reject); } }); if (!used) resolve('passthrough'); });
  return { stores, store, fetches, go, install: () => fire('install', {}), activate: () => fire('activate', {}), message: (data) => fire('message', { data }) };
}
const ok = (body) => () => Promise.resolve(new Res(body));
const hashesOf = async (w) => { const r = w.store('uns-files').get('/__uns_hashes'); return r ? JSON.parse(await r.text()) : null; };

test('a file whose hash matches is served from the phone with no network request at all', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h1' }, net: () => { throw new Error('network used'); },
    caches0: { 'uns-files': { '/app/js/a.js': new Res('saved a'), '/__uns_hashes': new Res(JSON.stringify({ '/app/js/a.js': 'h1' })) } } });
  const r = await w.go('/app/js/a.js');
  assert.equal(await r.text(), 'saved a'); assert.deepEqual(w.fetches, []);
});
test('a file with a changed hash is downloaded once, kept, and then served with no network', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h2' }, net: ok('new a'),
    caches0: { 'uns-files': { '/app/js/a.js': new Res('old a'), '/__uns_hashes': new Res(JSON.stringify({ '/app/js/a.js': 'h1' })) } } });
  assert.equal(await (await w.go('/app/js/a.js')).text(), 'new a');
  await sleep(10);
  assert.equal((await hashesOf(w))['/app/js/a.js'], 'h2');
  w.fetches.length = 0;
  assert.equal(await (await w.go('/app/js/a.js')).text(), 'new a'); assert.deepEqual(w.fetches, []);
});
test('a changed file on a hung network falls back to the old copy after a short wait', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h2' }, net: () => new Promise(() => {}),
    caches0: { 'uns-files': { '/app/js/a.js': new Res('old a'), '/__uns_hashes': new Res(JSON.stringify({ '/app/js/a.js': 'h1' })) } } });
  const t = Date.now(); const r = await w.go('/app/js/a.js');
  assert.equal(await r.text(), 'old a'); assert.ok(Date.now() - t < 500);
});
test('a file not on the phone yet comes from the network and its hash is recorded', async () => {
  const w = world({ manifest: { '/app/js/b.js': 'hb' }, net: ok('b body') });
  assert.equal(await (await w.go('/app/js/b.js')).text(), 'b body'); await sleep(10);
  assert.equal((await hashesOf(w))['/app/js/b.js'], 'hb');
});
test('a failed download (404, 500, offline) is never kept as the app file', async () => {
  const w = world({ manifest: { '/app/js/b.js': 'hb' }, net: () => Promise.resolve(new Res('no', { status: 500 })) });
  await w.go('/app/js/b.js'); await sleep(10);
  assert.equal(w.store('uns-files').get('/app/js/b.js'), undefined);
  const off = world({ manifest: { '/app/js/b.js': 'hb' }, net: () => Promise.reject(new TypeError('offline')) });
  assert.equal((await off.go('/app/js/b.js')).status, 503);
});
test('install downloads only the core files that are missing or changed', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h1', '/app/js/b.js': 'h2n', '/app/js/c.js': 'h3' }, net: ok('x'),
    caches0: { 'uns-files': { '/app/js/a.js': new Res('a'), '/app/js/b.js': new Res('b'), '/__uns_hashes': new Res(JSON.stringify({ '/app/js/a.js': 'h1', '/app/js/b.js': 'h2' })) } } });
  await w.install();
  assert.deepEqual([...w.fetches].sort(), ['/app/js/b.js', '/app/js/c.js']);
});
test('install after a release where nothing changed downloads nothing', async () => {
  const m = { '/app/js/a.js': 'h1', '/app/app.css': 'h9' };
  const w = world({ manifest: m, net: () => { throw new Error('network used'); }, caches0: { 'uns-files': { '/app/js/a.js': new Res('a'), '/app/app.css': new Res('c'), '/__uns_hashes': new Res(JSON.stringify(m)) } } });
  await w.install(); assert.deepEqual(w.fetches, []);
});
test('install downloads only the core list, lazy screens wait until they are opened', async () => {
  const w = world({ manifest: { '/app/js/core.js': 'h1', '/app/js/delivery.js': 'h2' }, core: ['/app/js/core.js'], net: ok('x') });
  await w.install(); assert.deepEqual(w.fetches, ['/app/js/core.js']);
  await w.go('/app/js/delivery.js'); assert.ok(w.fetches.includes('/app/js/delivery.js'));
});
test('a failed file at install does not break the install', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h1', '/app/js/b.js': 'h2' }, net: (p) => (p.endsWith('a.js') ? Promise.reject(new TypeError('x')) : Promise.resolve(new Res('b'))) });
  await w.install();
  const h = await hashesOf(w); assert.equal(h['/app/js/b.js'], 'h2'); assert.equal(h['/app/js/a.js'], undefined);
});
test('activate keeps the file cache across releases, removes old shell caches and files no longer in the app', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h1' }, net: ok('x'),
    caches0: { 'uns-files': { '/app/js/a.js': new Res('a'), '/app/js/gone.js': new Res('g'), '/__uns_hashes': new Res(JSON.stringify({ '/app/js/a.js': 'h1', '/app/js/gone.js': 'hg' })) }, 'uns-shell-1.9.30': { '/app/': new Res('old') } } });
  await w.activate();
  assert.ok(w.stores.has('uns-files'), 'file cache survives the release');
  assert.ok(!w.stores.has('uns-shell-1.9.30'), 'old shell cache removed');
  assert.equal(w.store('uns-files').get('/app/js/gone.js'), undefined);
  assert.ok(w.store('uns-files').get('/app/js/a.js'));
});
test('signing out clears everything this device kept: the saved data and the app files', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h1' }, net: ok('{}'),
    caches0: { 'uns-files': { '/app/js/a.js': new Res('a'), '/__uns_hashes': new Res(JSON.stringify({ '/app/js/a.js': 'h1' })) } } });
  await w.go('/app/api/data'); await sleep(10);
  assert.ok(w.store('uns-data').get('/app/api/data'), 'data kept in its own cache');
  await w.go('/app/api/logout', { method: 'POST' }); await sleep(10);
  assert.ok(!w.stores.has('uns-data') && !w.stores.has('uns-files'), 'both caches deleted');
  // and after signing back in the files are downloaded again, not trusted from a forgotten record
  const r = await w.go('/app/js/a.js'); assert.equal(await r.text(), '{}');
});
test('pages that must never be cached still pass straight through', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h1' }, net: () => { throw new Error('should not be called by the worker'); } });
  for (const p of ['/app/login.html', '/app/review.html', '/app/r/abc', '/app/c/', '/app/s/tok', '/app/sign.html', '/app/api/posts']) assert.equal(await w.go(p), 'passthrough', p);
});
test('warm (sent by the page once the later screens loaded) keeps the files install left out, and only those that are missing or changed', async () => {
  const m = { '/app/js/core.js': 'h1', '/app/js/delivery.js': 'h2', '/app/js/feed.js': 'h3', '/app/app.css': 'h4' };
  const w = world({ manifest: m, core: ['/app/js/core.js', '/app/app.css'], net: ok('x'),
    caches0: { 'uns-files': { '/app/js/feed.js': new Res('f'), '/__uns_hashes': new Res(JSON.stringify({ '/app/js/feed.js': 'h3' })) } } });
  await w.message('warm');
  assert.deepEqual(w.fetches, ['/app/js/delivery.js']);
  await w.message('something else'); assert.deepEqual(w.fetches, ['/app/js/delivery.js']);
});
test('a file asked for with a query string (the update check) always goes to the network, never the saved copy', async () => {
  const w = world({ manifest: { '/app/js/version.js': 'h1' }, net: ok('window.UNS_V = "9";'),
    caches0: { 'uns-files': { '/app/js/version.js': new Res('old'), '/__uns_hashes': new Res(JSON.stringify({ '/app/js/version.js': 'h1' })) } } });
  assert.equal(await w.go('/app/js/version.js?c=123'), 'passthrough');
  assert.equal(await (await w.go('/app/js/version.js')).text(), 'old');
});

/* ---- security: what the worker will agree to keep ---- */
import { createHash } from 'node:crypto';
const h8 = (t) => createHash('sha256').update(t).digest('hex').slice(0, 8);
test('a sign-in page answered under a script name (200, text/html) is shown but never kept', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h1' }, net: () => Promise.resolve(new Res('<html>sign in</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } })) });
  await w.go('/app/js/a.js'); await sleep(10);
  assert.equal(w.store('uns-files').get('/app/js/a.js'), undefined); assert.equal(await hashesOf(w), null);
});
test('a redirect to the sign-in page is never kept', async () => {
  const r = new Res('<html>login</html>'); r.redirected = true;
  const w = world({ manifest: { '/app/js/a.js': 'h1' }, net: () => Promise.resolve(r) });
  await w.go('/app/js/a.js'); await sleep(10);
  assert.equal(w.store('uns-files').get('/app/js/a.js'), undefined);
});
test('hash check: a download whose bytes match the build hash is kept', async () => {
  const body = 'console.log("real file");';
  const w = world({ manifest: { '/app/js/a.js': h8(body) }, net: ok(body), verify: true });
  assert.equal(await (await w.go('/app/js/a.js')).text(), body); await sleep(15);
  assert.equal(await w.store('uns-files').get('/app/js/a.js').text(), body); assert.equal((await hashesOf(w))['/app/js/a.js'], h8(body));
});
test('hash check: the same file with Windows line endings is the same file (the hash ignores CR)', async () => {
  const lf = 'var a = 1;\nvar b = 2;\n', crlf = 'var a = 1;\r\nvar b = 2;\r\n', mixed = 'var a = 1;\r\nvar b = 2;\n';
  for (const served of [lf, crlf, mixed]) {
    const w = world({ manifest: { '/app/js/a.js': h8(lf) }, net: ok(served), verify: true });
    assert.equal(await (await w.go('/app/js/a.js')).text(), served); await sleep(15);
    assert.ok(w.store('uns-files').get('/app/js/a.js'), 'kept: ' + JSON.stringify(served));
  }
  const w2 = world({ manifest: { '/app/js/a.js': h8(lf) }, net: ok('var a = 1;\r\nvar b = 3;\r\n'), verify: true });   // a real change is still refused
  await w2.go('/app/js/a.js'); await sleep(15);
  assert.equal(w2.store('uns-files').get('/app/js/a.js'), undefined);
});
test('hash check: stale or tampered bytes are served once but never kept under the new hash', async () => {
  const w = world({ manifest: { '/app/js/a.js': h8('the new file') }, net: ok('the OLD file, from a slow edge'), verify: true });
  assert.equal(await (await w.go('/app/js/a.js')).text(), 'the OLD file, from a slow edge'); await sleep(15);
  assert.equal(w.store('uns-files').get('/app/js/a.js'), undefined); assert.equal(await hashesOf(w), null);
});
test('only paths named in the build are ever kept: nothing else can be added to the file cache', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h1' }, net: ok('evil') });
  for (const p of ['/app/js/evil.js', '/app/../etc/passwd', '/app/js/a.js/../b.js', '/app/api/posts']) await w.go(p);
  await sleep(10); assert.deepEqual([...w.store('uns-files').keys()], []);
});

// A dropped request on a bad line must not leave the page with no stylesheet or script. Seen on a phone at 0.35 KB/s after Update now.
const flaky = (fails, then) => { let n = 0; return () => (n++ < fails ? Promise.reject(new TypeError('network')) : Promise.resolve(then())); };
test('a file that is not on the phone yet is tried again after a dropped request, then served and kept', async () => {
  const w = world({ manifest: { '/app/app.css': 'hc' }, net: flaky(2, () => new Res('css body')) });
  const r = await w.go('/app/app.css');
  assert.equal(await r.text(), 'css body'); assert.equal(w.fetches.length, 3); await sleep(10);
  assert.equal((await hashesOf(w))['/app/app.css'], 'hc');
});
test('a gateway error (502, 503, 504) on a file is tried again, a 404 is not', async () => {
  let n = 0;
  const w = world({ manifest: { '/app/js/a.js': 'h', '/app/js/b.js': 'h2' }, net: (p) => Promise.resolve(p.endsWith('a.js') ? (n++ < 2 ? new Res('bad', { status: 504 }) : new Res('a ok')) : new Res('gone', { status: 404 })) });
  assert.equal(await (await w.go('/app/js/a.js')).text(), 'a ok');
  const r = await w.go('/app/js/b.js'); assert.equal(r.status, 404); assert.equal(w.fetches.filter((f) => f.endsWith('b.js')).length, 1);
});
test('a file that keeps failing gives up after four tries with the offline answer, never hangs', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h' }, net: () => Promise.reject(new TypeError('network')) });
  const r = await w.go('/app/js/a.js'); assert.equal(r.status, 503); assert.equal(w.fetches.length, 4);
});
test('the app page itself is tried again when nothing is saved and a request drops', async () => {
  const w = world({ manifest: { '/app/js/a.js': 'h' }, net: flaky(2, () => new Res('<html>app</html>')) });
  const r = await w.go('/app/', { mode: 'navigate' }); assert.equal(await r.text(), '<html>app</html>'); assert.equal(w.fetches.length, 3);
});
test('a download that keeps failing during install does not stop the install, and the page asks for it later', async () => {
  const w = world({ manifest: { '/app/app.css': 'hc' }, net: flaky(10, () => new Res('x')) });
  await w.install(); assert.deepEqual(await hashesOf(w), null);
});
