// site 1.0.0: the launch page and its email signup, against the local uns-site server (UNS_SITE).
// The security pass is in here too: methods, origin, content type, size, bad and injected input, doubles, bots, flooding.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ok, done } from '../helpers.mjs';

const S = process.env.UNS_SITE, STATE = process.env.UNS_SITE_STATE;
if (!S || !STATE) { ok('the launch site server is running (UNS_SITE)', false); done('launch site'); process.exit(1); }
const wr = join('node_modules', 'wrangler', 'bin', 'wrangler.js');
function rows(sql) {
  const r = spawnSync(process.execPath, [wr, 'd1', 'execute', 'uns-app', '--local', '--persist-to', STATE, '-c', 'site/wrangler.toml', '--json', '--command', sql], { encoding: 'utf8' });
  try { return JSON.parse(r.stdout)[0].results; } catch { return null; }
}
let n = 0;
const ip = () => '203.0.113.' + (++n);   // a fresh test address per check, so the per-address limit only bites where it is tested
async function signup(body, { origin = S, type = 'application/json', raw, from = ip(), method = 'POST' } = {}) {
  const h = { 'cf-connecting-ip': from };
  if (type) h['content-type'] = type;
  if (origin) h.origin = origin;
  const r = await fetch(S + '/launch/signup', { method, headers: h, body: raw !== undefined ? raw : JSON.stringify(body) });
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { /* not json */ }
  return { s: r.status, j, text };
}

// ---- the page ----
let r = await fetch(S + '/', { redirect: 'manual' }); const html = await r.text();
ok('the page opens at the root', r.status === 200, r.status);
ok('it is an HTML page', /text\/html/.test(r.headers.get('content-type') || ''), r.headers.get('content-type'));
ok('it has its name and the launch date', /<title>Unscrollable: launching 20 December<\/title>/.test(html) && /Launching 20 December/.test(html));
ok('it has the countdown, the signup box and a privacy link', /id="clock"/.test(html) && /id="email"/.test(html) && /href="\/privacy"/.test(html));
// site 1.1.0: the hook loader
ok('it has the hook loader, announced as loading', /id="ld"[^>]*role="status"/.test(html) || /role="status"[^>]*id="ld"/.test(html), html.slice(0, 200));
ok('the page still has no inline script', !/<script(?![^>]*\bsrc=)[^>]*>/i.test(html));
{ const h = await fetch(S + '/launch/hookline.js'); const body = await h.text();
  ok('the loader logic is served as a script, under the page rules', h.status === 200 && /javascript/.test(h.headers.get('content-type') || '') && /script-src 'self'/.test(h.headers.get('content-security-policy') || '') && /export function frame/.test(body), h.status);
  const x = await fetch(S + '/launch/hookline.js.map'); ok('files next to it that are not on the list stay hidden', x.status === 404, x.status); }
ok('the hidden bot field is there and kept out of reach', /name="website"[^>]*tabindex="-1"/.test(html));
ok('works on a phone (viewport tag)', /<meta name="viewport" content="width=device-width, initial-scale=1">/.test(html));
ok('no inline scripts, only the page script file', !/<script(?![^>]*\bsrc=)[^>]*>/i.test(html) && /<script type="module" src="\/launch\/launch\.js"><\/script>/.test(html));
const csp = r.headers.get('content-security-policy') || '';
ok('security headers are set', r.headers.get('x-content-type-options') === 'nosniff' && /frame-ancestors 'none'/.test(csp) && /script-src 'self'/.test(csp) && !/unsafe-inline/.test(csp.match(/script-src[^;]*/)[0]) && r.headers.get('referrer-policy') === 'strict-origin-when-cross-origin');
ok('only Google Fonts loads from another site', [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].every(m => /^https:\/\/fonts\.(googleapis|gstatic)\.com(\/|$)/.test(m[1])));
r = await fetch(S + '/', { method: 'HEAD' }); ok('HEAD on the page works', r.status === 200, r.status);
r = await fetch(S + '/?x=<script>alert(1)</script>'); ok('a query string is never echoed into the page', !(await r.text()).includes('alert(1)'));

