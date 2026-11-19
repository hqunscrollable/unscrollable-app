import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LINK_HOURS, MAX_COMMENTS, isLinkToken, linkExpiry, linkState, cleanQuote, cleanName } from '../../src/review.js';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');
const link = (o = {}) => ({ revoked: 0, version: 2, expires_at: '2026-11-20T11:00:00.000Z', ...o });
const post = (o = {}) => ({ status: 'review', version: 2, approved_version: null, ...o });

test('links last 24 hours', () => {
  assert.equal(LINK_HOURS, 24);
  assert.equal(linkExpiry(NOW), '2026-11-20T12:00:00.000Z');
});
test('isLinkToken: pl_ plus 64 hex characters only', () => {
  assert.equal(isLinkToken('pl_' + 'a'.repeat(64)), true);
  assert.equal(isLinkToken('pl_' + '0123456789abcdef'.repeat(4)), true);
  for (const t of ['', 'pl_', 'pl_' + 'a'.repeat(63), 'pl_' + 'a'.repeat(65), 'pl_' + 'A'.repeat(64), 'xx_' + 'a'.repeat(64), 'pl_' + 'g'.repeat(64), 'pl_' + 'a'.repeat(64) + '\n', null, undefined, 5, ['pl_' + 'a'.repeat(64)], { a: 1 }, "pl_' OR 1=1 --"]) assert.equal(isLinkToken(t), false, String(t).slice(0, 20));
});
test('linkState: open link on a post waiting for approval', () => assert.equal(linkState({ link: link(), post: post(), nowMs: NOW }), 'open'));
test('linkState: expired, revoked, missing', () => {
  assert.equal(linkState({ link: link({ expires_at: '2026-11-19T12:00:00.000Z' }), post: post(), nowMs: NOW }), 'expired');
  assert.equal(linkState({ link: link({ expires_at: '2026-11-19T11:59:59.000Z' }), post: post(), nowMs: NOW }), 'expired');
  assert.equal(linkState({ link: link({ expires_at: 'garbage' }), post: post(), nowMs: NOW }), 'expired');
  assert.equal(linkState({ link: link({ revoked: 1 }), post: post(), nowMs: NOW }), 'revoked');
  assert.equal(linkState({ link: null, post: post(), nowMs: NOW }), 'invalid');
  assert.equal(linkState({ link: link(), post: null, nowMs: NOW }), 'invalid');
});
test('linkState: a newer draft makes the link stale', () => {
  assert.equal(linkState({ link: link(), post: post({ version: 3 }), nowMs: NOW }), 'stale');
  assert.equal(linkState({ link: link(), post: post({ status: 'draft' }), nowMs: NOW }), 'stale');
});
test('linkState: approved and changes asked', () => {
  assert.equal(linkState({ link: link(), post: post({ status: 'approved', approved_version: 2 }), nowMs: NOW }), 'approved');
  assert.equal(linkState({ link: link(), post: post({ status: 'scheduled', approved_version: 2 }), nowMs: NOW }), 'approved');
  assert.equal(linkState({ link: link(), post: post({ status: 'feedback' }), nowMs: NOW }), 'changes');
  assert.equal(linkState({ link: link(), post: post({ status: 'approved', approved_version: 1 }), nowMs: NOW }), 'stale');
});
test('linkState: revoked beats everything, expiry beats stale', () => {
  assert.equal(linkState({ link: link({ revoked: 1, expires_at: '2020-01-01T00:00:00.000Z' }), post: post({ version: 9 }), nowMs: NOW }), 'revoked');
  assert.equal(linkState({ link: link({ expires_at: '2020-01-01T00:00:00.000Z' }), post: post({ version: 9 }), nowMs: NOW }), 'expired');
});
test('cleanQuote keeps only text that is really in the post', () => {
  const body = 'We cut onboarding from three weeks to four days.';
  assert.equal(cleanQuote('three weeks', body), 'three weeks');
  assert.equal(cleanQuote('  three weeks  ', body), 'three weeks');
  for (const q of ['not in the post', '', '   ', null, undefined, 5, ['three weeks'], { a: 1 }, 'x'.repeat(400)]) assert.equal(cleanQuote(q, body), null, String(q).slice(0, 20));
  assert.equal(cleanQuote('a'.repeat(300), 'a'.repeat(300)), 'a'.repeat(300));
  assert.equal(cleanQuote('x', 5), null);
});
test('cleanName: trimmed, no control characters, 80 characters, default Client', () => {
  assert.equal(cleanName('  Nora  '), 'Nora');
  assert.equal(cleanName('No\u0000ra\n'), 'Nora');
  assert.equal(cleanName('x'.repeat(200)).length, 80);
  for (const v of ['', '   ', null, undefined, 5, ['a'], { a: 1 }]) assert.equal(cleanName(v), 'Client', String(v));
  assert.equal(cleanName('<b>Nora</b>'), '<b>Nora</b>');
});
test('comment limit', () => assert.equal(MAX_COMMENTS, 50));
