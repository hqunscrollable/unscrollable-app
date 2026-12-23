// 1.9.49: fetch the latest LinkedIn photo of everyone whose LinkedIn is connected. Which connections are tried, and what is left out. Pure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { photoTargets } from '../../src/linkedin.js';

const NOW = Date.parse('2026-12-20T10:00:00Z');
const day = (n) => new Date(NOW + n * 864e5).toISOString();
const row = (o = {}) => ({ owner_kind: 'user', owner_id: 'u1', who: 'Tabish Hassan', token_enc: 'enc', expires_at: day(30), ...o });

test('a live connection is tried', () => {
  const r = photoTargets([row()], NOW);
  assert.equal(r.go.length, 1); assert.deepEqual(r.skipped, []);
});
test('an expired or unreadable connection is skipped with its reason, never tried', () => {
  const r = photoTargets([row({ expires_at: day(-1), who: 'Katarzyna' }), row({ owner_id: 'u2', expires_at: 'nonsense', who: 'Ali' }), row({ owner_id: 'u3', expires_at: null, who: 'Mehak' }), row({ owner_id: 'u4', token_enc: '', who: 'Moiz' })], NOW);
  assert.equal(r.go.length, 0);
  assert.deepEqual(r.skipped.map((s) => [s.who, s.why]), [['Katarzyna', 'expired'], ['Ali', 'expired'], ['Mehak', 'expired'], ['Moiz', 'not connected']]);
});
test('only founders and clients, nothing else', () => {
  const r = photoTargets([row({ owner_kind: 'lead' }), row({ owner_kind: 'client', owner_id: 'c1', who: 'K' }), row({ owner_kind: '__proto__' }), null, undefined, 5], NOW);
  assert.deepEqual(r.go.map((x) => x.owner_kind), ['client']);
});
test('at most 20 are tried in one go; the rest wait for next time', () => {
  const rows = Array.from({ length: 25 }, (_, i) => row({ owner_id: 'u' + i, who: 'P' + i }));
  const r = photoTargets(rows, NOW);
  assert.equal(r.go.length, 20); assert.equal(r.skipped.length, 5); assert.ok(r.skipped.every((s) => s.why === 'later'));
});
test('a name is plain text, trimmed and short; no name becomes Someone', () => {
  const r = photoTargets([row({ who: '  ' + 'x'.repeat(500) }), row({ owner_id: 'u2', who: null }), row({ owner_id: 'u3', who: 7 })], NOW);
  assert.equal(r.go[0].who.length, 120); assert.equal(r.go[1].who, 'Someone'); assert.equal(r.go[2].who, 'Someone');
});
test('not a list, no crash', () => {
  for (const bad of [null, undefined, 'x', {}, 5]) assert.deepEqual(photoTargets(bad, NOW), { go: [], skipped: [] });
});
