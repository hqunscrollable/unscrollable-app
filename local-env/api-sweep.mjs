// An automatic API check. It finds every route in src/worker.js, then calls each one as each kind of visitor and with bad bodies,
// and reports anything that looks wrong: a 500, a stranger getting in, a client or contractor reaching a founders-only door, a leaked stack trace.
//   UNS_BASE=http://localhost:8860 node local-env/api-sweep.mjs
// Local only. It never signs anyone in with a password more than once per person, so it does not lock accounts. Writes api-sweep-report.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { login, call, B } from '../test/helpers.mjs';

if (!/localhost|127\.0\.0\.1/.test(B)) { console.error('Refusing to sweep anything but a local server.'); process.exit(1); }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.UNS_ENV_DIR || 'E:\\uns-local-env';
const src = readFileSync(join(root, 'src', 'worker.js'), 'utf8');

// ---- every path the worker answers
const paths = new Set();
for (const m of src.matchAll(/api === '(\/[^']*)'/g)) paths.add(m[1]);
for (const m of src.matchAll(/api\.match\(\/\^(\\\/[^$]*)\$\/\)/g)) paths.add(m[1].replace(/\\\//g, '/').replace(/\((?:\[\^\/\]\+|\[\\w\]\+|\\w\+|[^)]*)\)/g, 'x_1'));
paths.delete('/me'); paths.add('/me');
const list = [...paths].filter((p) => !/\(/.test(p) && p.startsWith('/'));
const PUBLIC = /^\/(login|logout|reset|forgot|google\/|linkedin\/(callback|signin|2fa)|door|review\/|dev$|settings\/|flags\/)/;   // reachable without a founder sign-in by design

// ---- the visitors
const pw = 'test-pass-123456';
const who = {};
who.stranger = ''; who.fake = 'uns_app=' + 'c'.repeat(64);
who.founder = (await login('tabish')).cookie; who.contractor = (await login('contractor1')).cookie;
let cam = ''; try { cam = (await login('cam', pw)).cookie; } catch { /* no client sign-in */ }
who.client = cam;
const tk = async (write) => (await call(who.founder, 'POST', '/admin/claude-token', { minutes: 30, write })).j.token;
const readTok = await tk(false); const writeTok = await tk(true);
const bearer = (t) => ({ authorization: 'Bearer ' + t });

const findings = [], seen = { calls: 0 };
const note = (sev, what, req, res) => findings.push({ sev, what, req, res });
const bodies = [undefined, {}, null, [], 'text', 12, true, { a: 'x'.repeat(5000) }, { name: "'; DROP TABLE users; --", title: '<img src=x onerror=alert(1)>', id: '../../etc/passwd' }];
const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const SKIP = /^\/(logout|admin\/claude-token|admin\/revoke|2fa\/|password)/;   // these would end the sweep's own sessions: they are tested by hand, not swept

async function hit(actor, cookie, extra, method, path, body, raw) {
  seen.calls++;
  let r; try { r = await call(cookie, method, path, body, extra, raw); } catch (e) { return { s: 0, err: String(e).slice(0, 100) }; }
  return r;
}
const leaks = (r) => { const t = JSON.stringify(r.j || ''); return /SQLITE_|D1_ERROR|\bat [A-Za-z_.]+ \(|node_modules|Traceback|\\n    at /.test(t); };

for (const path of list) {
  if (SKIP.test(path)) continue;
  for (const method of methods) {
    const isPublic = PUBLIC.test(path);
    // visitors with an empty body
    for (const [actor, cookie, extra] of [['stranger', who.stranger, {}], ['fake session', who.fake, {}], ['contractor', who.contractor, {}], ['client', who.client, {}], ['claude read token', '', bearer(readTok)], ['claude write token', '', bearer(writeTok)]]) {
      if (actor === 'client' && !cookie) continue;
      const r = await hit(actor, cookie, extra, method, path, method === 'GET' ? undefined : {});
      if (r.s >= 500 || r.s === 0) note('high', actor + ' got ' + (r.s || r.err), { method, path }, r.j);
      else if (leaks(r)) note('high', actor + ' response leaks internals', { method, path }, r.j);
      else if (!isPublic && r.s >= 200 && r.s < 300 && (actor === 'stranger' || actor === 'fake session')) note('critical', actor + ' got ' + r.s + ' on a non-public route', { method, path }, r.j);
      else if (!isPublic && r.s >= 200 && r.s < 300 && actor === 'client' && !/^\/(door|me|logout|google|linkedin|password)/.test(path)) note('high', 'a client got ' + r.s + ' on a founders route', { method, path }, r.j);
      else if (!isPublic && r.s >= 200 && r.s < 300 && actor === 'contractor' && method !== 'GET') note('check', 'a contractor got ' + r.s + ' on a write route (is that meant?)', { method, path }, r.j);
      else if (!isPublic && r.s >= 200 && r.s < 300 && actor === 'claude read token' && method !== 'GET') note('high', 'a READ-ONLY Claude token got ' + r.s + ' on a write', { method, path }, r.j);
    }
    // bad bodies as a founder (must be a clean 4xx, never a 500)
    if (method !== 'GET') for (const b of bodies) {
      const raw = b === undefined ? undefined : undefined;
      const r = await hit('founder', who.founder, {}, method, path, b, raw);
      if (r.s >= 500 || r.s === 0) note('high', 'founder with body ' + JSON.stringify(b === undefined ? 'none' : b).slice(0, 60) + ' got ' + (r.s || r.err), { method, path }, r.j);
      else if (leaks(r)) note('high', 'bad body leaks internals', { method, path, body: JSON.stringify(b).slice(0, 60) }, r.j);
    }
    // a huge and a broken body
    if (method !== 'GET') {
      let r = await hit('founder', who.founder, {}, method, path, undefined, 'x'.repeat(200000));
      if (r.s >= 500 || r.s === 0) note('high', 'a 200 KB body got ' + (r.s || r.err), { method, path }, r.j);
      r = await hit('founder', who.founder, {}, method, path, undefined, '{"a":');
      if (r.s >= 500 || r.s === 0) note('high', 'broken JSON got ' + (r.s || r.err), { method, path }, r.j);
    }
  }
  // the guards every write needs: no x-uns header, a foreign origin
  for (const [what, extra] of [['no x-uns header', { 'x-uns': null }], ['a foreign origin', { origin: 'https://evil.example' }]]) {
    const r = await hit('founder', who.founder, extra, 'POST', path, {});
    if (!PUBLIC.test(path) && r.s >= 200 && r.s < 300) note('critical', what + ' still got ' + r.s + ' on a write', { method: 'POST', path }, r.j);
  }
}
await call(who.founder, 'POST', '/admin/claude-token/revoke');

const by = (s) => findings.filter((f) => f.sev === s);
const seenKeys = new Set(); const uniq = findings.filter((f) => { const k = f.sev + f.what + f.req.method + f.req.path; if (seenKeys.has(k)) return false; seenKeys.add(k); return true; });
writeFileSync(join(OUT, 'api-sweep-report.json'), JSON.stringify({ at: new Date().toISOString(), routes: list.length, calls: seen.calls, findings: uniq }, null, 2));
console.log('API sweep: ' + list.length + ' routes, ' + seen.calls + ' calls.');
for (const sev of ['critical', 'high', 'check']) {
  const f = uniq.filter((x) => x.sev === sev);
  console.log('\n' + sev.toUpperCase() + ': ' + f.length);
  for (const x of f.slice(0, 40)) console.log('  ' + x.req.method + ' ' + x.req.path + '  ' + x.what + '  ' + JSON.stringify(x.res || '').slice(0, 110));
}
console.log('\nFull report: ' + join(OUT, 'api-sweep-report.json'));
process.exitCode = by('critical').length || by('high').length ? 1 : 0;
