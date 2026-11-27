// 1.9.3: LinkedIn connect and Sign in with LinkedIn. Pure logic, no server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SCOPES, STATE_MINUTES, TICKET_MINUTES, WARN_DAYS, NOT_LINKED, isRandomValue, endpoints, authorizeUrl,
  stateProblem, readTokenAnswer, readUserinfo, expiryOf, connectionStatus, signinRefusal, findSigninLink, ticketProblem, scrub
} from '../../src/linkedin.js';

const NOW = Date.parse('2026-11-28T10:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const H = 'a'.repeat(64), H2 = 'b'.repeat(64);

test('scopes: sign-in never asks for the posting permission, connect does', () => {
  assert.equal(SCOPES.signin, 'openid profile email');
  assert.ok(!SCOPES.signin.includes('w_member_social'));
  assert.equal(SCOPES.connect, 'openid profile email w_member_social');
  assert.equal(STATE_MINUTES, 10); assert.equal(TICKET_MINUTES, 5); assert.equal(WARN_DAYS, 7);
});
test('the not linked message says nothing about who exists', () => {
  assert.equal(NOT_LINKED, 'This LinkedIn is not linked to an account here. Sign in with your password, then link it in My account.');
});
test('isRandomValue: 64 lowercase hex only', () => {
  assert.equal(isRandomValue(H), true);
  for (const v of ['', 'a'.repeat(63), 'A'.repeat(64), H + 'a', null, 5, [H], 'g'.repeat(64)]) assert.equal(isRandomValue(v), false, String(v));
});
test('endpoints: LinkedIn by default, test servers only through config, never junk', () => {
  const d = endpoints({});
  assert.equal(d.auth, 'https://www.linkedin.com/oauth/v2/authorization');
  assert.equal(d.token, 'https://www.linkedin.com/oauth/v2/accessToken');
  assert.equal(d.userinfo, 'https://api.linkedin.com/v2/userinfo');
  assert.equal(d.revoke, 'https://www.linkedin.com/oauth/v2/revoke');
  assert.equal(d.api, 'https://api.linkedin.com/rest');   // 1.9.4: posting
  assert.equal(endpoints({ LINKEDIN_API_URL: 'http://127.0.0.1:8796/rest' }).api, 'http://127.0.0.1:8796/rest');
  const t = endpoints({ LINKEDIN_AUTH_URL: 'http://localhost:8796/authorize', LINKEDIN_TOKEN_URL: 'javascript:alert(1)' });
  assert.equal(t.auth, 'http://localhost:8796/authorize');
  assert.equal(t.token, 'https://www.linkedin.com/oauth/v2/accessToken');
});
test('authorizeUrl: carries client id, our callback, the scope for the purpose and the state', () => {
  const u = new URL(authorizeUrl(endpoints({}), { clientId: 'cid', redirectUri: 'https://unscrollable.studio/app/api/linkedin/callback', state: H, purpose: 'signin' }));
  assert.equal(u.origin + u.pathname, 'https://www.linkedin.com/oauth/v2/authorization');
  assert.equal(u.searchParams.get('response_type'), 'code');
  assert.equal(u.searchParams.get('client_id'), 'cid');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://unscrollable.studio/app/api/linkedin/callback');
  assert.equal(u.searchParams.get('scope'), 'openid profile email');
  assert.equal(u.searchParams.get('state'), H);
  const c = new URL(authorizeUrl(endpoints({}), { clientId: 'cid', redirectUri: 'x', state: H, purpose: 'connect' }));
  assert.equal(c.searchParams.get('scope'), SCOPES.connect);
  assert.throws(() => authorizeUrl(endpoints({}), { clientId: 'cid', redirectUri: 'x', state: H, purpose: 'other' }));
});
test('stateProblem: purpose, expiry, one use, this browser', () => {
  const row = { purpose: 'signin', browser_hash: H, expires_at: iso(NOW + 60e3), used_at: null };
  assert.equal(stateProblem(row, { purpose: 'signin', browserHash: H, now: NOW }), null);
  assert.equal(stateProblem(null, { purpose: 'signin', browserHash: H, now: NOW }), 'missing');
  assert.equal(stateProblem({ ...row, used_at: iso(NOW) }, { purpose: 'signin', browserHash: H, now: NOW }), 'used');
  assert.equal(stateProblem({ ...row, expires_at: iso(NOW - 1) }, { purpose: 'signin', browserHash: H, now: NOW }), 'expired');
  assert.equal(stateProblem(row, { purpose: 'signin', browserHash: H2, now: NOW }), 'browser');
  assert.equal(stateProblem(row, { purpose: 'signin', browserHash: '', now: NOW }), 'browser');
  assert.equal(stateProblem(row, { purpose: 'signin', browserHash: null, now: NOW }), 'browser');
  assert.equal(stateProblem({ ...row, purpose: 'connect' }, { purpose: 'signin', browserHash: H, now: NOW }), 'purpose', 'a connect state cannot sign anyone in');
});
test('readTokenAnswer: takes a real answer, refuses junk', () => {
  assert.deepEqual(readTokenAnswer({ access_token: 'AQX-1_2.3', expires_in: 5184000, scope: 'openid,profile' }), { token: 'AQX-1_2.3', expiresIn: 5184000, scope: 'openid,profile' });
  assert.equal(readTokenAnswer({ access_token: 'abc' }).expiresIn, null);
  for (const j of [null, [], 'x', {}, { access_token: '' }, { access_token: 5 }, { access_token: 'x'.repeat(5000) }, { access_token: 'a b' }, { error: 'invalid_grant' }]) assert.equal(readTokenAnswer(j), null, JSON.stringify(j));
  assert.equal(readTokenAnswer({ access_token: 'abc', expires_in: 'soon' }).expiresIn, null);
  assert.equal(readTokenAnswer({ access_token: 'abc', scope: { a: 1 } }).scope, '');
});
test('readUserinfo: the member id (sub) is required and plain, the name is cleaned', () => {
  assert.deepEqual(readUserinfo({ sub: 'Ab12-_x', name: 'Ali  Hamza', email: 'a@b.co' }), { sub: 'Ab12-_x', name: 'Ali Hamza' });
  assert.equal(readUserinfo({ sub: 'x', given_name: 'Ali', family_name: 'Hamza' }).name, 'Ali Hamza');
  assert.equal(readUserinfo({ sub: 'x' }).name, 'LinkedIn member');
  assert.equal(readUserinfo({ sub: 'x', name: '<img src=x onerror=alert(1)>' }).name, '<img src=x onerror=alert(1)>', 'kept as text; the screens escape it');
  assert.equal(readUserinfo({ sub: 'x', name: 'y'.repeat(500) }).name.length, 120);
  for (const j of [null, [], {}, { sub: '' }, { sub: 5 }, { sub: 'a b' }, { sub: 'a/b' }, { sub: 'x'.repeat(200) }, { sub: ['x'] }]) assert.equal(readUserinfo(j), null, JSON.stringify(j));
});
test('expiryOf: LinkedIn says how long, otherwise 60 days, kept between 1 hour and 1 year', () => {
  assert.equal(expiryOf(5184000, NOW), iso(NOW + 5184000e3));
  assert.equal(expiryOf(null, NOW), iso(NOW + 60 * 864e5));
  assert.equal(expiryOf(-5, NOW), iso(NOW + 3600e3));
  assert.equal(expiryOf(1e12, NOW), iso(NOW + 366 * 864e5));
});
test('connectionStatus: ok, warns 7 days before, then runs out', () => {
  assert.deepEqual(connectionStatus(null, NOW), { connected: false });
  const row = { name: 'Ali', connected_at: '2026-11-01T00:00:00Z', expires_at: iso(NOW + 30 * 864e5), signin: 1, token_enc: 'secret' };
  const s = connectionStatus(row, NOW);
  assert.equal(s.connected, true); assert.equal(s.state, 'ok'); assert.equal(s.days_left, 30); assert.equal(s.signin, true);
  assert.equal(s.warn_from, iso(NOW + 23 * 864e5));
  assert.ok(!JSON.stringify(s).includes('secret'), 'the token never leaves');
  assert.equal(connectionStatus({ ...row, expires_at: iso(NOW + 7 * 864e5) }, NOW).state, 'soon');
  assert.equal(connectionStatus({ ...row, expires_at: iso(NOW + 8 * 864e5) }, NOW).state, 'ok');
  const gone = connectionStatus({ ...row, expires_at: iso(NOW - 1) }, NOW);
  assert.equal(gone.state, 'expired'); assert.equal(gone.days_left, 0);
  assert.equal(connectionStatus({ ...row, signin: 0 }, NOW).signin, false);
});
test('signinRefusal: same rules as the password door', () => {
  const u = { active: 1, locked_until: null, must_reset: 0 };
  assert.equal(signinRefusal(u, NOW), null);
  assert.equal(signinRefusal(null, NOW), 'inactive');
  assert.equal(signinRefusal({ ...u, active: 0 }, NOW), 'inactive');
  assert.equal(signinRefusal({ ...u, locked_until: iso(NOW + 60e3) }, NOW), 'locked');
  assert.equal(signinRefusal({ ...u, locked_until: iso(NOW - 60e3) }, NOW), null);
  assert.equal(signinRefusal({ ...u, must_reset: 1 }, NOW), 'must_reset');
});
test('findSigninLink: only a person with sign-in on, never a client, exact member id', () => {
  const rows = [
    { owner_kind: 'client', owner_id: 'c1', member_id: 'M1', signin: 1 },
    { owner_kind: 'user', owner_id: 'u2', member_id: 'M2', signin: 0 },
    { owner_kind: 'user', owner_id: 'u3', member_id: 'M3', signin: 1 }
  ];
  assert.equal(findSigninLink(rows, 'M1'), null, 'client connections are for posting only');
  assert.equal(findSigninLink(rows, 'M2'), null, 'switched off');
  assert.equal(findSigninLink(rows, 'M3').owner_id, 'u3');
  assert.equal(findSigninLink(rows, 'm3'), null);
  assert.equal(findSigninLink(rows, ''), null);
  assert.equal(findSigninLink([], 'M3'), null);
});
test('ticketProblem: one use, 5 minutes', () => {
  const t = { expires_at: iso(NOW + TICKET_MINUTES * 60e3), used_at: null };
  assert.equal(ticketProblem(t, NOW), null);
  assert.equal(ticketProblem(null, NOW), 'missing');
  assert.equal(ticketProblem({ ...t, used_at: iso(NOW) }, NOW), 'used');
  assert.equal(ticketProblem({ ...t, expires_at: iso(NOW - 1) }, NOW), 'expired');
});
test('scrub: tokens and codes never reach a log line', () => {
  assert.equal(scrub('bad token AQX123 for code zz9', ['AQX123', 'zz9', '', null]), 'bad token [hidden] for code [hidden]');
  assert.equal(scrub(null, ['x']), '');
  assert.equal(scrub('x'.repeat(500), []).length, 200);
});