for (const [p, type] of [['/launch/launch.js', /javascript/], ['/launch/countdown.js', /javascript/], ['/launch/launch.css', /text\/css/]]) {
  r = await fetch(S + p); ok(p + ' is served', r.status === 200 && type.test(r.headers.get('content-type') || ''), r.status + ' ' + r.headers.get('content-type'));
}
r = await fetch(S + '/launch/countdown.js'); ok('the countdown has the launch moment', (await r.text()).includes("'2026-12-20T00:00:00+05:00'"));
for (const p of ['/launch/nope.js', '/launch/', '/launch', '/wrangler.toml', '/src/worker.js', '/robots.txt', '/a.php']) {
  r = await fetch(S + p, { redirect: 'manual' }); ok(p + ' is not found', r.status === 404, r.status);
}
// site 1.1.2: links with extras on them (LinkedIn and WhatsApp tags, a typed path) open the page, never the old parked page.
for (const q of ['/?utm_source=linkedin&utm_medium=social', '/?fbclid=abc123', '/?li_fat_id=x%20y', '/?']) {
  r = await fetch(S + q, { redirect: 'manual' }); const b = await r.text();
  ok(q + ' opens the launch page', r.status === 200 && /<title>Unscrollable: launching 20 December<\/title>/.test(b), r.status);
}
for (const p of ['/index.html', '/home', '/launch-list', '/Index', '/%3Cscript%3E', '/a/b/c?x=1']) {
  r = await fetch(S + p, { redirect: 'manual' });
  ok(p + ' sends you to the launch page', (r.status === 301 || r.status === 302) && r.headers.get('location') === '/', r.status + ' ' + r.headers.get('location'));
}
r = await fetch(S + '/privacy?utm_source=linkedin', { redirect: 'manual' });
ok('/privacy with tags goes to the privacy page, tags dropped', (r.status === 301 || r.status === 302) && r.headers.get('location') === '/privacy', r.status + ' ' + r.headers.get('location'));
r = await fetch(S + '//evil.example.com', { redirect: 'manual' });
ok('a double slash path never sends you to another site', r.status === 404 || r.headers.get('location') === '/', r.status + ' ' + r.headers.get('location'));
for (const m of ['POST', 'PUT', 'DELETE']) { r = await fetch(S + '/home', { method: m, redirect: 'manual' }); ok(m + ' on a made-up path is refused', r.status === 404 || r.status === 405, r.status); }
for (const m of ['POST', 'PUT', 'DELETE']) { r = await fetch(S + '/', { method: m }); ok(m + ' on the page is refused', r.status === 405, r.status); }
for (const m of ['GET', 'PUT', 'DELETE']) { r = await signup({ email: 'm@example.com' }, { method: m, ...(m === 'GET' ? { raw: null, type: null } : {}) }); ok(m + ' on the signup is refused', r.s === 405, r.s); }

// ---- signing up ----
rows("DELETE FROM launch_signups");
r = await signup({ email: '  Founder.Test@Example.COM ' });
ok('a real email is taken', r.s === 200 && r.j && r.j.ok === true, r);
ok('the answer does not repeat the email back', !/example/i.test(r.text));
let got = rows("SELECT email, ip_hash, created_at FROM launch_signups");
ok('it is kept once, trimmed and lower case', got && got.length === 1 && got[0].email === 'founder.test@example.com', got);
ok('the address is kept only as a hash', got && got[0].ip_hash && !got[0].ip_hash.includes('203.0.113') && /^[0-9a-f]{32}$/.test(got[0].ip_hash), got && got[0]);
const first = await signup({ email: 'founder.test@example.com' });
ok('signing up twice gives the same answer (no "already on the list" leak)', first.s === 200 && first.text === r.text, first);
got = rows("SELECT COUNT(*) AS n FROM launch_signups"); ok('and is still kept once', got && got[0].n === 1, got);
r = await Promise.all([1, 2, 3].map(() => signup({ email: 'double@example.com' })));
got = rows("SELECT COUNT(*) AS n FROM launch_signups WHERE email = 'double@example.com'");
ok('three at the same moment: all answered, kept once', r.every(x => x.s === 200) && got && got[0].n === 1, [r.map(x => x.s), got]);

