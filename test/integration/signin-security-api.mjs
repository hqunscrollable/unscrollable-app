// 1.9.26 Sign-in hardening. The holes found in the security review, each as a check:
//  - a stolen session could turn two-factor off (or swap it) without the password
//  - a stolen session could make new recovery codes through /2fa/enable without the password
//  - a two-factor code could be used twice inside its 30 seconds
//  - wrong passwords sent at the same moment slipped past the lock
//  - no limit per address: an unknown ID always said 401, a known one said 429 (tells who has an account)
//  - 5 wrong tries from anyone locked the real person out
//  - a login ID sent as a list was read as text and signed in
//  - no limit per address on forgot password and on the reset link
// Each test uses its own made-up addresses (cf-connecting-ip, passed through by the local server), so they never block each other.
import { ok, done, login, call, sqlRows, sql, PW, B } from '../helpers.mjs';
import { totpNow } from '../../src/crypto.js';

const run = Date.now().toString(36);
const ipn = Math.floor(Math.random() * 200);
let ipc = 0;
const ip = () => '198.51.' + ipn + '.' + (++ipc);           // a fresh address each time we need one
const tab = (await login('tabish')).cookie;

async function person(loginId) {
  const r = await call(tab, 'POST', '/admin/users', { login_id: loginId, name: 'Sec ' + loginId, role: 'founder' });
  await call('', 'POST', '/reset', { token: r.j.path.split('#')[1], password: PW });
  return { id: r.j.id, login: loginId, cookie: (await login(loginId)).cookie };
}
async function signin(loginId, password, address, more = {}) {
  const r = await fetch(B + '/app/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': address }, body: JSON.stringify({ login_id: loginId, password, ...more }) });
  let j = null; try { j = await r.json(); } catch { /* none */ }
  const set = (r.headers.getSetCookie ? r.headers.getSetCookie() : []).join(';');
  return { s: r.status, j, session: /uns_app=[0-9a-f]{20,}/.test(set) };
}
const cred = (uid) => sqlRows("SELECT totp_enabled, totp_secret_enc, failed_count, locked_until FROM credentials WHERE user_id = '" + uid + "'")[0];
const soon = (secret) => totpNow(secret, Date.now() + 30000);   // the next step's code: allowed for clock drift, and newer than any code used so far

// ---- 1. two-factor setup when two-factor is already on
const P = await person('secp' + run);
let r = await call(P.cookie, 'POST', '/2fa/setup', {});
ok('first setup (two-factor off): no password needed, gives a secret', r.s === 200 && /^[A-Z2-7]{16,}$/.test(r.j.secret || ''), r);
const S1 = r.j.secret;
r = await call(P.cookie, 'POST', '/2fa/enable', { code: await totpNow(S1) });
ok('turn it on with a code', r.s === 200 && Array.isArray(r.j.codes) && r.j.codes.length === 10, r);
const codes1 = r.j.codes;
const before = cred(P.id);
r = await call(P.cookie, 'POST', '/2fa/setup', {});
ok('two-factor on: setup without the password is refused', r.s === 403, r);
ok('... and two-factor is still on with the same secret', cred(P.id).totp_enabled === 1 && cred(P.id).totp_secret_enc === before.totp_secret_enc, cred(P.id));
r = await call(P.cookie, 'POST', '/2fa/setup', { current: 'wrong-pass-123456' });
ok('two-factor on: setup with a wrong password is refused', r.s === 403 && cred(P.id).totp_enabled === 1 && cred(P.id).totp_secret_enc === before.totp_secret_enc, r.s);
r = await call(P.cookie, 'POST', '/2fa/enable', { code: await soon(S1) });
ok('a stolen session cannot make new recovery codes through enable', r.s === 400 && !(r.j && r.j.codes), r);
r = await signin(P.login, PW, ip(), { code: codes1[0] });
ok('the old recovery codes still work after that try', r.s === 200, r);
r = await call(P.cookie, 'POST', '/2fa/setup', { current: PW });
ok('with the password: a new secret to scan', r.s === 200 && !!r.j.secret && r.j.secret !== S1, r.s);
const S2 = r.j.secret;
ok('... but nothing changes until the new code is typed', cred(P.id).totp_enabled === 1 && cred(P.id).totp_secret_enc === before.totp_secret_enc, cred(P.id));
r = await signin(P.login, PW, ip(), { code: await soon(S1) });
ok('the old authenticator still signs in while the new one waits', r.s === 200 && r.session, r);
r = await call(P.cookie, 'POST', '/2fa/enable', { code: '000000' });
ok('a wrong code does not switch', r.s === 400 && cred(P.id).totp_secret_enc === before.totp_secret_enc, r.s);
r = await call(P.cookie, 'POST', '/2fa/enable', { code: await totpNow(S2) });
ok('the new code switches to the new secret', r.s === 200 && Array.isArray(r.j.codes) && cred(P.id).totp_secret_enc !== before.totp_secret_enc && cred(P.id).totp_enabled === 1, r);
sql("UPDATE credentials SET totp_last_step = NULL WHERE user_id = '" + P.id + "'");
r = await signin(P.login, PW, ip(), { code: await totpNow(S1) });
ok('the old authenticator no longer works', r.s === 401 && !r.session, r);
r = await signin(P.login, PW, ip(), { code: codes1[1] });
ok('the old recovery codes no longer work', r.s === 401 && !r.session, r);

