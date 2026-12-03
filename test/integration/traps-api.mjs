// 1.9.23 Trap layer against the local server: fake content only, every hit logged, one alert per address per hour,
// the 14-day clean-up, and the security pass (real data through a trap, alert flood, injection through path and user agent).
import { B, ok, done, sql, sqlRows } from '../helpers.mjs';
import { FAKE_CLIENT_SECRET } from '../fake-linkedin.mjs';
import { FAKE_G_SECRET } from '../fake-google.mjs';

const get = (path, h = {}, method = 'GET', body) => fetch(B + path, { method, headers: h, body, redirect: 'manual' });
const ipN = (n) => '198.51.100.' + n;   // TEST-NET-2 addresses, never a real visitor
const hitsOf = (ip) => sqlRows("SELECT * FROM trap_hits WHERE ip = '" + ip + "' ORDER BY id");
const settle = () => new Promise(r => setTimeout(r, 700));
async function waitRows(ip, n) { for (let i = 0; i < 25; i++) { const rows = hitsOf(ip); if (rows.length >= n) return rows; await settle(); } return hitsOf(ip); }

// --- 1. every trap answers with fake content
const traps = [
  ['/.env', /CANARY_PLACEHOLDER_4_ID/], ['/.env.bak', /CANARY_PLACEHOLDER_4_ID/], ['/.env.backup', /CANARY_PLACEHOLDER_4_ID/],
  ['/.git/config', /\[remote "origin"\]/], ['/wp-login.php', /<form[^>]*wp-login\.php/], ['/wp-admin/', null], ['/wp-admin/install.php', null],
  ['/phpmyadmin/', /phpMyAdmin/], ['/phpMyAdmin/index.php', /phpMyAdmin/], ['/admin.php', /<form/], ['/config/aws_credentials', /aws_access_key_id = CANARY_PLACEHOLDER_5_ID/],
  ['/server-status', /Apache Server Status/], ['/backup.sql', /CREATE TABLE/]
];
let i = 10;
for (const [p, want] of traps) {
  const r = await get(p, { 'cf-connecting-ip': ipN(i++), 'user-agent': 'trap-test' });
  const t = await r.text();
  ok(p + ' answers (' + r.status + ')', r.status === 200 || r.status === 302, r.status);
  if (want) ok(p + ' looks like the real thing', want.test(t), t.slice(0, 120));
  if (r.status === 302) ok(p + ' sends the visitor to the fake login', /\/wp-login\.php/.test(r.headers.get('location') || ''), r.headers.get('location'));
  ok(p + ' never holds a real setting of this server', !t.includes(FAKE_CLIENT_SECRET) && !t.includes(FAKE_G_SECRET) && !/TOTP_KEY|LINKEDIN_CLIENT|RESEND|SMTP_PASS/.test(t));
  ok(p + ' has no script and is not stored', !/<script/i.test(t) && r.headers.get('cache-control') === 'no-store' && /noindex/.test(r.headers.get('x-robots-tag') || ''));
}

// --- 2. real routes did not change
const real = [['/app/login.html', 200], ['/app', 302], ['/app/api/me', 401], ['/privacy', 200], ['/nothing-here', 404], ['/app/.env', 302], ['/.env.local', 404], ['/.git/HEAD', 404]];
for (const [p, s] of real) {
  const r = await get(p); const t = await r.text();
  ok('real route ' + p + ' still answers ' + s, r.status === s, r.status);
  ok('real route ' + p + ' has no trap content', !/CANARY_PLACEHOLDER/.test(t));
}
await settle();
ok('real routes leave no trap log', sqlRows("SELECT COUNT(*) AS n FROM trap_hits WHERE path IN ('/app/login.html','/app','/privacy','/nothing-here','/app/.env','/.env.local')")[0].n === 0);

// --- 3. a hit is logged with the five fields
let rows = await waitRows(ipN(10), 1);
ok('a hit on /.env is logged', rows.length === 1 && rows[0].path === '/.env' && rows[0].user_agent === 'trap-test' && /^\d{4}-\d\d-\d\dT/.test(rows[0].ts), rows);
ok('the hit was alerted (or tried: no mail service in tests)', rows[0] && rows[0].alerted > 0, rows[0]);

// the 13 alerts above move out of the hour (still inside the day), so the hourly ceiling below starts fresh
sql("UPDATE trap_hits SET ts = '" + new Date(Date.now() - 2 * 3600e3).toISOString() + "'");

// --- 4. one alert per address per hour, even for many hits and parallel hits
const A = ipN(50);
await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(() => get('/wp-login.php', { 'cf-connecting-ip': A })));
for (const p of ['/.env', '/backup.sql']) await get(p, { 'cf-connecting-ip': A });
rows = await waitRows(A, 10);
ok('ten hits from one address are all logged', rows.length === 10, rows.length);
ok('ten hits (eight at once) give one alert', rows.filter(r => r.alerted > 0).length === 1, rows.map(r => r.alerted));
const Bip = ipN(51);
await get('/.env', { 'cf-connecting-ip': Bip }); rows = await waitRows(Bip, 1);
ok('another address gets its own alert', rows.length === 1 && rows[0].alerted > 0, rows);
sql("UPDATE trap_hits SET ts = '" + new Date(Date.now() - 2 * 3600e3).toISOString() + "' WHERE ip = '" + A + "'");
await get('/.env', { 'cf-connecting-ip': A }); rows = await waitRows(A, 11);
ok('after an hour the same address alerts again', rows.length === 11 && rows[10].alerted > 0, rows.map(r => r.alerted));

