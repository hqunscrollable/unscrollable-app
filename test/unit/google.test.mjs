// 1.9.15: Sign in with Google. Pure logic, no server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleEndpoints, googleAuthorizeUrl, readIdToken, chooseUser, GOOGLE_SCOPE, GOOGLE_MESSAGES } from '../../src/google.js';

const NOW = Date.parse('2026-12-01T10:00:00Z');
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (claims) => 'e30.' + b64u(claims) + '.sig';
const good = { iss: 'https://accounts.google.com', aud: 'cid', sub: '1234567890', email: 'Ali@Example.com', email_verified: true, name: 'Ali Hamza', nonce: 'n1', exp: NOW / 1000 + 600 };
const read = (c, o = {}) => readIdToken({ id_token: jwt(c) }, { clientId: 'cid', nonce: 'n1', now: NOW, ...o });

test('scope asks for identity only, never Gmail or Drive', () => { assert.equal(GOOGLE_SCOPE, 'openid email profile'); });
test('endpoints: Google by default, test addresses only when they are http(s) urls', () => {
  assert.equal(googleEndpoints({}).auth, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(googleEndpoints({}).token, 'https://oauth2.googleapis.com/token');
  assert.equal(googleEndpoints({ GOOGLE_AUTH_URL: 'http://127.0.0.1:9/a', GOOGLE_TOKEN_URL: 'javascript:alert(1)' }).auth, 'http://127.0.0.1:9/a');
  assert.equal(googleEndpoints({ GOOGLE_TOKEN_URL: 'javascript:alert(1)' }).token, 'https://oauth2.googleapis.com/token');
});
test('authorize url carries code flow, state, nonce, account picker', () => {
  const u = new URL(googleAuthorizeUrl(googleEndpoints({}), { clientId: 'cid', redirectUri: 'https://x/cb', state: 's', nonce: 'n' }));
  const q = u.searchParams;
  assert.equal(q.get('response_type'), 'code'); assert.equal(q.get('client_id'), 'cid'); assert.equal(q.get('redirect_uri'), 'https://x/cb');
  assert.equal(q.get('scope'), GOOGLE_SCOPE); assert.equal(q.get('state'), 's'); assert.equal(q.get('nonce'), 'n'); assert.equal(q.get('prompt'), 'select_account');
});
test('a good id token gives sub, lowercase email and a clean name', () => {
  assert.deepEqual(read(good), { sub: '1234567890', email: 'ali@example.com', name: 'Ali Hamza' });
});
test('id token refusals', () => {
  const bad = (c, o) => assert.equal(read(c, o), null, JSON.stringify(c));
  bad({ ...good, aud: 'other' }); bad({ ...good, iss: 'https://evil.example' }); bad({ ...good, exp: NOW / 1000 - 1 });
  bad({ ...good, nonce: 'zzz' }); bad({ ...good, nonce: undefined }); bad({ ...good, email_verified: false }); bad({ ...good, email_verified: undefined });
  bad({ ...good, email: 'not-an-email' }); bad({ ...good, email: undefined }); bad({ ...good, sub: '../x' }); bad({ ...good, sub: '' });
  bad({ ...good, aud: ['cid', 'other'] });
  assert.equal(read(good, { nonce: 'n2' }), null);
  assert.equal(readIdToken(null, { clientId: 'cid', nonce: 'n1', now: NOW }), null);
  assert.equal(readIdToken({ id_token: 'a.b' }, { clientId: 'cid', nonce: 'n1', now: NOW }), null);
  assert.equal(readIdToken({ id_token: 'a.!!!.c' }, { clientId: 'cid', nonce: 'n1', now: NOW }), null);
  assert.equal(readIdToken({ id_token: 5 }, { clientId: 'cid', nonce: 'n1', now: NOW }), null);
});
test('accepts the older issuer spelling and string email_verified', () => {
  assert.ok(read({ ...good, iss: 'accounts.google.com', email_verified: 'true' }));
});
test('name falls back, is trimmed and capped', () => {
  assert.equal(read({ ...good, name: undefined }).name, 'Google user');
  assert.equal(read({ ...good, name: '  A   B ' }).name, 'A B');
  assert.equal(read({ ...good, name: 'x'.repeat(500) }).name.length, 120);
});

const u = (o) => ({ id: 'u1', role: 'founder', client_id: null, active: 1, email: 'ali@example.com', google_sub: null, locked_until: null, ...o });
const claims = { sub: 'S1', email: 'ali@example.com', name: 'Ali' };
test('chooseUser: match by email the first time and pin the Google id', () => {
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [u()] }, NOW), { user: u(), pin: true });
});
test('chooseUser: after pinning, the Google id decides, even if the email changed', () => {
  const p = u({ google_sub: 'S1', email: 'old@example.com' });
  assert.deepEqual(chooseUser(claims, { bySub: p, byEmail: [] }, NOW), { user: p, pin: false });
});
test('chooseUser: a pinned account refuses a different Google id with the same email', () => {
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [u({ google_sub: 'OTHER' })] }, NOW), { refusal: 'nolink' });
});
test('chooseUser: unknown, shared, client and inactive are refused', () => {
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [] }, NOW), { refusal: 'nolink' });
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [u(), u({ id: 'u2' })] }, NOW), { refusal: 'nolink' });
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [u({ role: 'client' })] }, NOW), { refusal: 'nolink' });   // a client without a client tie
  assert.deepEqual(chooseUser(claims, { bySub: u({ role: 'client', google_sub: 'S1' }), byEmail: [] }, NOW), { refusal: 'nolink' });
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [u({ role: 'admin' })] }, NOW), { refusal: 'nolink' });
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [u({ active: 0 })] }, NOW), { refusal: 'nolink' });
});
test('chooseUser: contractor (team) may sign in', () => {
  assert.equal(chooseUser(claims, { bySub: null, byEmail: [u({ role: 'contractor' })] }, NOW).user.role, 'contractor');
});
test('chooseUser: a locked account is refused', () => {
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [u({ locked_until: '2026-12-01T10:30:00.000Z' })] }, NOW), { refusal: 'locked' });
  assert.ok(chooseUser(claims, { bySub: null, byEmail: [u({ locked_until: '2026-12-01T09:30:00.000Z' })] }, NOW).user);
});
test('fixed messages exist for every refusal and say nothing about who exists', () => {
  for (const k of ['nolink', 'locked', 'expired', 'cancel', 'failed']) assert.ok(GOOGLE_MESSAGES[k] && !/@/.test(GOOGLE_MESSAGES[k]), k);
});
test('chooseUser: a client with a real client tie may sign in', () => {
  const c = u({ role: 'client', client_id: 'cl_1' });
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [c] }, NOW), { user: c, pin: true });
});
test('chooseUser: the same email on a founder and a client is refused, nobody is guessed', () => {
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [u(), u({ id: 'u2', role: 'client', client_id: 'cl_1' })] }, NOW), { refusal: 'nolink' });
});