// ---- 2. a two-factor code works once
sql("UPDATE credentials SET totp_last_step = NULL, failed_count = 0 WHERE user_id = '" + P.id + "'");
const a1 = ip();
const c2 = await totpNow(S2);
r = await signin(P.login, PW, a1, { code: c2 }); ok('a fresh code signs in', r.s === 200 && r.session, r);
r = await signin(P.login, PW, a1, { code: c2 }); ok('the same code a second time is refused', r.s === 401 && !r.session, r);
r = await signin(P.login, PW, ip(), { code: c2 }); ok('the same code from another address is refused too', r.s === 401 && !r.session, r);
sql("UPDATE credentials SET totp_last_step = NULL, failed_count = 0 WHERE user_id = '" + P.id + "'");
const c3 = await totpNow(S2);
const pair = await Promise.all([signin(P.login, PW, ip(), { code: c3 }), signin(P.login, PW, ip(), { code: c3 })]);
ok('the same code sent twice at once: only one gets in', pair.filter((x) => x.s === 200).length === 1, pair.map((x) => x.s));
r = await signin(P.login, PW, ip(), { code: await soon(S2) }); ok('a newer code still works', r.s === 200, r);
r = await call(P.cookie, 'POST', '/2fa/enable', { code: await totpNow(S2) });
ok('enable with no setup waiting: refused', r.s === 400, r);

// ---- 3. many wrong passwords at once from one address
const Q = await person('secq' + run);
const qa = ip();
const burst = await Promise.all(Array.from({ length: 12 }, () => signin(Q.login, 'wrong-pass-' + run, qa)));
ok('12 wrong passwords at once: every answer is 401 or 429', burst.every((x) => x.s === 401 || x.s === 429), burst.map((x) => x.s));
ok('... and the later ones are stopped', burst.filter((x) => x.s === 429).length >= 6, burst.map((x) => x.s));
ok('... at most 5 were counted on the account', (cred(Q.id).failed_count || 0) <= 5 && !cred(Q.id).locked_until, cred(Q.id));
r = await signin(Q.login, PW, qa); ok('the right password from that address now waits (429)', r.s === 429 && !r.session, r);
r = await signin(Q.login, PW, ip()); ok('the real person from another address still gets in', r.s === 200 && r.session, r);

// ---- 4. an unknown ID and a real one look the same
const ua = ip(), ka = ip(), R = await person('secr' + run);
const unk = [], kno = [];
for (let i = 0; i < 6; i++) unk.push(await signin('nobody' + run, 'wrong-pass-' + run, ua));
for (let i = 0; i < 6; i++) kno.push(await signin(R.login, 'wrong-pass-' + run, ka));
ok('unknown ID: 5 times 401, then 429', unk.slice(0, 5).every((x) => x.s === 401) && unk[5].s === 429, unk.map((x) => x.s));
ok('real ID: 5 times 401, then 429', kno.slice(0, 5).every((x) => x.s === 401) && kno[5].s === 429, kno.map((x) => x.s));
ok('the same words in both answers', JSON.stringify(unk.map((x) => x.j)) === JSON.stringify(kno.map((x) => x.j)), [unk[5].j, kno[5].j]);
r = await signin(R.login, PW, ip()); ok('5 wrong tries from one address do not lock the real person out', r.s === 200 && r.session, r);

// ---- 5. the account lock still stops guessing from many addresses
const Z = await person('secz' + run);
for (let i = 0; i < 5; i++) { const a = ip(); await signin(Z.login, 'wrong-pass-' + run, a); await signin(Z.login, 'wrong-pass-' + run, a); }
r = await signin(Z.login, PW, ip()); ok('10 wrong tries from 5 addresses lock the account', r.s === 429 && !r.session, r);
ok('... the lock is written once', !!cred(Z.id).locked_until, cred(Z.id));
const zlog = sqlRows("SELECT COUNT(*) AS n FROM activity_log WHERE actor = '" + Z.login + "' AND action = 'login_failed' AND detail = 'locked'")[0].n;
ok('... and logged as locked once', zlog === 1, zlog);

