// 1.9.15: Sign in with Google. Runs against the fake Google that test/run.mjs starts.
// The test plays the browser: it starts a flow on our API, "visits" the fake Google, then follows the callback back to us.
import { ok, done, login, call, sql, sqlRows, B, PW } from '../helpers.mjs';

const GG = process.env.UNS_FAKE_G;
if (!GG) { console.log('FAIL google-api needs the fake Google (run through npm test)'); process.exit(1); }
const run = Date.now().toString(36);
const cookiesOf = (r) => (r.headers.getSetCookie ? r.headers.getSetCookie() : []);
const pick = (r, name) => cookiesOf(r).map((c) => c.split(';')[0]).find((c) => c.startsWith(name + '=') && c.length > name.length + 1) || '';

let ipN = 0;
async function begin(cookie = '', extra = {}) {
  const r = await fetch(B + '/app/api/google/signin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': '10.8.' + (ipN >> 8 & 255) + '.' + (ipN++ & 255), cookie, ...extra }, body: '{}' });
  let j = null; try { j = await r.json(); } catch { /* none */ }
  return { s: r.status, j, url: j && j.url, gs: pick(r, 'uns_gs'), raw: cookiesOf(r) };
}
const atGoogle = async (url, q = {}) => { const u = new URL(url); for (const [k, v] of Object.entries(q)) if (v !== undefined) u.searchParams.set(k, v); return (await fetch(u, { redirect: 'manual' })).headers.get('location'); };
async function back(cb, cookie = '') {
  const r = await fetch(cb, { redirect: 'manual', headers: { cookie } });
  return { s: r.status, loc: r.headers.get('location') || '', session: pick(r, 'uns_app'), raw: cookiesOf(r) };
}
async function flow({ email, sub, name, mode, session = '' } = {}) {
  const b = await begin(session);
  if (!b.url) return { s: b.s, loc: '', b };
  const cb = await atGoogle(b.url, { email, sub, name, mode });
  return { ...(await back(cb, b.gs)), cb, b };
}
const hash = (r) => (r.loc.split('#')[1] || '');

// ---- people (fresh, so other tests are not touched)
const tab = (await login('tabish')).cookie;
async function person(loginId, role = 'founder', email) {
  const r = await call(tab, 'POST', '/admin/users', { login_id: loginId, name: 'G ' + loginId, role });
  const tk = r.j.path.split('#')[1];
  await call('', 'POST', '/reset', { token: tk, password: PW });
  if (email) sql("UPDATE users SET email = '" + email + "' WHERE id = '" + r.j.id + "'");
  return { id: r.j.id, login: loginId };
}
const mail = (n) => n + run + '@example.com';
const A = await person('ga' + run, 'founder', mail('ga')), T = await person('gt' + run, 'contractor', mail('gt'));
const D1 = await person('gd1' + run, 'founder', mail('dup')), D2 = await person('gd2' + run, 'founder', mail('dup'));
const X = await person('gx' + run, 'founder', mail('gx'));
const NE = await person('gn' + run, 'founder');              // no email at all
const CL = await call(tab, 'POST', '/clients', { name: 'Google Client ' + run });
await call(tab, 'POST', '/clients/' + CL.j.id + '/signin', { login_id: 'gc' + run });
sql("UPDATE users SET email = '" + mail('gc') + "' WHERE login_id = 'gc" + run + "'");

// ---- start: who may press the button, what it sends
let r = await begin();
ok('start: 200 with a Google address', r.s === 200 && /^http:\/\/127\.0\.0\.1:\d+\/authorize\?/.test(r.url), r);
const q = new URL(r.url).searchParams;
ok('start: code flow, our client id, callback on our site, state, nonce, picker', q.get('response_type') === 'code' && !!q.get('client_id') && q.get('redirect_uri') === B + '/app/api/google/callback' && /^[0-9a-f]{64}$/.test(q.get('state')) && /^[0-9a-f]{64}$/.test(q.get('nonce')) && q.get('prompt') === 'select_account' && q.get('scope') === 'openid email profile', r.url);
ok('start: the state cookie is HttpOnly, Secure, SameSite=Lax and only for the Google path', r.raw.some((c) => /^uns_gs=[0-9a-f]{64}; Path=\/app\/api\/google; HttpOnly; Secure; SameSite=Lax/.test(c)), r.raw);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await begin('', { authorization: 'Bearer ' + cl }); ok('start: a Claude token is 403', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await fetch(B + '/app/api/google/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); ok('start: no x-uns header is 403', r.status === 403, r.status);
r = await fetch(B + '/app/api/google/signin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', origin: 'https://evil.example' }, body: '{}' }); ok('start: foreign origin is 403', r.status === 403, r.status);
r = await fetch(B + '/app/api/google/signin'); ok('start: GET is not a start', [401, 403, 404, 405].includes(r.status), r.status);

