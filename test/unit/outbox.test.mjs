// Slow network stage 3: edits that survive a bad connection. Written before public/app/js/outbox.js.
// The phone keeps a short list of edits that could not be sent, sends them in order when the signal is back,
// and puts a random key on every save so the server does each one once.
import { test as t0 } from 'node:test';
const test = (name, fn) => t0(name, { timeout: 3000 }, fn);
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Res {
  constructor(body, init = {}) { this.body = body; this.status = init.status || 200; this.ok = this.status >= 200 && this.status < 300; this.headers = { get: (k) => (init.headers || {})[k.toLowerCase()] || null }; }
  json() { return Promise.resolve(JSON.parse(this.body)); }
  text() { return Promise.resolve(this.body); }
}
const j = (o, status = 200, headers) => new Res(JSON.stringify(o), { status, headers });
const KEYRE = /^[A-Za-z0-9_-]{16,64}$/;

function world(net, extra = {}) {
  const ls = new Map(), toasts = [], handlers = {}, calls = [];
  const ctx = {
    localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => { if (extra.full) throw new Error('quota'); ls.set(k, String(v)); }, removeItem: (k) => { ls.delete(k); } },
    navigator: { onLine: true }, UNS_ME: { id: 'u1' }, U: { toast: (m) => toasts.push(m), reloadLive: () => { ctx.reloaded = (ctx.reloaded || 0) + 1; } },
    document: { addEventListener: (n, f) => { (handlers['d' + n] = handlers['d' + n] || []).push(f); }, visibilityState: 'visible', body: null, dispatchEvent: () => {} },
    addEventListener: (n, f) => { (handlers[n] = handlers[n] || []).push(f); },
    setTimeout, clearTimeout, setInterval: () => 0, Response: Res, JSON, Date, Math, Promise, Error, Object, Array, String, Number, RegExp,
    UNS_OUTBOX_TIMEOUT: 60, reloaded: 0,
    fetch: (url, init) => { calls.push({ url, init }); return net(url, init, calls.length); }
  };
  ctx.window = ctx;
  runInNewContext(rd('public/app/js/outbox.js'), ctx);
  return { ctx, ls, toasts, calls, fire: (n) => (handlers[n] || []).forEach((f) => f()), O: ctx.UNS_OUTBOX, f: ctx.fetch, stored: () => JSON.parse(ls.get('uns-outbox') || '[]') };
}
const down = () => Promise.reject(new TypeError('Failed to fetch'));
const JSONH = { 'content-type': 'application/json', 'x-uns': '1' };
const patch = (w, path, body, h = JSONH) => w.f('/app/api' + path, { method: 'PATCH', credentials: 'same-origin', headers: h, body: JSON.stringify(body) });

test('only small, repeatable updates may wait: no creates, sends, publishes, approvals, uploads or sign-in', () => {
  const { O } = world(down);
  const yes = [['PATCH', '/clients/c_1', { name: 'x' }], ['PATCH', '/tasks/t_1', { status: 'done' }], ['PATCH', '/leads/l_1', {}], ['PATCH', '/posts/p_1', { body: 'x', autosave: true }],
    ['PATCH', '/pillars/pl_1', {}], ['PATCH', '/calendar/e_1', {}], ['PATCH', '/inspiration/i_1', {}], ['PUT', '/posts/p_1/takeaway', {}], ['PUT', '/posts/p_1/stats', {}],
    ['PUT', '/posts/p_1/comment-plan', {}], ['POST', '/clients/c_1/touch', {}], ['PUT', '/me/headline', {}]];
  for (const [m, p, b] of yes) assert.equal(O.queueable(m, p, JSON.stringify(b)), true, m + ' ' + p);
  const no = [['POST', '/clients', {}], ['POST', '/posts', {}], ['POST', '/tasks', {}], ['DELETE', '/tasks/t_1', null], ['POST', '/posts/p_1/approve', {}], ['POST', '/posts/p_1/publish', {}],
    ['POST', '/posts/p_1/link/email', {}], ['POST', '/clients/c_1/items/i_1/send', {}], ['POST', '/login', {}], ['POST', '/logout', {}], ['POST', '/password', {}], ['POST', '/2fa/enable', {}],
    ['POST', '/clients/c_1/signin', {}], ['POST', '/sign-docs', {}], ['POST', '/admin/users', {}], ['POST', '/posts/p_1/files', {}], ['PATCH', '/clients/c_1/../x', {}], ['GET', '/data', null],
    ['PATCH', '/posts/p_1', { status: 'review' }], ['PATCH', '/posts/p_1', { body: 'x', status: 'draft' }], ['PUT', '/avatar/client/c_1', {}]];
  for (const [m, p, b] of no) assert.equal(O.queueable(m, p, b === null ? undefined : JSON.stringify(b)), false, m + ' ' + p);
  assert.equal(O.queueable('PATCH', '/tasks/t_1', 'not json'), false, 'bad json stays out');
  assert.equal(O.queueable('PATCH', '/tasks/t_1', JSON.stringify({ x: 'y'.repeat(60000) })), false, 'a big body stays out');
});