// ---- 6. a good sign-in clears the count for that address
const ga = ip(), G = await person('secg' + run);
for (let i = 0; i < 4; i++) await signin(G.login, 'wrong-pass-' + run, ga);
r = await signin(G.login, PW, ga); ok('4 wrong then right: in', r.s === 200, r);
for (let i = 0; i < 4; i++) await signin(G.login, 'wrong-pass-' + run, ga);
r = await signin(G.login, PW, ga); ok('and again 4 wrong then right: in (the count started over)', r.s === 200, r);

// ---- 7. odd shapes in the sign-in form
for (const v of [[G.login], { a: G.login }, 123, true]) {
  r = await signin(v, PW, ip()); ok('login ID as ' + JSON.stringify(v).slice(0, 20) + ': refused, no session', (r.s === 400 || r.s === 401) && !r.session, r);
}
for (const v of [[PW], { a: PW }, 123]) {
  r = await signin(G.login, v, ip()); ok('password as ' + JSON.stringify(v).slice(0, 20) + ': refused, no session', (r.s === 400 || r.s === 401) && !r.session, r);
}
r = await signin('<img src=x onerror=alert(1)>', PW, ip()); ok('HTML as the login ID: 401, nothing echoed', r.s === 401 && !/<img/.test(JSON.stringify(r.j)), r);
r = await signin('x'.repeat(5000), 'y'.repeat(5000), ip()); ok('5000 character ID and password: 401, never 500', r.s === 401, r.s);
r = await fetch(B + '/app/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip() }, body: JSON.stringify({ login_id: G.login, password: PW }) });
ok('no x-uns header: 403', r.status === 403, r.status);
r = await fetch(B + '/app/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', origin: 'https://evil.example', 'cf-connecting-ip': ip() }, body: JSON.stringify({ login_id: G.login, password: PW }) });
ok('foreign origin: 403', r.status === 403, r.status);

// ---- 8. two-factor pages: who may call them
r = await call('', 'POST', '/2fa/setup', {}); ok('signed out: setup is 401', r.s === 401, r.s);
r = await call('uns_app=' + 'c'.repeat(64), 'POST', '/2fa/setup', {}); ok('made-up session: setup is 401', r.s === 401, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/2fa/setup', {}, { authorization: 'Bearer ' + tk }); ok('Claude token: setup is 403', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(P.cookie, 'POST', '/2fa/setup', { current: ['x'] }); ok('password as a list: 403, nothing changes', r.s === 403 && cred(P.id).totp_enabled === 1, r.s);

// ---- 8b. a stolen session cannot guess the current password over and over
const W = await person('secw' + run), wr = [];
for (let i = 0; i < 6; i++) wr.push((await call(W.cookie, 'POST', '/password', { current: 'guess-' + i, new: 'brand-new-pass-123456' })).s);
ok('5 wrong current passwords: 403 each, then 429', wr.slice(0, 5).every((s) => s === 403) && wr[5] === 429, wr);
r = await call(W.cookie, 'POST', '/me/email', { current: PW, email: 'w@example.com' });
ok('... the right one now waits too, on every page that asks for it', r.s === 429, r.s);
sql("DELETE FROM auth_tries WHERE kind = 'pw' AND k = 'u:" + W.id + "'");
r = await call(W.cookie, 'POST', '/2fa/setup', {}); ok('(two-factor off: setup still needs no password)', r.s === 200, r.s);

// ---- 9. forgot password: a limit per address
const F = await person('secf' + run);
sql("UPDATE users SET email = 'secf" + run + "@example.com' WHERE id = '" + F.id + "'");
const fa = ip();
for (let i = 0; i < 5; i++) await call('', 'POST', '/forgot', { login_id: 'nobody' + i + run }, { 'cf-connecting-ip': fa });
r = await call('', 'POST', '/forgot', { login_id: F.login }, { 'cf-connecting-ip': fa });
const mails = () => sqlRows("SELECT COUNT(*) AS n FROM reset_tokens WHERE via = 'mail' AND user_id = '" + F.id + "'")[0].n;
ok('after 5 requests from one address the 6th sends nothing', r.s === 200 && r.j.ok === true && mails() === 0, [r.s, mails()]);
r = await call('', 'POST', '/forgot', { login_id: F.login }, { 'cf-connecting-ip': ip() });
ok('the same request from another address works', r.s === 200 && mails() === 1, mails());

// ---- 10. reset link: a limit per address on wrong links
const ra = ip(), rs = [];
for (let i = 0; i < 21; i++) rs.push((await call('', 'POST', '/reset', { token: 'f'.repeat(48), password: 'new-pass-1234567' }, { 'cf-connecting-ip': ra })).s);
ok('20 wrong reset links: 400 each, then 429', rs.slice(0, 20).every((s) => s === 400) && rs[20] === 429, rs);
r = await call('', 'POST', '/reset', { token: 'f'.repeat(48), password: 'new-pass-1234567' }, { 'cf-connecting-ip': ip() });
ok('another address still gets the normal answer', r.s === 400, r.s);

done('sign-in security');