// ---- bad input ----
for (const e of ['', 'nope', 'a@b', '<img src=x onerror=alert(1)>@x.com', 'a@example.com\r\nBcc: b@example.com', 'a@example.com,b@example.com', 'x'.repeat(300) + '@example.com']) {
  r = await signup({ email: e }); ok('refused: ' + JSON.stringify(e).slice(0, 40), r.s === 400 && r.j && /full email address/.test(r.j.error), r.s);
}
for (const b of [{ email: ['a@example.com'] }, { email: { x: 1 } }, { email: 5 }, {}, [], 'a@example.com', null]) {
  r = await signup(b); ok('refused body ' + JSON.stringify(b), r.s === 400, r.s);
}
r = await signup(null, { raw: '{"email":' }); ok('broken JSON is 400', r.s === 400, r.s);
r = await signup(null, { raw: '{"email":"' + 'a'.repeat(3000) + '@example.com"}' }); ok('a 3 KB body is 413', r.s === 413, r.s);
r = await signup(null, { raw: 'x'.repeat(150000) }); ok('a 150 KB body is 413', r.s === 413, r.s);
r = await signup({ email: 'ct@example.com' }, { type: 'text/plain' }); ok('a non-JSON content type is 415', r.s === 415, r.s);
r = await signup({ email: 'ct2@example.com' }, { type: null, raw: 'email=ct2@example.com' }); ok('a plain form post is refused', r.s === 415, r.s);
r = await signup({ email: 'o1@example.com' }, { origin: null }); ok('no origin is 403', r.s === 403, r.s);
r = await signup({ email: 'o2@example.com' }, { origin: 'https://evil.example' }); ok('a foreign origin is 403', r.s === 403, r.s);
r = await signup({ email: 'o3@example.com' }, { origin: 'null' }); ok('a "null" origin is 403', r.s === 403, r.s);
got = rows("SELECT COUNT(*) AS n FROM launch_signups WHERE email IN ('ct@example.com','ct2@example.com','o1@example.com','o2@example.com','o3@example.com') OR email LIKE '%img%' OR email LIKE '%bcc%'");
ok('none of the refused ones were kept', got && got[0].n === 0, got);

// ---- bots ----
r = await signup({ email: 'bot@example.com', website: 'http://spam.biz' });
ok('a filled hidden field gets the normal answer', r.s === 200 && r.j && r.j.ok === true, r);
got = rows("SELECT COUNT(*) AS n FROM launch_signups WHERE email = 'bot@example.com'"); ok('but the bot is not kept', got && got[0].n === 0, got);

// ---- flooding: 5 tries per address per 10 minutes ----
const flood = '198.51.100.7';
const codes = [];
for (let i = 0; i < 7; i++) codes.push((await signup({ email: 'flood' + i + '@example.com' }, { from: flood })).s);
ok('the first 5 tries from one address go through', codes.slice(0, 5).every(c => c === 200), codes);
ok('the 6th and 7th are told to wait', codes[5] === 429 && codes[6] === 429, codes);
r = await signup({ email: 'flood9@example.com' }, { from: flood }); ok('the wait message is plain', r.j && /Too many tries/.test(r.j.error), r.j);
got = rows("SELECT COUNT(*) AS n FROM launch_signups WHERE email LIKE 'flood%'"); ok('only the first 5 were kept', got && got[0].n === 5, got);
r = await signup({ email: 'bad-from-flood' }, { from: flood }); ok('bad input from a flooding address is also held back', r.s === 429, r.s);
r = await signup({ email: 'other@example.com' }, { from: '198.51.100.8' }); ok('another address is not affected', r.s === 200, r.s);

done('launch site');