test('every save gets a random key, in the form the server accepts; reads, sign-in and uploads do not', async () => {
  const keys = [];
  const w = world((u, init) => { keys.push((init.headers || {})['x-uns-key']); return Promise.resolve(j({ ok: true })); });
  await patch(w, '/tasks/t_1', { a: 1 }); await patch(w, '/tasks/t_1', { a: 2 });
  await w.f('/app/api/tasks', { method: 'POST', credentials: 'same-origin', headers: JSONH, body: '{"title":"x"}' });
  assert.ok(keys.every((k) => KEYRE.test(k)), JSON.stringify(keys));
  assert.equal(new Set(keys).size, 3, 'a fresh key for each save');
  keys.length = 0;
  await w.f('/app/api/data', { credentials: 'same-origin' });
  await w.f('/app/api/login', { method: 'POST', headers: JSONH, body: '{}' });
  await w.f('/app/api/clients/c_1/items/i_1/files', { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-uns': '1' }, body: 'bytes' });
  await w.f('/somewhere/else', { method: 'POST', headers: JSONH, body: '{}' });
  assert.deepEqual(keys, [undefined, undefined, undefined, undefined], 'no key on reads, sign-in, uploads or other sites');
});

test('a save that cannot reach the server is kept on the phone and answered as waiting, with the same key later', async () => {
  const w = world(down);
  const r = await patch(w, '/clients/c_1', { name: 'New name' });
  assert.equal(r.status, 202); assert.equal((await r.json()).queued, true); assert.equal(r.ok, true);
  const q = w.stored();
  assert.equal(q.length, 1); assert.equal(q[0].m, 'PATCH'); assert.equal(q[0].p, '/app/api/clients/c_1'); assert.equal(q[0].u, 'u1');
  assert.deepEqual(JSON.parse(q[0].b), { name: 'New name' });
  assert.equal(q[0].k, w.calls[0].init.headers['x-uns-key'], 'the retry uses the key of the first try');
  assert.equal(w.O.pending(), 1); assert.equal(w.O.justQueued(), true);
  assert.ok(w.toasts.some((t) => /Saved on this phone/.test(t)), w.toasts.join('|'));
});

test('a hung connection counts as down after the time limit, and gateway errors too', async () => {
  const w = world(() => new Promise(() => {}));
  const r = await patch(w, '/tasks/t_1', { title: 'x' });
  assert.equal(r.status, 202, 'a request that never answers is queued');
  for (const code of [502, 503, 504]) {
    const w2 = world(() => Promise.resolve(j({ error: 'gateway' }, code)));
    assert.equal((await patch(w2, '/tasks/t_1', { title: 'x' })).status, 202, String(code));
  }
  const w3 = world(() => Promise.resolve(j({ error: 'Something broke.' }, 500)));
  assert.equal((await patch(w3, '/tasks/t_1', { title: 'x' })).status, 500, 'a real server error is shown, not hidden');
  assert.equal(w3.O.pending(), 0);
  const w4 = world(() => Promise.resolve(j({ error: 'Not found.' }, 404)));
  assert.equal((await patch(w4, '/tasks/t_1', { title: 'x' })).status, 404, 'a refusal is shown as it was');
});

test('things that may not wait fail as before, with the original error', async () => {
  const w = world(down);
  await assert.rejects(() => w.f('/app/api/clients', { method: 'POST', headers: JSONH, body: '{"name":"x"}' }), /Failed to fetch/);
  await assert.rejects(() => patch(w, '/posts/p_1', { status: 'review' }), /Failed to fetch/);
  await assert.rejects(() => w.f('/app/api/data', {}), /Failed to fetch/);
  assert.equal(w.O.pending(), 0);
});

test('two edits to the same thing become one waiting edit with both changes, under a new key', async () => {
  const w = world(down);
  await patch(w, '/clients/c_1', { name: 'A', plan: 'one' });
  const k1 = w.stored()[0].k;
  await patch(w, '/clients/c_1', { name: 'B' });
  await patch(w, '/clients/c_2', { name: 'other' });
  const q = w.stored();
  assert.equal(q.length, 2);
  assert.deepEqual(JSON.parse(q[0].b), { name: 'B', plan: 'one' });
  assert.notEqual(q[0].k, k1, 'the first try may have reached the server, so the merged edit gets its own key');
});

test('a full list refuses the next edit honestly instead of dropping one', async () => {
  const w = world(down);
  for (let i = 0; i < 50; i++) await patch(w, '/tasks/t_' + i, { title: 'x' });
  assert.equal(w.O.pending(), 50);
  await assert.rejects(() => patch(w, '/tasks/t_extra', { title: 'x' }), /Failed to fetch/);
  const w2 = world(down, { full: true });
  await assert.rejects(() => patch(w2, '/tasks/t_1', { title: 'x' }), /Failed to fetch/);
});

test('when the signal is back the list is sent in order, each with its key, and cleared', async () => {
  let up = false; const sent = [];
  const w = world((u, init) => { if (!up) return down(); sent.push([init.method, u, init.headers['x-uns-key'], init.body]); return Promise.resolve(j({ ok: true })); });
  await patch(w, '/tasks/t_1', { title: 'one' });
  await patch(w, '/tasks/t_2', { title: 'two' });
  await w.f('/app/api/clients/c_1/touch', { method: 'POST', headers: JSONH, body: '{}' }).catch(() => {});
  const keys = w.stored().map((e) => e.k);
  up = true;
  const n = await w.O.flush();
  assert.equal(n, keys.length);
  assert.deepEqual(sent.map((s) => s[1]), ['/app/api/tasks/t_1', '/app/api/tasks/t_2', '/app/api/clients/c_1/touch'].slice(0, keys.length));
  assert.deepEqual(sent.map((s) => s[2]), keys);
  assert.equal(w.O.pending(), 0); assert.equal(w.stored().length, 0);
  assert.ok(w.ctx.reloaded >= 1, 'the screens reload what they show');
  assert.ok(w.toasts.some((t) => /waiting/.test(t) && /sent/i.test(t)), w.toasts.join('|'));
});

test('the list is sent when the phone says it is online, when the app comes back to the front, and after a save works', async () => {
  let up = false; const sent = [];
  const w = world((u, init) => { if (!up) return down(); sent.push(u); return Promise.resolve(j({ ok: true })); });
  await patch(w, '/tasks/t_1', { title: 'one' });
  up = true; w.fire('online'); await sleep(20);
  assert.equal(sent.length, 1); assert.equal(w.O.pending(), 0);
  await patch(w, '/tasks/t_2', { a: 1 }); up = false; await patch(w, '/tasks/t_3', { a: 1 }); up = true;
  await patch(w, '/tasks/t_4', { a: 1 }); await sleep(20);
  assert.equal(w.O.pending(), 0, 'one save that works also sends the ones that were waiting');
});

test('the list stops at the first network problem and keeps what is left, in order', async () => {
  let up = false, n = 0; const sent = [];
  const w = world((u) => { if (!up) return down(); n++; if (n === 2) return down(); sent.push(u); return Promise.resolve(j({ ok: true })); });
  await patch(w, '/tasks/t_1', { a: 1 }); await patch(w, '/tasks/t_2', { a: 1 }); await patch(w, '/tasks/t_3', { a: 1 });
  up = true;
  assert.equal(await w.O.flush(), 1);
  assert.deepEqual(sent, ['/app/api/tasks/t_1']);
  assert.deepEqual(w.stored().map((e) => e.p), ['/app/api/tasks/t_2', '/app/api/tasks/t_3']);
});

test('sending: network error keeps everything, 401 and 425 and 429 keep everything, a refusal moves one to the kept-aside list', async () => {
  const run = async (answers) => {
    let up = false, i = 0;
    const w = world((u, init) => { if (!up) return down(); const a = answers[i++]; return a === 'down' ? down() : Promise.resolve(a); });
    await patch(w, '/tasks/t_1', { a: 1 }); await patch(w, '/tasks/t_2', { a: 1 });
    up = true; await w.O.flush(); return w;
  };
  let w = await run(['down']); assert.equal(w.O.pending(), 2, 'network error');
  w = await run([j({ error: 'Sign in first.' }, 401)]); assert.equal(w.O.pending(), 2, '401: stays until you sign in');
  w = await run([j({ error: 'Still saving.' }, 425)]); assert.equal(w.O.pending(), 2, '425');
  w = await run([j({ error: 'slow down' }, 429)]); assert.equal(w.O.pending(), 2, '429');
  w = await run([j({ error: 'Down' }, 503)]); assert.equal(w.O.pending(), 2, '503');
  w = await run([j({ error: 'Not found.' }, 404), j({ ok: true })]);
  assert.equal(w.O.pending(), 0, 'a refusal does not block the ones behind it');
  assert.equal(w.O.failedCount(), 1);
  assert.ok(w.toasts.some((t) => /could not be saved/i.test(t) && /Not found/.test(t)), w.toasts.join('|'));
  assert.ok(JSON.parse(w.ls.get('uns-outbox-failed'))[0].b.includes('"a":1'), 'the words are kept so they can be copied');
});

test('a repeat answer from the server (it already did this one) counts as sent', async () => {
  let up = false;
  const w = world(() => (up ? Promise.resolve(j({ ok: true }, 200, { 'x-uns-replay': '1' })) : down()));
  await patch(w, '/tasks/t_1', { a: 1 }); up = true;
  assert.equal(await w.O.flush(), 1); assert.equal(w.O.pending(), 0);
});

test('only the person who made an edit sends it', async () => {
  let up = false; const sent = [];
  const w = world((u) => { if (!up) return down(); sent.push(u); return Promise.resolve(j({ ok: true })); });
  await patch(w, '/tasks/t_1', { a: 1 }); up = true;
  w.ctx.UNS_ME = { id: 'someone-else' };
  assert.equal(await w.O.flush(), 0); assert.equal(sent.length, 0, 'not sent under another account');
  assert.equal(w.O.pending(), 1, 'and not thrown away either');
  w.ctx.UNS_ME = { id: 'u1' };
  assert.equal(await w.O.flush(), 1);
});

test('a tampered waiting list cannot send anything that may not wait', async () => {
  const sent = [];
  const w = world((u, init) => { sent.push(init.method + ' ' + u); return Promise.resolve(j({ ok: true })); });
  const evil = [['POST', '/app/api/posts/p_1/publish'], ['POST', '/app/api/posts/p_1/approve'], ['DELETE', '/app/api/clients/c_1'], ['PATCH', 'https://evil.example/x'], ['POST', '/app/api/admin/users'], ['PATCH', '/app/api/posts/p_1']]
    .map(([m, p], i) => ({ k: 'kevil' + String(i).repeat(20), m, p, b: p.endsWith('p_1') && m === 'PATCH' ? '{"status":"scheduled"}' : '{}', t: 1, u: 'u1' }));
  w.ls.set('uns-outbox', JSON.stringify(evil));
  assert.equal(await w.O.flush(), 0);
  assert.deepEqual(sent, [], 'nothing was sent');
  assert.equal(w.O.pending(), 0, 'and the bad entries are gone');
});

test('signing out sends what is waiting if it can, then clears the list and the kept-aside edits', async () => {
  let up = false; const seq = [];
  const w = world((u, init) => { seq.push(init.method + ' ' + u); if (!up && !/logout/.test(u)) return down(); return Promise.resolve(j({ ok: true })); });
  await patch(w, '/tasks/t_1', { a: 1 }); up = true;
  const r = await w.f('/app/api/logout', { method: 'POST', headers: JSONH, body: '{}' });
  assert.equal(r.status, 200);
  assert.deepEqual(seq, ['PATCH /app/api/tasks/t_1', 'PATCH /app/api/tasks/t_1', 'POST /app/api/logout'], 'the failed try, the waiting edit sent, then the sign-out');
  const w2 = world(down);
  await patch(w2, '/tasks/t_1', { a: 1 });
  // still down: sign-out cannot reach the server, so nothing is cleared and the person stays signed in
  await assert.rejects(() => w2.f('/app/api/logout', { method: 'POST', headers: JSONH, body: '{}' }), /Failed to fetch/);
  assert.equal(w2.O.pending(), 1);
  let up3 = false;
  const w3 = world((u) => (up3 || /logout/.test(u) ? Promise.resolve(j({ ok: true })) : down()));
  await patch(w3, '/tasks/t_1', { a: 1 });
  await w3.f('/app/api/logout', { method: 'POST', headers: JSONH, body: '{}' });
  assert.equal(w3.O.pending(), 0, 'cleared once the server has answered the sign-out');
  assert.equal(w3.ls.get('uns-outbox-failed') || null, null);
});

test('the sign-in page throws away anything left on the phone from the last person', () => {
  assert.match(rd('public/app/login.js'), /uns-outbox/);
});

test('the toast "Not saved. No connection" is hidden right after an edit was put on the waiting list', () => {
  assert.match(rd('public/app/js/core.js'), /UNS_OUTBOX/);
});

test('outbox.js loads first in the second batch, right after the app opens and before any later screen file', () => {
  const boot = rd('public/app/js/boot.js');
  const first = boot.match(/SCRIPTS\s*=\s*\[([\s\S]*?)\]/)[1], later = boot.match(/LATER\s*=\s*\[([\s\S]*?)\]/)[1];
  assert.ok(!first.includes('outbox.js'), 'not in the first batch: it would push the first open over its size target');
  assert.ok(/^\s*'api\.js',\s*'outbox\.js'/.test(later), 'api.js then outbox.js open the later files');
});

test('no em dashes, and the page never builds HTML from saved text', () => {
  const src = rd('public/app/js/outbox.js');
  assert.ok(!src.includes('—'));
  assert.ok(!/innerHTML\s*=[^;]*(\.b\b|\.msg|failed)/.test(src), 'saved text never goes into innerHTML');
});
