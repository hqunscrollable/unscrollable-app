// 1.9.23 Trap layer: fake scanner targets (/.env, /wp-login.php ...) that log the hit and alert HQ. Pure logic only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRAP_PATHS, trapFor, trapResponse, cleanIp, cleanUa, cleanPath, cleanCountry, hitRow, alertMail, ALERT_TO, KEEP_DAYS, IP_LOG_CAP, ALL_LOG_CAP, ALL_ALERT_CAP, DAY_ALERT_CAP } from '../../src/traps.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const rd = (p) => readFileSync(join(root, p), 'utf8');

test('every trap path from the brief is a trap', () => {
  const want = ['/.env', '/.env.bak', '/.env.backup', '/.git/config', '/wp-login.php', '/wp-admin', '/wp-admin/', '/wp-admin/install.php', '/phpmyadmin', '/phpmyadmin/index.php', '/phpMyAdmin/', '/admin.php', '/config/aws_credentials', '/server-status', '/backup.sql'];
  for (const p of want) assert.ok(trapFor(p), p + ' should be a trap');
  for (const p of TRAP_PATHS) assert.ok(trapFor(p.replace('*', 'x')), p);
});
test('encoded, doubled-slash and upper-case versions are still caught', () => {
  for (const p of ['/%2eenv', '//.env', '/.ENV', '/WP-LOGIN.PHP', '/.git/config/', '/config/aws_credentials/']) assert.ok(trapFor(p), p);
});
test('near misses are not traps', () => {
  for (const p of ['/', '/env', '/.envy', '/.env.local', '/.git', '/.git/HEAD', '/wp-login.phpx', '/wp-adminx', '/phpmyadminx', '/admin', '/config', '/config/aws', '/server-status-x', '/backup.sql.gz', '/launch', '/privacy', '', null, 5, '/%E0%A4%A']) assert.equal(trapFor(p), null, String(p));
});
test('no real route of the app or the site is a trap', () => {
  // Every app path the Worker answers, every file it serves, and the public site.
  const w = rd('src/worker.js');
  const real = new Set(['/', '/app', '/app/', '/privacy', '/launch', '/launch/', '/app/discord', '/app/login.html', '/app/index.html']);
  for (const m of w.matchAll(/api === '(\/[^']*)'/g)) real.add('/app/api' + m[1]);
  for (const m of w.matchAll(/'(\/app\/[^'\s]*)'/g)) real.add(m[1]);
  for (const m of w.matchAll(/api\.startsWith\('(\/[^']*)'\)/g)) real.add('/app/api' + m[1] + 'x');
  const walk = (dir, base) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p, base + '/' + f); else real.add(base + '/' + f); } };
  walk(join(root, 'public'), ''); walk(join(root, 'site', 'public'), '');
  assert.ok(real.size > 100, 'found ' + real.size + ' real paths');
  for (const p of real) assert.equal(trapFor(p), null, p + ' is a real route and must not be a trap');
});
test('wrangler.toml: the old routes are unchanged and every trap has a route', () => {
  const t = rd('wrangler.toml');
  const pats = [...t.matchAll(/pattern = "unscrollable\.studio([^"]*)"/g)].map(m => m[1]);
  assert.ok(pats.includes('/app*') && pats.includes('/privacy'), 'the app and privacy routes are still there');
  const re = (p) => new RegExp('^' + p.replace(/[.?+^$()[\]{}|\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  for (const p of TRAP_PATHS) assert.ok(pats.some(x => re(x).test(p.replace('*', 'x'))), p + ' has no route');
  const site = [...rd('site/wrangler.toml').matchAll(/pattern = "unscrollable\.studio([^"]*)"/g)].map(m => m[1]);
  for (const x of pats.filter(x => x !== '/app*' && x !== '/privacy')) {
    for (const p of ['/', '/launch', '/launch/x', '/app', '/app/x', '/privacy', ...site]) assert.ok(!re(x).test(p), x + ' would take ' + p);
  }
  assert.match(t, /run_worker_first = \["\/app\/\*", "\/app",/);
});
test('responses are fake: placeholders only, never a real setting', () => {
  const env = { TOTP_KEY: 'REAL_TOTP_abc', LINKEDIN_CLIENT_SECRET: 'REAL_LI_secret', RESEND_API_KEY: 're_REAL', DB: {}, SMTP_PASS: 'REAL_smtp' };
  const names = new Set(TRAP_PATHS.map(p => trapFor(p.replace('*', 'x'))));
  for (const n of names) {
    const r = trapResponse(n, env);
    assert.ok(r.status >= 200 && r.status < 400, n);
    assert.ok(!/REAL/.test(r.body + JSON.stringify(r.headers)), n + ' leaked a setting');
    assert.ok(!/<script/i.test(r.body), n + ' has a script');
  }
  assert.match(trapResponse('env', env).body, /CANARY_PLACEHOLDER_4_ID/);
  assert.match(trapResponse('aws', env).body, /aws_access_key_id = CANARY_PLACEHOLDER_5_ID/);
});
test('canary values come from their own settings, and only safe-looking ones', () => {
  const good = { TRAP_CANARY_ENV_ID: 'AKIAEXAMPLE123', TRAP_CANARY_ENV_SECRET: 'abc/def+ghi=', TRAP_CANARY_AWS_ID: 'AKIAOTHER', TRAP_CANARY_AWS_SECRET: 'xyz' };
  assert.match(trapResponse('env', good).body, /AWS_ACCESS_KEY_ID=AKIAEXAMPLE123/);
  assert.match(trapResponse('aws', good).body, /aws_access_key_id = AKIAOTHER/);
  const evil = { TRAP_CANARY_ENV_ID: 'x\nINJECT=1', TRAP_CANARY_AWS_ID: '<b>hi</b>' };
  assert.match(trapResponse('env', evil).body, /CANARY_PLACEHOLDER_4_ID/);
  assert.ok(!/INJECT/.test(trapResponse('env', evil).body));
  assert.match(trapResponse('aws', evil).body, /CANARY_PLACEHOLDER_5_ID/);
});
test('cleaners: one short line of safe text', () => {
  assert.equal(cleanIp('203.0.113.9'), '203.0.113.9');
  assert.equal(cleanIp('2001:db8::1'), '2001:db8::1');
  for (const x of ['', null, '1.2.3.4\n', '<b>', 'x'.repeat(60), '1.2.3.4; DROP TABLE']) assert.equal(cleanIp(x), 'unknown', String(x));
  assert.equal(cleanUa('curl/8.0\r\nBcc: evil@example.com\u0000\u202e'), 'curl/8.0 Bcc: evil@example.com');
  assert.equal(cleanUa('x'.repeat(5000)).length, 300);
  assert.equal(cleanUa(null), '');
  assert.equal(cleanPath('/.env?x=1'), '/.env');
  assert.equal(cleanPath('/wp-admin/' + 'a'.repeat(1000)).length, 200);
  assert.ok(!/[\r\n]/.test(cleanPath('/wp-admin/%0d%0aX')));
  assert.equal(cleanCountry('PK'), 'PK');
  for (const x of ['pk', 'PAK', '', null, 'T1x']) assert.equal(cleanCountry(x), null, String(x));
});
test('hitRow: the five columns, cleaned', () => {
  const r = hitRow({ path: '/.env', ip: '203.0.113.9', ua: 'a\nb', country: 'DE' }, '2026-12-03T10:00:00.000Z');
  assert.deepEqual(r, { ts: '2026-12-03T10:00:00.000Z', path: '/.env', ip: '203.0.113.9', user_agent: 'a b', country: 'DE' });
});
test('alertMail: fixed subject, injected text stays one labelled line', () => {
  const hit = hitRow({ path: '/wp-admin/<script>alert(1)</script>', ip: '203.0.113.9', ua: 'Mozilla\r\nSubject: pwned\r\n\r\nClick http://evil.example', country: 'US' }, '2026-12-03T10:00:00.000Z');
  const m = alertMail(hit, 'wp-admin');
  assert.equal(m.to, ALERT_TO);
  assert.equal(ALERT_TO, 'hq.unscrollable@gmail.com');
  assert.equal(m.subject, 'UNS trap hit: wp-admin');
  const lines = m.text.split('\n');
  const ua = lines.find(l => l.startsWith('User agent: '));
  assert.ok(ua.includes('Subject: pwned') && !lines.some(l => l.startsWith('Subject:')), 'the user agent cannot start its own line');
  assert.ok(m.text.includes('203.0.113.9') && m.text.includes('SECURITY_RUNBOOK'));
  assert.equal(alertMail(hit, 'not-a-trap\nBcc: x').subject, 'UNS trap hit: unknown');
});
test('limits are sane', () => {
  assert.equal(KEEP_DAYS, 14);
  assert.ok(IP_LOG_CAP >= 10 && IP_LOG_CAP <= 200);
  assert.ok(ALL_LOG_CAP >= 200 && ALL_LOG_CAP <= 1000);
  assert.ok(ALL_ALERT_CAP <= 10 && DAY_ALERT_CAP <= 50, 'alerts must not eat the Resend daily quota that password reset mail needs');
});
test('migration 0031 makes trap_hits and does not touch older files', () => {
  const m = rd('migrations/0031_trap_hits.sql');
  assert.match(m, /CREATE TABLE IF NOT EXISTS trap_hits/);
  for (const c of ['ts', 'path', 'ip', 'user_agent', 'country', 'alerted']) assert.match(m, new RegExp('\\b' + c + '\\b'));
  assert.ok(!/DROP|ALTER TABLE (?!trap_hits)/i.test(m));
});
