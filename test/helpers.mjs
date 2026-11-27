// Shared by the integration tests. Plain Node, talks to the local server only (UNS_BASE).
export const B = process.env.UNS_BASE || 'http://localhost:8787';
export const PW = 'test-pass-123456';
let fails = 0;
export const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + (x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x)))); if (!c) { fails++; process.exitCode = 1; } };
export const done = (what) => console.log(fails ? '\n' + fails + ' check(s) failed in ' + what : '\nAll ' + what + ' checks passed');
export async function login(id, pw = PW) {
  const r = await fetch(B + '/app/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: JSON.stringify({ login_id: id, password: pw }) });
  const cookie = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie') || '']).map(c => c.split(';')[0]).join('; ');
  return { status: r.status, cookie };
}
// call(cookie, method, path, body, extraHeaders, raw). A header set to null is left out. raw: send this string as the body as it is.
export async function call(cookie, method, path, body, extra = {}, raw) {
  const h = { 'content-type': 'application/json', 'x-uns': '1', cookie, ...extra };
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  const r = await fetch(B + '/app/api' + path, { method, headers: h, body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch { /* empty body */ }
  return { s: r.status, j, h: r.headers };
}
export const day = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// The standard attack list, run against any founders-only write endpoint.
//   readPath: a GET that lists things.  writePath: the POST that creates one.  sample: a valid body.  idOf(json): the new id.  delPath(id): how to remove it again.
export async function battery(name, { readPath, writePath, sample, idOf = (j) => j && j.id, delPath }) {
  const tab = (await login('tabish')).cookie, con = await login('contractor1');
  const clean = async (r) => { const id = idOf(r.j); if (r.s === 200 && id && delPath) await call(tab, 'DELETE', delPath(id)); };
  let r;
  for (const [m, p, b] of [['GET', readPath], ['POST', writePath, sample]]) {
    r = await call('', m, p, b); ok(name + ': signed out ' + m + ' is 401', r.s === 401, r.s);
    r = await call('uns_app=' + 'c'.repeat(64), m, p, b); ok(name + ': made-up session ' + m + ' is 401', r.s === 401, r.s);
    r = await call(con.cookie, m, p, b); ok(name + ': contractor role ' + m + ' is 403', r.s === 403, r.s);
  }
  const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
  for (const [m, p, b] of [['GET', readPath], ['POST', writePath, sample], ['DELETE', writePath + '/x_1']]) {
    r = await call('', m, p, b, { authorization: 'Bearer ' + tk }); ok(name + ': Claude token ' + m + ' is 403', r.s === 403, r.s);
  }
  await call(tab, 'POST', '/admin/claude-token/revoke');
  r = await call(tab, 'POST', writePath, sample, { 'x-uns': null }); ok(name + ': no x-uns header is 403', r.s === 403, r.s);
  r = await call(tab, 'POST', writePath, sample, { origin: 'https://evil.example' }); ok(name + ': foreign origin is 403', r.s === 403, r.s);
  r = await call(tab, 'POST', writePath, undefined, {}, 'x'.repeat(150000)); ok(name + ': 150 KB body is 413', r.s === 413, r.s);
  r = await call(tab, 'POST', writePath, undefined, {}, '{bad json'); ok(name + ': broken JSON is 400', r.s === 400, r.s);
  for (const body of ['null', '[]', '"text"', '12', 'true']) { r = await call(tab, 'POST', writePath, undefined, {}, body); ok(name + ': body ' + body + ' is 400, not a crash', r.s === 400, r.s); }
  for (const k of Object.keys(sample)) for (const v of [123, ['a'], { a: 1 }, true, null, 'x'.repeat(5000)]) {
    r = await call(tab, 'POST', writePath, { ...sample, [k]: v });
    ok(name + ': ' + k + ' = ' + JSON.stringify(v).slice(0, 14) + ' gives 200 or 400, never 500', r.s === 200 || r.s === 400, r.s);
    await clean(r);
  }
  r = await call(tab, 'POST', writePath, sample); const id = idOf(r.j); ok(name + ': the sample body is accepted', r.s === 200 && !!id, r);
  if (id && delPath) {
    const many = await Promise.all([1, 2, 3, 4, 5].map(() => call(tab, 'DELETE', delPath(id))));
    ok(name + ': five parallel deletes: no 500, at least one 200', many.every(x => x.s === 200 || x.s === 404 || x.s === 409) && many.some(x => x.s === 200), many.map(x => x.s));
  }
  return tab;
}

// Run one SQL statement on the throw-away test database (only when started by test/run.mjs). Used to age a link past its 24 hours without waiting.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export function sql(query) {
  if (!process.env.UNS_STATE) throw new Error('sql() needs the test runner (UNS_STATE)');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const r = spawnSync(process.execPath, [root + 'node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'uns-app', '--local', '--persist-to', process.env.UNS_STATE, '--command', query], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('sql failed: ' + r.stderr + r.stdout);
  return r.stdout;
}
// The same, returning the rows (1.9.4).
export function sqlRows(query) {
  if (!process.env.UNS_STATE) throw new Error('sqlRows() needs the test runner (UNS_STATE)');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const r = spawnSync(process.execPath, [root + 'node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'uns-app', '--local', '--persist-to', process.env.UNS_STATE, '--json', '--command', query], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('sql failed: ' + r.stderr + r.stdout);
  return JSON.parse(r.stdout)[0].results;
}
