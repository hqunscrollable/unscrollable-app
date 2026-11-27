// site 1.0.0: the launch page at unscrollable.studio. Pure logic only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAUNCH_AT, countdown } from '../../site/public/launch/countdown.js';
import { cleanEmail, cleanSignup, SIGNUP_LIMITS } from '../../site/src/launch.js';

test('launch is 00:00 on 20 December 2026, Pakistan time', () => {
  assert.equal(new Date(LAUNCH_AT).toISOString(), '2026-12-19T19:00:00.000Z');
});
test('countdown splits the time left into days, hours, minutes, seconds', () => {
  const now = LAUNCH_AT - ((21 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000) - 300;
  assert.deepEqual(countdown(now), { d: '21', h: '03', m: '04', s: '05' });
});
test('countdown pads to two digits and keeps three digit days', () => {
  assert.deepEqual(countdown(LAUNCH_AT - 1000), { d: '00', h: '00', m: '00', s: '01' });
  assert.deepEqual(countdown(LAUNCH_AT - 120 * 86400000), { d: '120', h: '00', m: '00', s: '00' });
});
test('countdown is null at and after the launch moment', () => {
  assert.equal(countdown(LAUNCH_AT), null);
  assert.equal(countdown(LAUNCH_AT + 5000), null);
});
test('countdown is null for a broken clock value', () => {
  assert.equal(countdown(NaN), null);
});

test('cleanEmail keeps real addresses, trimmed and lower case', () => {
  assert.equal(cleanEmail('  Katarzyna@Example.COM '), 'katarzyna@example.com');
  assert.equal(cleanEmail('a.b+launch@sub.example.co.uk'), 'a.b+launch@sub.example.co.uk');
});
test('cleanEmail refuses things that are not one plain email address', () => {
  for (const v of ['', 'abc', 'a@b', 'a@b.c', '@example.com', 'a@@example.com', 'a b@example.com', 'a@exa mple.com',
    '<script>@x.com', 'a@example.com\nBcc: x@y.com', 'a@example.com,b@example.com', 'a@example.com;b@example.com', '"a"@example.com',
    'a@.example.com', 'a@example..com', null, undefined, 42, {}, ['a@example.com']]) {
    assert.equal(cleanEmail(v), null, JSON.stringify(v));
  }
});
test('cleanEmail refuses addresses over 254 characters', () => {
  assert.equal(cleanEmail('a'.repeat(64) + '@' + 'b'.repeat(185) + '.com'), null);
  assert.equal(cleanEmail('a'.repeat(65) + '@example.com'), null);
  assert.ok(cleanEmail('a'.repeat(64) + '@example.com'));
});
test('cleanSignup: a filled hidden field marks a bot, the email is then not kept', () => {
  assert.deepEqual(cleanSignup({ email: 'x@example.com', website: 'spam.biz' }), { bot: true });
  assert.deepEqual(cleanSignup({ email: 'x@example.com', website: '' }), { email: 'x@example.com' });
  assert.deepEqual(cleanSignup({ email: 'nope' }), { error: 'Please enter a full email address, like you@company.com.' });
  assert.deepEqual(cleanSignup(null), { error: 'Please enter a full email address, like you@company.com.' });
  assert.deepEqual(cleanSignup('x@example.com'), { error: 'Please enter a full email address, like you@company.com.' });
});
test('signup limits: few per address, a ceiling for everyone, small bodies', () => {
  assert.deepEqual(SIGNUP_LIMITS, { perAddress: 5, perAddressMinutes: 10, allPerHour: 300, maxBody: 2048 });
});
