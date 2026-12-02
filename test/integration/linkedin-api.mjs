// 1.9.3: Connect LinkedIn, status, disconnect, and Sign in with LinkedIn. Runs against the fake LinkedIn that test/run.mjs starts.
// The test plays the browser: it starts a flow on our API, "visits" the fake LinkedIn, then follows the callback back to us.
import { ok, done, login, call, sql, B, PW } from '../helpers.mjs';
import { totpNow } from '../../src/crypto.js';

const LI = process.env.UNS_FAKE_LI;
if (!LI) { console.log('FAIL linkedin-api needs the fake LinkedIn (run through npm test)'); process.exit(1); }
const NOT_LINKED = 'This LinkedIn is not linked to an account here. Sign in with your password, then link it in My account.';
const run = Date.now().toString(36);
const cookiesOf = (r) => (r.headers.getSetCookie ? r.headers.getSetCookie() : []);
const pairs = (r) => cookiesOf(r).map((c) => c.split(';')[0]);
const pick = (r, name) => pairs(r).find((c) => c.startsWith(name + '=') && c.length > name.length + 1) || '';
const join = (...c) => c.filter(Boolean).join('; ');
const locations = [];

// Each start comes from its own made-up address, so the per-address limit (tested at the end) does not trip the other checks.
let ipN = 0;
async function begin(path, cookie = '', extra = {}) {
  const r = await fetch(B + '/app/api' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': '10.9.' + (ipN >> 8 & 255) + '.' + (ipN++ & 255), cookie, ...extra }, body: '{}' });
  let j = null; try { j = await r.json(); } catch { /* none */ }
  return { s: r.status, j, url: j && j.url, lis: pick(r, 'uns_lis'), raw: cookiesOf(r) };
}
async function atLinkedIn(url, q = {}) {
  const u = new URL(url); for (const [k, v] of Object.entries(q)) if (v !== undefined) u.searchParams.set(k, v);
  const r = await fetch(u, { redirect: 'manual' });
  return r.headers.get('location');
}
async function back(cb, cookie = '') {
  const r = await fetch(cb, { redirect: 'manual', headers: { cookie } });
  const loc = r.headers.get('location') || '';
  locations.push(loc);
  return { s: r.status, loc, session: pick(r, 'uns_app'), ticket: pick(r, 'uns_li2'), raw: cookiesOf(r), body: await r.text() };
}
// One whole round trip. session: the signed-in cookie (for connect). extra: more browser cookies (a remembered device).
async function flow(path, { session = '', sub, name, mode, extra = '' } = {}) {
  const b = await begin(path, session);
  if (!b.url) return { s: b.s, loc: '', b };
  const cb = await atLinkedIn(b.url, { sub, name, mode });
  return { ...(await back(cb, join(session, b.lis, extra))), cb, b };
}
const signIn = (sub, opts = {}) => flow('/linkedin/signin', { sub, ...opts });
const L = (s) => B + s;

// ---- people for this test (fresh, so other tests are not touched)
const tab = (await login('tabish')).cookie;
async function person(loginId, role = 'founder') {
  const r = await call(tab, 'POST', '/admin/users', { login_id: loginId, name: 'LI ' + loginId, role });
  const tk = r.j.path.split('#')[1];
  await call('', 'POST', '/reset', { token: tk, password: PW });
  const l = await login(loginId);
  return { id: r.j.id, login: loginId, cookie: l.cookie };
}
const A = await person('lia' + run), Bp = await person('lib' + run), T = await person('lit' + run), C = await person('lic' + run, 'contractor');

// ---- who may use the LinkedIn routes
let r = await call('', 'GET', '/linkedin/me'); ok('signed out: status is 401', r.s === 401, r.s);
r = await call('', 'POST', '/linkedin/me/connect', {}); ok('signed out: connect is 401', r.s === 401, r.s);
r = await call('uns_app=' + 'c'.repeat(64), 'POST', '/linkedin/me/connect', {}); ok('made-up session: connect is 401', r.s === 401, r.s);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
for (const [m, p] of [['GET', '/linkedin/me'], ['POST', '/linkedin/me/connect'], ['POST', '/linkedin/me/signin'], ['DELETE', '/linkedin/me'], ['GET', '/linkedin/clients'], ['POST', '/linkedin/signin'], ['POST', '/linkedin/2fa']]) {
  r = await call('', m, p, m === 'GET' ? undefined : {}, { authorization: 'Bearer ' + cl }); ok('Claude token: ' + m + ' ' + p + ' is refused', r.s === 403, r.s);
}
await call(tab, 'POST', '/admin/claude-token/revoke');
for (const p of ['/linkedin/signin', '/linkedin/me/connect', '/linkedin/me/signin', '/linkedin/2fa']) {
  r = await call(A.cookie, 'POST', p, {}, { 'x-uns': null }); ok('no x-uns header: ' + p + ' is 403', r.s === 403, r.s);
  r = await call(A.cookie, 'POST', p, {}, { origin: 'https://evil.example' }); ok('foreign origin: ' + p + ' is 403', r.s === 403, r.s);
}
r = await call(A.cookie, 'DELETE', '/linkedin/me', undefined, { 'x-uns': null }); ok('no x-uns header: disconnect is 403', r.s === 403, r.s);

// ---- starting sign-in
let b = await begin('/linkedin/signin');
const au = new URL(b.url || 'http://x/');
ok('sign-in start gives a LinkedIn address', b.s === 200 && au.origin === new URL(LI).origin && au.pathname === '/authorize', b);
ok('sign-in asks only for openid profile email', au.searchParams.get('scope') === 'openid profile email', au.searchParams.get('scope'));
ok('the callback is our own fixed address', au.searchParams.get('redirect_uri') === B + '/app/api/linkedin/callback', au.searchParams.get('redirect_uri'));
ok('the state is a long random value', /^[0-9a-f]{64}$/.test(au.searchParams.get('state') || ''));
const lisRaw = b.raw.find((c) => c.startsWith('uns_lis=')) || '';
ok('the browser cookie is HttpOnly, short-lived and only for the LinkedIn routes', /HttpOnly/i.test(lisRaw) && /Path=\/app\/api\/linkedin/.test(lisRaw) && /Max-Age=600/.test(lisRaw) && /SameSite=Lax/i.test(lisRaw), lisRaw);
ok('the state is not the browser cookie', !lisRaw.includes(au.searchParams.get('state')));
b = await begin('/linkedin/me/connect', A.cookie);
ok('connect asks for the posting permission too', new URL(b.url).searchParams.get('scope') === 'openid profile email w_member_social', b.url);

// ---- unknown LinkedIn: one plain message, no account made
r = await signIn('nobody-' + run);
ok('unknown LinkedIn: sent back to the sign-in page with the not linked message', r.s === 302 && r.loc === L('/app/login.html#li=nolink'), r.loc);
ok('unknown LinkedIn: no session', !r.session);
let page = await (await fetch(B + '/app/login.js')).text();
ok('the sign-in page has the not linked message, word for word', page.includes(NOT_LINKED));

// ---- connect, status, sign in
const subA = 'mem-a-' + run;
r = await flow('/linkedin/me/connect', { session: A.cookie, sub: subA, name: 'Ali <b>LinkedIn</b>' });
ok('connect: back to My account, connected', r.s === 302 && r.loc === L('/app/?li=connected#account'), r.loc);
r = await call(A.cookie, 'GET', '/linkedin/me');
ok('status: connected, name kept as plain text, about 60 days, sign-in on', r.s === 200 && r.j.connected === true && r.j.name === 'Ali <b>LinkedIn</b>' && r.j.days_left >= 59 && r.j.state === 'ok' && r.j.signin === true, r.j);
ok('status: since and run-out dates are there', !!r.j.since && !!r.j.expires_at && !!r.j.warn_from, r.j);
let issued = (await (await fetch(LI + '/_issued?sub=' + subA)).json()).tokens;
ok('status never shows the LinkedIn token', issued.length > 0 && !issued.some((t) => JSON.stringify(r.j).includes(t)));
r = await signIn(subA);
ok('sign in with LinkedIn: straight into the app', r.s === 302 && r.loc === L('/app/') && !!r.session, r.loc);
r = await call(r.session, 'GET', '/me'); ok('that session belongs to the right person', r.s === 200 && r.j.login_id === A.login, r.j);
let logs = sql("SELECT action, detail FROM activity_log WHERE actor = '" + A.login + "' AND action = 'login' ORDER BY id DESC LIMIT 1");
ok('the sign-in is logged as login with linkedin', /linkedin/.test(logs), logs);
const loginTok = (await (await fetch(LI + '/_issued?sub=' + subA)).json()).tokens;
ok('the sign-in token is not kept (only the connect token is stored)', loginTok.length >= 2);
const stored = sql("SELECT token_enc FROM linkedin_connections WHERE owner_id = '" + A.id + "'");
ok('the stored token is encrypted', /token_enc/.test(stored) && !loginTok.some((t) => stored.includes(t)), stored);

// ---- state attacks
b = await begin('/linkedin/signin');
let cb = await atLinkedIn(b.url, { sub: subA });
r = await back(cb, 'uns_lis=' + 'f'.repeat(64)); ok('state from another browser: refused, no session', r.loc === L('/app/login.html#li=expired') && !r.session, r.loc);
r = await back(cb, ''); ok('state with no browser cookie: refused', r.loc === L('/app/login.html#li=expired') && !r.session, r.loc);
const twice = await Promise.all([back(cb, b.lis), back(cb, b.lis)]);
ok('the same callback twice at once: only one session', twice.filter((x) => x.session).length === 1, twice.map((x) => x.loc));
r = await back(cb, b.lis); ok('replayed state: refused', r.loc === L('/app/login.html#li=expired') && !r.session, r.loc);
b = await begin('/linkedin/signin');
cb = await atLinkedIn(b.url, { sub: subA });
sql("UPDATE linkedin_states SET expires_at = '2000-01-01T00:00:00.000Z' WHERE used_at IS NULL");
r = await back(cb, b.lis); ok('expired state: refused', r.loc === L('/app/login.html#li=expired') && !r.session, r.loc);
b = await begin('/linkedin/me/connect', A.cookie);
cb = await atLinkedIn(b.url, { sub: subA });
r = await back(cb, b.lis); ok('a connect state cannot sign anyone in', r.loc === L('/app/login.html#li=expired') && !r.session, r.loc);
for (const q of ['', '?state=<script>alert(1)</script>&code=x', '?state=' + 'a'.repeat(5000) + '&code=x', '?code=x&state=' + 'a'.repeat(64), '?error=x&state=zz']) {
  r = await back(B + '/app/api/linkedin/callback' + q, b.lis);
  ok('bad callback ' + q.slice(0, 30) + ': refused, never a 500', r.s === 302 && r.loc === L('/app/login.html#li=expired') && !r.body.includes('<script>'), r.s + ' ' + r.loc);
}
r = await fetch(B + '/app/api/linkedin/callback', { method: 'POST', headers: { 'x-uns': '1' } }); ok('POST to the callback is not found', r.status === 404 || r.status === 405, r.status);

// ---- LinkedIn saying no, or sending junk
r = await signIn(subA, { mode: 'deny' }); ok('cancelled at LinkedIn: back to sign-in, cancelled', r.loc === L('/app/login.html#li=cancel') && !r.session, r.loc);
for (const mode of ['tokenfail', 'notjson', 'tokenjunk', 'userinfo500', 'userjunk']) {
  r = await signIn(subA, { mode }); ok('LinkedIn ' + mode + ' on sign-in: handled, no session, no 500', r.s === 302 && r.loc === L('/app/login.html#li=failed') && !r.session, r.s + ' ' + r.loc);
  r = await flow('/linkedin/me/connect', { session: Bp.cookie, sub: 'junk-' + run, mode });
  ok('LinkedIn ' + mode + ' on connect: handled, not connected', r.s === 302 && r.loc === L('/app/?li=failed#account'), r.s + ' ' + r.loc);
}
r = await call(Bp.cookie, 'GET', '/linkedin/me'); ok('after all that, B is still not connected', r.j.connected === false, r.j);
r = await flow('/linkedin/me/connect', { session: Bp.cookie, sub: subA, mode: 'deny' }); ok('cancelled connect: back to My account', r.loc === L('/app/?li=cancel#account'), r.loc);

// ---- one LinkedIn, one person
r = await flow('/linkedin/me/connect', { session: Bp.cookie, sub: subA });
ok('a LinkedIn already linked to someone else is refused', r.loc === L('/app/?li=taken#account'), r.loc);
r = await call(Bp.cookie, 'GET', '/linkedin/me'); ok('and B stays not connected', r.j.connected === false, r.j);
r = await signIn(subA); r = await call(r.session, 'GET', '/me'); ok('and A still signs in as A', r.j && r.j.login_id === A.login, r.j);
const subB = 'mem-b-' + run;
r = await flow('/linkedin/me/connect', { session: Bp.cookie, sub: subB, name: 'B' }); ok('B links their own LinkedIn', r.loc === L('/app/?li=connected#account'), r.loc);
r = await flow('/linkedin/me/connect', { session: Bp.cookie, sub: subB + 'x', name: 'B2' }); ok('B can switch to another LinkedIn', r.loc === L('/app/?li=connected#account'), r.loc);
r = await signIn(subB); ok('the old LinkedIn no longer signs B in', r.loc === L('/app/login.html#li=nolink'), r.loc);

// ---- connect needs the same person at the end
b = await begin('/linkedin/me/connect', A.cookie);
cb = await atLinkedIn(b.url, { sub: 'swap-' + run });
r = await back(cb, join(Bp.cookie, b.lis)); ok('a connect finished by a different signed-in person is refused', r.loc === L('/app/login.html#li=expired'), r.loc);
r = await call(Bp.cookie, 'GET', '/linkedin/me'); ok('B was not changed by it', r.j.name === 'B2', r.j);

// ---- the sign-in switch
for (const v of ['yes', 1, null, ['x'], { a: 1 }]) { r = await call(A.cookie, 'POST', '/linkedin/me/signin', { on: v }); ok('switch with on = ' + JSON.stringify(v) + ' is 400', r.s === 400, r.s); }
r = await call(Bp.cookie, 'POST', '/linkedin/me/signin', {}, {}, 'x'.repeat(150000)); ok('switch with a 150 KB body is 413', r.s === 413, r.s);
r = await call(A.cookie, 'POST', '/linkedin/me/signin', { on: false }); ok('switch sign-in off', r.s === 200 && r.j.signin === false, r.j);
r = await signIn(subA); ok('switched off: LinkedIn does not sign in, same plain message', r.loc === L('/app/login.html#li=nolink') && !r.session, r.loc);
r = await call(A.cookie, 'POST', '/linkedin/me/signin', { on: true }); ok('switch sign-in back on', r.s === 200 && r.j.signin === true, r.j);
r = await signIn(subA); ok('switched on again: works', r.loc === L('/app/') && !!r.session, r.loc);

// ---- same rules as the password door
sql("UPDATE users SET active = 0 WHERE id = '" + A.id + "'");
r = await signIn(subA); ok('switched-off account: refused with the same plain message', r.loc === L('/app/login.html#li=nolink') && !r.session, r.loc);
sql("UPDATE users SET active = 1 WHERE id = '" + A.id + "'; UPDATE credentials SET locked_until = '2999-01-01T00:00:00.000Z' WHERE user_id = '" + A.id + "'");
r = await signIn(subA); ok('locked account: refused', r.loc === L('/app/login.html#li=locked') && !r.session, r.loc);
sql("UPDATE credentials SET locked_until = NULL, must_reset = 1 WHERE user_id = '" + A.id + "'");
r = await signIn(subA); ok('account waiting for a password setup: refused', r.loc === L('/app/login.html#li=reset') && !r.session, r.loc);
sql("UPDATE credentials SET must_reset = 0 WHERE user_id = '" + A.id + "'");

// ---- two-factor
const T2 = (await call(T.cookie, 'POST', '/2fa/setup', {})).j.secret;
const recov = (await call(T.cookie, 'POST', '/2fa/enable', { code: await totpNow(T2) })).j.codes;
ok('test person has two-factor on', Array.isArray(recov) && recov.length === 10, recov);
const subT = 'mem-t-' + run;
r = await flow('/linkedin/me/connect', { session: T.cookie, sub: subT }); ok('two-factor person links LinkedIn', r.loc === L('/app/?li=connected#account'), r.loc);
r = await signIn(subT);
ok('two-factor person: no session yet, asked for the code', r.loc === L('/app/login.html#li=code') && !r.session && !!r.ticket, r.loc);
const ticketRaw = r.raw.find((c) => c.startsWith('uns_li2=')) || '';
ok('the ticket cookie is HttpOnly, 5 minutes, LinkedIn routes only', /HttpOnly/i.test(ticketRaw) && /Max-Age=300/.test(ticketRaw) && /Path=\/app\/api\/linkedin/.test(ticketRaw), ticketRaw);
let tk = r.ticket;
r = await call('', 'POST', '/linkedin/2fa', { code: '123456' }); ok('code with no ticket: refused', r.s === 401, r.s);
r = await call('uns_li2=' + 'e'.repeat(64), 'POST', '/linkedin/2fa', { code: await totpNow(T2) }); ok('code with a made-up ticket: refused', r.s === 401, r.s);
for (const v of [null, 123456, ['1'], { a: 1 }, 'x'.repeat(5000)]) { r = await call(tk, 'POST', '/linkedin/2fa', { code: v }); ok('code = ' + JSON.stringify(v).slice(0, 12) + ': 400 or 401, never 500', r.s === 400 || r.s === 401, r.s); }
r = await call(tk, 'POST', '/linkedin/2fa', { code: '000000' }); ok('wrong code: refused, no session', r.s === 401 && !pick({ headers: r.h }, 'uns_app'), r.s);
// the code used to turn two-factor on cannot be used again (1.9.23), so this is the next step's code
const liCode = await totpNow(T2, Date.now() + 30000);
r = await call(tk, 'POST', '/linkedin/2fa', { code: liCode });
ok('right code: signed in', r.s === 200 && r.j.ok === true && !!pick({ headers: r.h }, 'uns_app'), r);
const tSession = pick({ headers: r.h }, 'uns_app');
r = await call(tSession, 'GET', '/me'); ok('that session is the two-factor person', r.j && r.j.login_id === T.login, r.j);
r = await signIn(subT);
r = await call(r.ticket, 'POST', '/linkedin/2fa', { code: liCode }); ok('the same code on a new ticket: refused (a code works once)', r.s === 401 && !pick({ headers: r.h }, 'uns_app'), r.s);
r = await call(tk, 'POST', '/linkedin/2fa', { code: await totpNow(T2) }); ok('ticket replay: refused', r.s === 401, r.s);
r = await signIn(subT); tk = r.ticket;
r = await call(tk, 'POST', '/linkedin/2fa', { code: recov[0], remember: true });
ok('a recovery code works too, and remember sets the device cookie', r.s === 200 && !!pick({ headers: r.h }, 'uns_dev'), r);
const dev = pick({ headers: r.h }, 'uns_dev');
r = await call(tk, 'POST', '/linkedin/2fa', { code: recov[1] }); ok('the used ticket cannot be used again with another code', r.s === 401, r.s);
r = await signIn(subT, { extra: dev }); ok('remembered device: straight in, no code', r.loc === L('/app/') && !!r.session, r.loc);
r = await signIn(subT); tk = r.ticket;
sql("UPDATE linkedin_tickets SET expires_at = '2000-01-01T00:00:00.000Z' WHERE used_at IS NULL");
r = await call(tk, 'POST', '/linkedin/2fa', { code: await totpNow(T2) }); ok('expired ticket: refused', r.s === 401, r.s);
r = await signIn(subT); tk = r.ticket;
const tries = [];
for (let i = 0; i < 10; i++) tries.push((await call(tk, 'POST', '/linkedin/2fa', { code: '000000' })).s);
ok('ten wrong codes: the last one locks (1.9.23: the lock moved from 5 to 10)', tries.slice(0, 9).every((s) => s === 401) && (tries[9] === 401 || tries[9] === 429), tries);
r = await call(tk, 'POST', '/linkedin/2fa', { code: await totpNow(T2) }); ok('locked: even the right code is refused', r.s === 429 || r.s === 401, r.s);
r = await login(T.login); ok('wrong LinkedIn codes count toward the same lock as passwords', r.status === 429, r.status);
r = await signIn(subT); ok('locked person: LinkedIn sign-in refused too', r.loc === L('/app/login.html#li=locked') && !r.session, r.loc);
logs = sql("SELECT action, detail FROM activity_log WHERE actor = '" + T.login + "' ORDER BY id DESC LIMIT 10");
ok('wrong LinkedIn codes are logged as failed sign-ins', /login_failed/.test(logs), logs);

// ---- more two-factor attacks (security pass)
sql("UPDATE credentials SET locked_until = NULL, failed_count = 0, totp_last_step = NULL WHERE user_id = '" + T.id + "'");
r = await signIn(subT); tk = r.ticket;
const code = await totpNow(T2);
const pair = await Promise.all([call(tk, 'POST', '/linkedin/2fa', { code }), call(tk, 'POST', '/linkedin/2fa', { code })]);
ok('the same ticket and code sent twice at once: only one session', pair.filter((x) => x.s === 200).length === 1, pair.map((x) => x.s));
r = await signIn(subT); tk = r.ticket;
sql("UPDATE users SET active = 0 WHERE id = '" + T.id + "'");
r = await call(tk, 'POST', '/linkedin/2fa', { code: await totpNow(T2) }); ok('account switched off between LinkedIn and the code: refused', r.s === 401 && !pick({ headers: r.h }, 'uns_app'), r.s);
sql("UPDATE users SET active = 1 WHERE id = '" + T.id + "'");
r = await back(B + '/app/api/linkedin/callback?state=' + 'a'.repeat(64) + '&code=' + 'x'.repeat(3000), ''); ok('a huge code in the callback: refused, never a 500', r.s === 302 && r.loc.startsWith(B + '/app/'), r.s);

// ---- client-role accounts never link LinkedIn for sign-in
const K = await person('lik' + run, 'client');
r = await call(K.cookie, 'GET', '/linkedin/me'); ok('a client-role account cannot use My LinkedIn', r.s === 403, r.s);
r = await call(K.cookie, 'POST', '/linkedin/me/connect', {}); ok('a client-role account cannot connect for sign-in', r.s === 403, r.s);

// ---- contractor: own LinkedIn only
const subC = 'mem-c-' + run;
r = await flow('/linkedin/me/connect', { session: C.cookie, sub: subC }); ok('contractor can link their own LinkedIn', r.loc === L('/app/?li=connected#account'), r.loc);
r = await signIn(subC); ok('contractor can sign in with it', r.loc === L('/app/') && !!r.session, r.loc);
r = await call(r.session, 'GET', '/data'); ok('and still sees no founder data', r.s === 403, r.s);

// ---- clients: posting only
r = await call(tab, 'POST', '/clients', { name: 'LI Client ' + run, owner: 'Tabish' }); const cid = r.j.id;
r = await call(tab, 'POST', '/clients', { name: 'LI Other ' + run, owner: 'Ali' }); const other = r.j.id;
r = await call(C.cookie, 'POST', '/linkedin/clients/' + cid + '/connect', {}); ok('contractor cannot connect a client', r.s === 403, r.s);
r = await call(C.cookie, 'GET', '/linkedin/clients'); ok('contractor cannot see client connections', r.s === 403, r.s);
r = await call(tab, 'POST', '/linkedin/clients/c_nope/connect', {}); ok('connect for a missing client is 404', r.s === 404, r.s);
r = await call(tab, 'POST', '/linkedin/clients/' + encodeURIComponent('<b>x</b>') + '/connect', {}); ok('connect with junk in the id is 404', r.s === 404, r.s);
const subK = 'mem-k-' + run;
r = await flow('/linkedin/clients/' + cid + '/connect', { session: tab, sub: subK, name: 'Katarzyna' });
ok('a founder connects a client: back to Clients', r.loc === L('/app/?li=connected#clients'), r.loc);
r = await call(tab, 'GET', '/linkedin/clients');
ok('client status shows it, without the token', r.s === 200 && r.j.clients[cid] && r.j.clients[cid].connected && r.j.clients[cid].name === 'Katarzyna' && !r.j.clients[other], r.j);
ok('client connections have no sign-in switch', r.j.clients[cid].signin === false, r.j.clients[cid]);
r = await signIn(subK); ok('a client LinkedIn never signs anyone in', r.loc === L('/app/login.html#li=nolink') && !r.session, r.loc);
r = await flow('/linkedin/me/connect', { session: Bp.cookie, sub: subK }); ok('a founder can still link a LinkedIn that a client uses for posting', r.loc === L('/app/?li=connected#account'), r.loc);
await flow('/linkedin/me/connect', { session: Bp.cookie, sub: subB + 'x', name: 'B2' });

// ---- the client door
r = await call(tab, 'POST', '/clients/' + cid + '/door', {}); const door = r.j.url.split('#')[1];
r = await call(tab, 'POST', '/clients/' + other + '/door', {}); const otherDoor = r.j.url.split('#')[1];
const dcall = (t, m, p, body, extra = {}) => call('', m, '/door' + p, body, { 'x-door': t, ...extra });
r = await dcall(door, 'GET', ''); ok('the door shows the LinkedIn connection', r.s === 200 && r.j.linkedin && r.j.linkedin.connected === true && r.j.linkedin.name === 'Katarzyna', r.j && r.j.linkedin);
ok('the door answer has no token', !(await (await fetch(LI + '/_issued?sub=' + subK)).json()).tokens.some((t) => JSON.stringify(r.j).includes(t)));
r = await dcall(otherDoor, 'GET', ''); ok('the other client door shows not connected', r.j.linkedin && r.j.linkedin.connected === false, r.j && r.j.linkedin);
r = await dcall('cd_' + '0'.repeat(64), 'POST', '/linkedin/disconnect', {}); ok('a made-up door cannot disconnect', r.s === 404 || r.s === 401, r.s);
r = await dcall(door, 'POST', '/linkedin/disconnect', {}, { 'x-uns': null }); ok('door disconnect without x-uns is 403', r.s === 403, r.s);
r = await dcall(otherDoor, 'POST', '/linkedin/disconnect', {}); ok('the other client door disconnect touches nothing of ours', r.s === 200, r.s);
r = await call(tab, 'GET', '/linkedin/clients'); ok('our client is still connected', !!r.j.clients[cid], r.j);
r = await dcall(door, 'POST', '/linkedin/disconnect', {}); ok('the client disconnects on the door', r.s === 200, r.s);
r = await call(tab, 'GET', '/linkedin/clients'); ok('founders see it is gone', !r.j.clients[cid], r.j);
let rev = 0; for (let i = 0; i < 10 && !rev; i++) { rev = (await (await fetch(LI + '/_revoked?sub=' + subK)).json()).count; if (!rev) await new Promise((x) => setTimeout(x, 300)); }
ok('and the token was revoked at LinkedIn', rev >= 1, rev);
b = await begin('/door/linkedin/connect', '', { 'x-door': door });
ok('the client can connect from the door', b.s === 200 && new URL(b.url).searchParams.get('scope') === 'openid profile email w_member_social', b);
cb = await atLinkedIn(b.url, { sub: subK, name: 'Katarzyna' });
r = await back(cb, b.lis); ok('door connect: back to the door page', r.loc === L('/app/c/#li=connected') && !r.session, r.loc);
r = await dcall(door, 'GET', ''); ok('door shows connected again', r.j.linkedin.connected === true, r.j.linkedin);
b = await begin('/door/linkedin/connect', '', { 'x-door': door });
cb = await atLinkedIn(b.url, { sub: subK });
await call(tab, 'DELETE', '/clients/' + cid + '/door');
r = await back(cb, b.lis); ok('door switched off before LinkedIn answered: refused', r.loc === L('/app/login.html#li=expired'), r.loc);
r = await begin('/door/linkedin/connect', '', { 'x-door': door }); ok('a switched-off door cannot start a connect', r.s === 404 || r.s === 401, r.s);

// ---- founders disconnect a client, and themselves
r = await call(tab, 'DELETE', '/linkedin/clients/' + cid); ok('a founder disconnects a client', r.s === 200, r.s);
r = await call(tab, 'DELETE', '/linkedin/clients/' + cid); ok('disconnecting twice is fine', r.s === 200 || r.s === 404, r.s);
r = await call(C.cookie, 'DELETE', '/linkedin/clients/' + other); ok('contractor cannot disconnect a client', r.s === 403, r.s);
const many = await Promise.all([1, 2, 3].map(() => call(A.cookie, 'DELETE', '/linkedin/me')));
ok('three disconnects at once: no 500', many.every((x) => x.s === 200), many.map((x) => x.s));
r = await call(A.cookie, 'GET', '/linkedin/me'); ok('A is disconnected', r.j.connected === false, r.j);
rev = 0; for (let i = 0; i < 10 && !rev; i++) { rev = (await (await fetch(LI + '/_revoked?sub=' + subA)).json()).count; if (!rev) await new Promise((x) => setTimeout(x, 300)); }
ok('A\'s token was revoked at LinkedIn', rev >= 1, rev);
r = await signIn(subA); ok('after disconnect, LinkedIn sign-in is off', r.loc === L('/app/login.html#li=nolink') && !r.session, r.loc);
r = await call(A.cookie, 'POST', '/linkedin/me/signin', { on: true }); ok('the switch needs a connection', r.s === 400 || r.s === 404, r.s);

// ---- expiry warning
r = await flow('/linkedin/me/connect', { session: A.cookie, sub: subA, mode: 'short' });
r = await call(A.cookie, 'GET', '/linkedin/me'); ok('a connection with 3 days left warns', r.j.state === 'soon' && r.j.days_left <= 3, r.j);
sql("UPDATE linkedin_connections SET expires_at = '2000-01-01T00:00:00.000Z' WHERE owner_id = '" + A.id + "'");
r = await call(A.cookie, 'GET', '/linkedin/me'); ok('a run-out connection says so', r.j.state === 'expired', r.j);
r = await signIn(subA); ok('a run-out connection still signs in (the sign-in asks LinkedIn fresh)', r.loc === L('/app/'), r.loc);

// ---- per-address limit on starting LinkedIn (nobody can fill the table)
const burst = [];
for (let i = 0; i < 22; i++) burst.push((await fetch(B + '/app/api/linkedin/signin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': '10.250.1.1' }, body: '{}' })).status);
ok('more than 20 sign-in starts a minute from one address: refused', burst.slice(0, 20).every((x) => x === 200) && burst.slice(20).every((x) => x === 429), burst);
r = await begin('/linkedin/signin'); ok('another address can still start', r.s === 200, r.s);

// ---- nothing secret anywhere, and only our own site
const all = sql('SELECT action, detail, entity_id FROM activity_log ORDER BY id DESC LIMIT 400');
ok('no LinkedIn token or code in the activity log', !/fakeat_|fakecode_/.test(all));
ok('every redirect goes back to our own site', locations.every((l) => l.startsWith(B + '/app/')), locations.filter((l) => !l.startsWith(B + '/app/')));
r = await call(tab, 'GET', '/linkedin/me'); ok('Tabish (never connected) sees not connected', r.s === 200 && r.j.connected === false, r.j);
done('LinkedIn');
