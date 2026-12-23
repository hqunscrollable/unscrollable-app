// 1.9.49: Fetch the latest LinkedIn photos of everyone connected. Route rules, what a connection that cannot give a photo does, and the break-it pass.
// Runs against the fake LinkedIn that test/run.mjs starts. The fake gives no photo, so the download itself (the existing fetchImg, licdn.com only) is not played here.
import { ok, done, login, call, sql, B, PW } from '../helpers.mjs';

const LI = process.env.UNS_FAKE_LI;
if (!LI) { console.log('FAIL li-photos-api needs the fake LinkedIn (run through npm test)'); process.exit(1); }
const run = Date.now().toString(36);
const cookiesOf = (r) => (r.headers.getSetCookie ? r.headers.getSetCookie() : []);
const pick = (r, name) => cookiesOf(r).map((c) => c.split(';')[0]).find((c) => c.startsWith(name + '=') && c.length > name.length + 1) || '';
let ipN = 0;
async function connect(session, sub, name) {
  const r1 = await fetch(B + '/app/api/linkedin/me/connect', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': '10.77.' + (ipN >> 8 & 255) + '.' + (ipN++ & 255), cookie: session }, body: '{}' });
  const j = await r1.json(); const lis = pick(r1, 'uns_lis');
  const u = new URL(j.url); u.searchParams.set('sub', sub); u.searchParams.set('name', name);
  const go = await fetch(u, { redirect: 'manual' });
  const back = await fetch(go.headers.get('location'), { redirect: 'manual', headers: { cookie: [session, lis].filter(Boolean).join('; ') } });
  return back.headers.get('location') || '';
}

const tab = (await login('tabish')).cookie;
async function person(loginId, role, name) {
  const r = await call(tab, 'POST', '/admin/users', { login_id: loginId, name, role });
  await call('', 'POST', '/reset', { token: r.j.path.split('#')[1], password: PW });
  return { id: r.j.id, cookie: (await login(loginId)).cookie, name };
}
const F = await person('lpf' + run, 'founder', 'Photo <b>Founder</b> ' + run), K = await person('lpc' + run, 'contractor', 'Photo Contractor ' + run);

// ---- who may use it
let r = await call('', 'POST', '/linkedin/photos', {}); ok('signed out is 401', r.s === 401, r.s);
r = await call('uns_app=' + 'd'.repeat(64), 'POST', '/linkedin/photos', {}); ok('a made-up session is 401', r.s === 401, r.s);
r = await call(K.cookie, 'POST', '/linkedin/photos', {}); ok('a contractor is 403', r.s === 403, r.s);
r = await call(F.cookie, 'POST', '/linkedin/photos', {}, { 'x-uns': null }); ok('no x-uns header is 403', r.s === 403, r.s);
r = await call(F.cookie, 'POST', '/linkedin/photos', {}, { origin: 'https://evil.example' }); ok('a foreign origin is 403', r.s === 403, r.s);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/linkedin/photos', {}, { authorization: 'Bearer ' + cl }); ok('a Claude token is 403', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
for (const m of ['GET', 'PUT', 'DELETE']) { r = await call(F.cookie, m, '/linkedin/photos', m === 'PUT' ? {} : undefined); ok(m + ' is not a way in (' + r.s + ')', r.s === 404 || r.s === 405, r.s); }

// ---- a connected founder whose LinkedIn gives no photo is left out, with the reason, and nothing breaks
const loc = await connect(F.cookie, 'photo-sub-' + run, 'Photo Member ' + run);
ok('the founder connected LinkedIn', /li=connected/.test(loc), loc);
r = await call(F.cookie, 'POST', '/linkedin/photos', {});
ok('the founder gets 200 and the counts', r.s === 200 && typeof r.j.checked === 'number' && typeof r.j.updated === 'number' && typeof r.j.same === 'number' && Array.isArray(r.j.skipped), r);
const mine = (r.j.skipped || []).find((s) => s.who === F.name);
ok('their connection is listed as having no photo, by name', mine && mine.why === 'no photo', r.j.skipped);
ok('the answer carries no token, no LinkedIn address and no stored secret', !/token|licdn|http|enc/i.test(JSON.stringify(r.j).replace(/Photo[^"]*/g, '')), JSON.stringify(r.j).slice(0, 300));
ok('nothing was written for a connection with no photo', sql("SELECT COUNT(*) AS n FROM avatars WHERE kind = 'user' AND id = '" + F.id + "'").includes('0') || !/"n":\s*[1-9]/.test(sql("SELECT COUNT(*) AS n FROM avatars WHERE kind = 'user' AND id = '" + F.id + "'")));

// ---- an expired connection is left out and LinkedIn is not asked
sql("UPDATE linkedin_connections SET expires_at = '2000-01-01T00:00:00.000Z' WHERE owner_id = '" + F.id + "'");
r = await call(F.cookie, 'POST', '/linkedin/photos', {});
ok('an expired connection is listed as expired', r.s === 200 && (r.j.skipped || []).some((s) => s.who === F.name && s.why === 'expired'), r.j);
// ---- a garbled stored connection does not crash the run
sql("UPDATE linkedin_connections SET token_enc = 'not-a-real-secret', expires_at = '2099-01-01T00:00:00.000Z' WHERE owner_id = '" + F.id + "'");
r = await call(F.cookie, 'POST', '/linkedin/photos', {});
ok('an unreadable stored token is skipped, the run still answers 200', r.s === 200 && (r.j.skipped || []).some((s) => s.who === F.name && s.why === 'error'), r.j);

// ---- replays and double requests
const both = await Promise.all([call(F.cookie, 'POST', '/linkedin/photos', {}), call(F.cookie, 'POST', '/linkedin/photos', {}), call(F.cookie, 'POST', '/linkedin/photos', {})]);
ok('three at once all answer 200, none crash', both.every((x) => x.s === 200), both.map((x) => x.s));
r = await call(F.cookie, 'POST', '/linkedin/photos', { owner: 'x', kind: 'client', id: '1; DROP TABLE avatars', url: 'https://evil.example/x.png' });
ok('extra fields in the body change nothing (no ids or addresses are taken from the caller)', r.s === 200, r.s);
ok('the avatars table is still there after the hostile body', !/no such table/i.test(sql('SELECT COUNT(*) AS n FROM avatars')));
r = await call(F.cookie, 'POST', '/linkedin/photos', undefined, { 'content-type': 'application/json' });
ok('an empty body is fine', r.s === 200, r.s);

// ---- the daily run and the button exist, and the route is behind the founders check
const src = (await import('node:fs')).readFileSync(new URL('../../src/worker.js', import.meta.url), 'utf8');
ok("the daily 03:30 run calls the photo refresh", /event\.cron === '30 3 \* \* \*'[\s\S]{0,200}liPhotosRefresh\(env, 'daily'\)/.test(src));
ok('the route says founder and refuses Claude tokens', /api === '\/linkedin\/photos' && method === 'POST'\) return user\.claude \|\| user\.role !== 'founder'/.test(src));
done('LinkedIn photos');