// ---- a good sign-in: founder, first time (pins the Google id)
r = await flow({ email: mail('ga').toUpperCase(), sub: 'gsub-a-' + run, name: 'Alice <b>x</b>' });
ok('founder: back to the app with a session cookie', r.s === 302 && r.loc === B + '/app/' && r.session.startsWith('uns_app='), r);
const me = await call(r.session, 'GET', '/me');
ok('founder: that session is that person (email match ignores case)', me.s === 200 && me.j.login_id === A.login && me.j.role === 'founder', me);
ok('founder: the state cookie is cleared', r.raw.some((c) => /^uns_gs=;.*Max-Age=0/.test(c)), r.raw);
let rows = sqlRows("SELECT google_sub FROM users WHERE id = '" + A.id + "'");
ok('founder: the Google id is pinned to the user', rows[0].google_sub === 'gsub-a-' + run, rows);
let lg = sqlRows("SELECT action, detail FROM activity_log WHERE actor = '" + A.login + "' ORDER BY id DESC LIMIT 3").map((x) => x.action + ':' + x.detail).join('|');
ok('founder: linked and login are in the log', /google_linked/.test(lg) && /login:google/.test(lg), lg);
// second time: Google id decides
r = await flow({ email: mail('ga'), sub: 'gsub-a-' + run });
ok('founder: second sign-in works', r.s === 302 && r.loc === B + '/app/' && !!r.session, r);
// pinned id, changed email at Google: still the same person
r = await flow({ email: 'new-address' + run + '@example.com', sub: 'gsub-a-' + run });
ok('founder: same Google id with a new Google email still works', r.s === 302 && r.loc === B + '/app/' && !!r.session, r);
// somebody else's Google, same email: refused
r = await flow({ email: mail('ga'), sub: 'gsub-evil-' + run });
ok('pinned: a different Google id with the same email is refused', hash(r) === 'g=nolink' && !r.session, r);
// team (contractor) works too
r = await flow({ email: mail('gt'), sub: 'gsub-t-' + run });
ok('team: contractor signs in', r.s === 302 && r.loc === B + '/app/' && !!r.session, r);
const me2 = await call(r.session, 'GET', '/me'); ok('team: session role is contractor', me2.j && me2.j.role === 'contractor', me2.j);

// ---- a client with a sign-in
r = await flow({ email: mail('gc'), sub: 'gsub-c-' + run });
ok('client: signs in and lands in the app', r.s === 302 && r.loc === B + '/app/' && !!r.session, r);
const cme = await call(r.session, 'GET', '/me');
ok('client: the session is the client role', cme.s === 200 && cme.j.role === 'client' && cme.j.login_id === 'gc' + run, cme);
const cdata = await call(r.session, 'GET', '/leads');
ok('client: still cannot read founder data', cdata.s === 403 || cdata.s === 401, cdata.s);
const cdoor = await call(r.session, 'GET', '/door');
ok('client: gets her own space, tied to her client', cdoor.s === 200 && cdoor.j && JSON.stringify(cdoor.j).includes('Google Client ' + run), cdoor.s);
r = await flow({ email: mail('gc'), sub: 'gsub-c-other-' + run });
ok('client: a different Google id with her email is refused', hash(r) === 'g=nolink' && !r.session, r);
sql("UPDATE users SET active = 0 WHERE login_id = 'gc" + run + "'");
r = await flow({ email: mail('gc'), sub: 'gsub-c-' + run });
ok('client: a switched-off client is refused', hash(r) === 'g=nolink' && !r.session, r);
sql("UPDATE users SET active = 1 WHERE login_id = 'gc" + run + "'");