// 1.9.29: a second Google address for the same person. Each address pins its own Google id.
const two = (o) => u({ email2: 'ali.second@example.com', google_sub2: null, ...o });
const claims2 = { sub: 'S2', email: 'ali.second@example.com', name: 'Ali' };
test('second address: finds the person and pins in the second place', () => {
  const p = two({ google_sub: 'S1' });
  assert.deepEqual(chooseUser(claims2, { bySub: null, byEmail: [p] }, NOW), { user: p, pin: true, slot: 2 });
});
test('second address: the first address still pins in the first place', () => {
  const p = two({ google_sub2: 'S2' });
  assert.deepEqual(chooseUser(claims, { bySub: null, byEmail: [p] }, NOW), { user: p, pin: true });
});
test('second address: pinned to one Google id, another id with that address is refused', () => {
  assert.deepEqual(chooseUser(claims2, { bySub: null, byEmail: [two({ google_sub2: 'OTHER' })] }, NOW), { refusal: 'nolink' });
});
test('second address: refused for a switched-off, locked or shared one', () => {
  assert.deepEqual(chooseUser(claims2, { bySub: null, byEmail: [two({ active: 0 })] }, NOW), { refusal: 'nolink' });
  assert.deepEqual(chooseUser(claims2, { bySub: null, byEmail: [two({ locked_until: '2026-12-01T10:30:00.000Z' })] }, NOW), { refusal: 'locked' });
  assert.deepEqual(chooseUser(claims2, { bySub: null, byEmail: [two(), u({ id: 'u2', email: 'ali.second@example.com' })] }, NOW), { refusal: 'nolink' });
});