// --- 5. flood: the log has a ceiling per address, and the trap keeps answering
const F = ipN(60);
for (let k = 0; k < 9; k++) await Promise.all(Array.from({ length: 8 }, () => get('/.env', { 'cf-connecting-ip': F })));
const fr = await get('/.env', { 'cf-connecting-ip': F });
ok('the trap still answers during a flood', fr.status === 200 && /CANARY_PLACEHOLDER_4_ID/.test(await fr.text()));
await settle(); await settle();
rows = hitsOf(F);
ok('73 hits from one address log at most 60 rows', rows.length <= 60 && rows.length >= 50, rows.length);
ok('the flood sent one alert', rows.filter(r => r.alerted > 0).length === 1);
// many addresses at once: alerts stop at the hourly ceiling for everyone
sql("UPDATE trap_hits SET alerted = 1 WHERE id IN (SELECT id FROM trap_hits ORDER BY id LIMIT 20)");
sql("UPDATE trap_hits SET ts = '" + new Date().toISOString() + "' WHERE id IN (SELECT id FROM trap_hits ORDER BY id LIMIT 20)");
const G = ipN(70);
await get('/.env', { 'cf-connecting-ip': G }); rows = await waitRows(G, 1);
ok('after 10 alerts in an hour a new address is logged but not mailed', rows.length === 1 && rows[0].alerted === 0, rows);
sql("UPDATE trap_hits SET ts = '" + new Date(Date.now() - 2 * 3600e3).toISOString() + "' WHERE ip <> '" + G + "'");
// and at most 40 alerts in 24 hours, so a slow scan cannot eat the mail quota that password reset needs
sql("INSERT INTO trap_hits(ts, path, ip, user_agent, country, alerted) SELECT '" + new Date(Date.now() - 3 * 3600e3).toISOString() + "', '/.env', 'day-cap', '', NULL, 1 FROM trap_hits LIMIT 40");
const D2 = ipN(71);
await get('/.env', { 'cf-connecting-ip': D2 }); rows = await waitRows(D2, 1);
ok('after 40 alerts in a day a new address is logged but not mailed', rows.length === 1 && rows[0].alerted === 0, rows);
sql("UPDATE trap_hits SET ts = '" + new Date(Date.now() - 30 * 3600e3).toISOString() + "' WHERE alerted > 0");

// --- 6. injection through the path and the user agent
const X = ipN(80);
const evilUa = 'Mozilla <img src=x onerror=alert(1)> \'; DROP TABLE users; -- ' + 'x'.repeat(5000);
await get('/wp-admin/%3Cscript%3Ealert(1)%3C%2Fscript%3E%0d%0aBcc:%20evil@example.com', { 'cf-connecting-ip': X, 'user-agent': evilUa });
rows = await waitRows(X, 1);
ok('HTML in the path and user agent is stored as plain text, cut short', rows.length === 1 && rows[0].user_agent.length === 300 && rows[0].user_agent.startsWith('Mozilla <img'), rows[0] && rows[0].user_agent.length);
ok('no line break reaches the stored path', rows[0] && !/[\r\n]/.test(rows[0].path) && rows[0].path.length <= 200, rows[0]);
ok('the users table survived', sqlRows('SELECT COUNT(*) AS n FROM users')[0].n >= 5);
await get('/.env', { 'cf-connecting-ip': '1.2.3.4, 5.6.7.8', 'user-agent': '' });
await settle();
ok('a broken address header is logged as unknown', sqlRows("SELECT COUNT(*) AS n FROM trap_hits WHERE ip = 'unknown'")[0].n >= 1);

// --- 7. a password typed into the fake login is never kept
const P = ipN(90);
const pr = await get('/wp-login.php', { 'cf-connecting-ip': P, 'content-type': 'application/x-www-form-urlencoded' }, 'POST', 'log=admin&pwd=Sup3rS3cretTry');
const pt = await pr.text();
ok('a login try on the fake form gets the error page', pr.status === 200 && /incorrect/i.test(pt), pr.status);
rows = await waitRows(P, 1);
ok('the typed password is not stored anywhere in the row', rows.length === 1 && !JSON.stringify(rows).includes('Sup3rS3cretTry'));
for (const m of ['PUT', 'DELETE', 'OPTIONS']) { const r = await get('/.env', { 'cf-connecting-ip': P }, m); ok(m + ' on a trap never crashes', r.status < 500, r.status); }

// --- 8. the trap log is never readable through the app
for (const p of ['/app/api/trap_hits', '/app/api/admin/trap-hits', '/app/api/traps']) { const r = await get(p); ok(p + ' is not a way in', r.status === 401 || r.status === 404, r.status); }

// --- 9. the daily clean-up removes IP data older than 14 days
const OLD = ipN(99);
sql("INSERT INTO trap_hits(ts, path, ip, user_agent, country, alerted) VALUES ('" + new Date(Date.now() - 15 * 864e5).toISOString() + "', '/.env', '" + OLD + "', 'old', NULL, 0), ('" + new Date(Date.now() - 13 * 864e5).toISOString() + "', '/.env', '" + OLD + "', 'keep', NULL, 0)");
const c = await fetch(B + '/__scheduled?cron=' + encodeURIComponent('30 3 * * *'));
ok('the daily cron ran', c.status === 200, c.status);
rows = hitsOf(OLD);
ok('rows older than 14 days are gone, newer ones stay', rows.length === 1 && rows[0].user_agent === 'keep', rows);

done('trap layer');