// ---- who is refused
for (const [label, o] of [
  ['unknown email', { email: 'nobody' + run + '@example.com', sub: 'gsub-u-' + run }],
  ['shared email (two users)', { email: mail('dup'), sub: 'gsub-d-' + run }],
  ['email near-miss with a wildcard', { email: '%' + run + '@example.com', sub: 'gsub-w-' + run }]]) {
  r = await flow(o); ok('refused: ' + label + ' goes back with nolink and no session', hash(r) === 'g=nolink' && !r.session, r);
}
sql("UPDATE users SET active = 0 WHERE id = '" + X.id + "'");
r = await flow({ email: mail('gx'), sub: 'gsub-x-' + run }); ok('refused: a switched-off user', hash(r) === 'g=nolink' && !r.session, r);
sql("UPDATE users SET active = 1 WHERE id = '" + X.id + "'");
sql("UPDATE credentials SET locked_until = '2999-01-01T00:00:00.000Z' WHERE user_id = '" + X.id + "'");
r = await flow({ email: mail('gx'), sub: 'gsub-x-' + run }); ok('refused: a locked user', hash(r) === 'g=locked' && !r.session, r);
sql("UPDATE credentials SET locked_until = NULL WHERE user_id = '" + X.id + "'");
// a user who never set a password (setup link not used) can still use Google: that is the point
const fresh = await call(tab, 'POST', '/admin/users', { login_id: 'gf' + run, name: 'Fresh', role: 'contractor' });
sql("UPDATE users SET email = '" + mail('gf') + "' WHERE id = '" + fresh.j.id + "'");
r = await flow({ email: mail('gf'), sub: 'gsub-f-' + run }); ok('a person who has not set a password yet can sign in with Google', r.s === 302 && r.loc === B + '/app/' && !!r.session, r);
const fme = await call(r.session, 'GET', '/me'); ok('...and that session really works', fme.s === 200 && fme.j.login_id === 'gf' + run, fme);
// wrong sign-in, then a password sign-in still works for the founder (Google is an extra door)
const pw = await login(A.login); ok('password sign-in still works for the same person', pw.status === 200, pw.status);

// ---- Google's answer is checked
for (const [mode, label] of [['badaud', 'token for another app'], ['badiss', 'wrong issuer'], ['badnonce', 'wrong nonce'], ['unverified', 'unverified email'], ['expired', 'expired token'], ['noemail', 'no email'], ['noidtoken', 'no id token'], ['notjson', 'not JSON'], ['tokenfail', 'Google refuses the code']]) {
  r = await flow({ email: mail('gt'), sub: 'gsub-t-' + run, mode });
  ok('Google answer: ' + label + ' is refused (failed), no session', hash(r) === 'g=failed' && !r.session, r);
}
const leak = sqlRows("SELECT detail FROM activity_log WHERE action = 'google_failed' ORDER BY id DESC LIMIT 5").map((x) => x.detail).join('|');
ok('failure log keeps no auth code and no secret', !/gcode_/.test(leak) && !/fake-google-secret/.test(leak), leak);
r = await flow({ mode: 'deny' }); ok('the person cancels at Google: cancel message', hash(r) === 'g=cancel' && !r.session, r);

// ---- the state is strict
const b1 = await begin(); const cb1 = await atGoogle(b1.url, { email: mail('gt'), sub: 'gsub-t-' + run });
r = await back(cb1, b1.gs); ok('state: first use works', r.s === 302 && !!r.session, r);
r = await back(cb1, b1.gs); ok('state: replaying the same callback is refused (expired)', hash(r) === 'g=expired' && !r.session, r);
const b2 = await begin(); const cb2 = await atGoogle(b2.url, { email: mail('gt'), sub: 'gsub-t-' + run });
r = await back(cb2, ''); ok('state: another browser (no cookie) is refused', hash(r) === 'g=expired' && !r.session, r);
r = await back(cb2, b1.gs); ok('state: another browser (someone else cookie) is refused', hash(r) === 'g=expired' && !r.session, r);
r = await back(B + '/app/api/google/callback?code=abc&state=' + 'a'.repeat(64), b2.gs); ok('state: made-up state is refused', hash(r) === 'g=expired', r);
for (const st of ['', 'x', '../..', 'A'.repeat(64), 'a'.repeat(65)]) { r = await back(B + '/app/api/google/callback?code=abc&state=' + encodeURIComponent(st)); ok('state: junk "' + st.slice(0, 8) + '" is refused, no crash', r.s === 302 && hash(r) === 'g=expired', r); }
r = await back(B + '/app/api/google/callback'); ok('callback with nothing is refused, no crash', r.s === 302 && hash(r) === 'g=expired', r);
sql("UPDATE google_states SET expires_at = '2000-01-01T00:00:00.000Z' WHERE used_at IS NULL");
r = await back(cb2, b2.gs); ok('state: an old one (past 10 minutes) is refused', hash(r) === 'g=expired' && !r.session, r);
const b3 = await begin(); const cb3 = new URL(await atGoogle(b3.url, { email: mail('gt'), sub: 'gsub-t-' + run }));
cb3.searchParams.set('code', 'g'.repeat(2500)); r = await back(cb3.toString(), b3.gs); ok('state: a huge code is refused, no crash', hash(r) === 'g=failed' && !r.session, r);
const b4 = await begin(); const cb4 = new URL(await atGoogle(b4.url, { email: mail('gt'), sub: 'gsub-t-' + run }));
cb4.searchParams.set('code', 'gcode_notreal'); r = await back(cb4.toString(), b4.gs); ok('state: a made-up code is refused', hash(r) === 'g=failed' && !r.session, r);
// the redirect always stays on our site
const all = [];
r = await flow({ email: mail('gt'), sub: 'gsub-t-' + run }); all.push(r.loc);
ok('every redirect goes to our own site', all.every((l) => l.startsWith(B + '/app/')), all);

// ---- the email change clears the pin, so a changed owner cannot keep the old Google
const pwA = await login(A.login);
const chg = await call(pwA.cookie, 'POST', '/me/email', { current: PW, email: mail('ga2') });
rows = sqlRows("SELECT google_sub FROM users WHERE id = '" + A.id + "'");
ok('changing the email clears the pinned Google id', chg.s === 200 && rows[0].google_sub === null, [chg.s, rows]);
r = await flow({ email: mail('ga'), sub: 'gsub-a-' + run }); ok('the old email no longer signs in', hash(r) === 'g=nolink', r);
r = await flow({ email: mail('ga2'), sub: 'gsub-a2-' + run }); ok('the new email signs in and pins a new Google id', r.s === 302 && !!r.session, r);

// ---- 1.9.29: a second Google address for one person (sign-in only)
const S = await person('gs' + run, 'founder', mail('gs1'));
const sc = (await login(S.login)).cookie;
const set2 = (cookie, email, current = PW, extra) => call(cookie, 'POST', '/me/email2', { email, current }, extra);
const row2 = () => sqlRows("SELECT email, email2, google_sub, google_sub2 FROM users WHERE id = '" + S.id + "'")[0];
r = await set2('', mail('gs2')); ok('second: no login is 401', r.s === 401, r.s);
r = await set2(sc, mail('gs2'), 'wrong-password-123'); ok('second: a wrong password changes nothing', r.s >= 400 && row2().email2 === null, [r.s, row2()]);
r = await set2((await login(T.login)).cookie, mail('gs2')); ok('second: a contractor is 403', r.s === 403, r.s);
const clientCookie = (await flow({ email: mail('gc'), sub: 'gsub-c-' + run })).session;
r = await set2(clientCookie, mail('gs2')); ok('second: a client is refused', [401, 403, 404].includes(r.s), r.s);
const cl2 = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
let rr = await fetch(B + '/app/api/me/email2', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', authorization: 'Bearer ' + cl2 }, body: JSON.stringify({ email: mail('gs2'), current: PW }) });
ok('second: a Claude token is 403', rr.status === 403, rr.status);
await call(tab, 'POST', '/admin/claude-token/revoke');
rr = await fetch(B + '/app/api/me/email2', { method: 'POST', headers: { 'content-type': 'application/json', cookie: sc }, body: JSON.stringify({ email: mail('gs2'), current: PW }) });
ok('second: no x-uns header is 403', rr.status === 403, rr.status);
rr = await fetch(B + '/app/api/me/email2', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', origin: 'https://evil.example', cookie: sc }, body: JSON.stringify({ email: mail('gs2'), current: PW }) });
ok('second: a foreign origin is 403', rr.status === 403, rr.status);
for (const junk of ['nope', '<script>alert(1)</script>@x.com', 'a'.repeat(5000) + '@example.com', { a: 1 }]) { r = await set2(sc, junk); ok('second: junk "' + String(junk).slice(0, 12) + '" is 400', r.s === 400 && row2().email2 === null, [r.s, row2()]); }
r = await set2(sc, mail('gs1').toUpperCase()); ok('second: the same as the first address is refused', r.s === 400, r.s);
r = await set2(sc, mail('gt')); ok('second: an address on another person is refused', r.s === 400 && row2().email2 === null, r.s);
r = await set2(sc, ' ' + mail('gs2').toUpperCase() + ' '); ok('second: saved, trimmed and lower case', r.s === 200 && row2().email2 === mail('gs2'), [r.s, row2()]);
r = await set2(sc, mail('gs2')); ok('second: saving it again is fine', r.s === 200, r.s);
r = await call(sc, 'GET', '/me'); ok('second: /me shows it', r.j.email2 === mail('gs2'), r.j);
r = await flow({ email: mail('gs1'), sub: 'gsub-s1-' + run }); ok('second: the first address signs in', r.s === 302 && !!r.session, r);
r = await flow({ email: mail('gs2'), sub: 'gsub-s2-' + run }); ok('second: the second address signs in too', r.s === 302 && !!r.session, r);
r = await call(r.session, 'GET', '/me'); ok('second: as the same person', r.j.login_id === S.login, r.j);
ok('second: each address has its own Google id', row2().google_sub === 'gsub-s1-' + run && row2().google_sub2 === 'gsub-s2-' + run, row2());
r = await flow({ email: mail('gs1'), sub: 'gsub-s1-' + run }); ok('second: the first still works after that', !!r.session, r);
r = await flow({ email: mail('gs2'), sub: 'gsub-s2-' + run }); ok('second: and the second again', !!r.session, r);
r = await flow({ email: mail('gs2'), sub: 'gsub-evil2-' + run }); ok('second: a different Google id with that address is refused', hash(r) === 'g=nolink' && !r.session, r);
await call(sc, 'POST', '/me/email', { current: PW, email: mail('gs3') });
ok('second: changing the first address keeps the second', row2().email2 === mail('gs2') && row2().google_sub2 === 'gsub-s2-' + run && row2().google_sub === null, row2());
r = await set2(sc, ''); ok('second: removing it clears the address and its Google id', r.s === 200 && row2().email2 === null && row2().google_sub2 === null, [r.s, row2()]);
r = await flow({ email: mail('gs2'), sub: 'gsub-s2-' + run }); ok('second: a removed address no longer signs in', hash(r) === 'g=nolink' && !r.session, r);
// the developer can set it for someone else (that is how it is added for a person who only uses Google)
r = await call(tab, 'POST', '/admin/user-email', { login_id: S.login, email: mail('gs4'), second: true });
ok('second: the developer can set it for a founder, the first stays', r.s === 200 && row2().email2 === mail('gs4') && row2().email === mail('gs3'), [r.s, row2()]);
r = await call(tab, 'POST', '/admin/user-email', { login_id: T.login, email: mail('gs5'), second: true });
ok('second: not for a contractor', r.s === 400, r.s);
r = await call(sc, 'POST', '/admin/user-email', { login_id: 'tabish', email: mail('gs6'), second: true });
ok('second: another founder cannot set it for someone else', r.s === 403, r.s);
sql("UPDATE users SET role = 'contractor' WHERE id = '" + S.id + "'");
r = await flow({ email: mail('gs4'), sub: 'gsub-s4-' + run }); ok('second: stops working if the person is no longer a founder', hash(r) === 'g=nolink' && !r.session, r);
sql("UPDATE users SET role = 'founder' WHERE id = '" + S.id + "'");

const P = [await person('gp1' + run, 'founder', mail('gp1')), await person('gp2' + run, 'founder', mail('gp2'))];
const pc = [(await login(P[0].login)).cookie, (await login(P[1].login)).cookie];
for (let i = 0; i < 5; i++) {
  await Promise.all(pc.map((c) => set2(c, mail('race' + i))));
  const n = sqlRows("SELECT id FROM users WHERE email2 = '" + mail('race' + i) + "'").length;
  ok('second: two people saving one address at once, only one gets it (' + i + ')', n === 1, n);
  await Promise.all(pc.map((c) => set2(c, '')));
}

// ---- injected text never becomes markup: the login page only shows fixed messages
const page = await (await fetch(B + '/app/login.js')).text();
ok('login page: only fixed Google messages, never text from the URL', /G_MSG\[gm\[1\]\]/.test(page) && !/innerHTML/.test(page.split('Sign in with Google')[1] || ''), 'login.js');
const html = await (await fetch(B + '/app/login.html')).text();
ok('login page: has the Continue with Google button', /id="gg"/.test(html) && /Continue with Google/.test(html), 'login.html');

// ---- limits
let limited = 0;
for (let i = 0; i < 25; i++) { const x = await fetch(B + '/app/api/google/signin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': '10.77.0.1' }, body: '{}' }); if (x.status === 429) limited++; }
ok('limit: one address cannot start more than 20 a minute', limited >= 4, limited);

// ---- clean up the rows we made
sql("DELETE FROM google_states");
done('google-api');
