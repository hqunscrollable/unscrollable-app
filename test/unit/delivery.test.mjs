import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POST_TYPES, refLabel, isValidTimeZone, approvedCurrent, POST_STATUS, canMove, editEffect, isLinkedInUrl, cleanFixes, buildAudit, TEMPLATE_KINDS, INBOX_KINDS, statusLabel } from '../../src/delivery.js';

test('post statuses are the six in order', () => {
  assert.deepEqual(POST_STATUS, ['draft', 'review', 'feedback', 'approved', 'scheduled', 'published']);
  assert.equal(statusLabel('review'), 'Sent for approval');
  assert.equal(statusLabel('nope'), 'nope');
});

test('canMove: the allowed status moves, nothing else', () => {
  const ok = [['draft', 'review'], ['feedback', 'review'], ['feedback', 'draft'], ['review', 'approved'], ['review', 'feedback'], ['review', 'draft'],
    ['approved', 'scheduled'], ['approved', 'published'], ['approved', 'draft'], ['scheduled', 'published'], ['scheduled', 'approved']];
  for (const [a, b] of ok) assert.equal(canMove(a, b), true, a + ' to ' + b);
  const no = [['draft', 'approved'], ['draft', 'published'], ['draft', 'scheduled'], ['published', 'draft'], ['published', 'approved'], ['published', 'published'], ['review', 'published'], ['review', 'scheduled'],
    ['feedback', 'approved'], ['approved', 'review'], ['draft', 'draft'], ['draft', 'nonsense'], ['nonsense', 'draft'], ['draft', null], [undefined, 'draft'], ['draft', ['review']], ['draft', { a: 1 }]];
  for (const [a, b] of no) assert.equal(canMove(a, b), false, JSON.stringify([a, b]));
});

test('editEffect: published posts are locked, edits to reviewed or approved text send the post back to draft', () => {
  assert.deepEqual(editEffect('published', true), { allowed: false, status: 'published' });
  assert.deepEqual(editEffect('published', false), { allowed: false, status: 'published' });
  assert.deepEqual(editEffect('draft', true), { allowed: true, status: 'draft' });
  assert.deepEqual(editEffect('feedback', true), { allowed: true, status: 'feedback' });
  for (const s of ['review', 'approved', 'scheduled']) {
    assert.deepEqual(editEffect(s, true), { allowed: true, status: 'draft' }, s);
    assert.deepEqual(editEffect(s, false), { allowed: true, status: s }, s + ' unchanged text keeps the status');
  }
});

test('isLinkedInUrl accepts https LinkedIn links only', () => {
  for (const u of ['https://www.linkedin.com/posts/abc-123', 'https://linkedin.com/feed/update/urn:li:activity:1', 'https://uk.linkedin.com/posts/x']) assert.equal(isLinkedInUrl(u), true, u);
  for (const u of ['http://www.linkedin.com/posts/x', 'https://evil.com/?https://linkedin.com/', 'https://linkedin.com.evil.com/x', 'javascript:alert(1)', 'https://www.linkedin.com/posts/a b', 'https://www.linkedin.com/', '', null, undefined, 5, ['https://www.linkedin.com/posts/x'], 'https://www.linkedin.com/posts/' + 'a'.repeat(400)]) assert.equal(isLinkedInUrl(u), false, String(u).slice(0, 40));
});

test('cleanFixes keeps three trimmed strings', () => {
  assert.deepEqual(cleanFixes([' a ', 'b', 'c', 'd']), ['a', 'b', 'c']);
  assert.deepEqual(cleanFixes(['a']), ['a', '', '']);
  assert.deepEqual(cleanFixes('nope'), ['', '', '']);
  assert.deepEqual(cleanFixes(null), ['', '', '']);
  assert.deepEqual(cleanFixes([1, { a: 1 }, ['x']]), ['', '', '']);
  assert.equal(cleanFixes(['x'.repeat(500)])[0].length, 300);
});

test('buildAudit writes the one-pager text', () => {
  const t = buildAudit({ name: 'Anna Berg', company: 'Berg Co', fixes: ['Banner', 'Headline', ''], angle: 'Open with the price page' });
  assert.equal(t, 'Profile audit for Anna Berg (Berg Co)\n\nThree fixes\n1. Banner\n2. Headline\n3. [add]\n\nOutbound angle\nOpen with the price page');
  assert.match(buildAudit({ name: 'X', company: '', fixes: ['', '', ''], angle: '' }), /^Profile audit for X\n/);
  assert.match(buildAudit({ name: 'X', company: '', fixes: ['', '', ''], angle: '' }), /Outbound angle\n\[add\]$/);
});

test('template and inbox kinds', () => {
  assert.deepEqual(TEMPLATE_KINDS, ['First reply', 'Welcome', 'Follow-up', 'Audit', 'Other']);
  assert.deepEqual(INBOX_KINDS, ['reply', 'feedback', 'approved', 'note']);
});

test('post types (1.9.8: seven types)', () => assert.deepEqual(POST_TYPES, ['text', 'link', 'static', 'motion', 'gif', 'video', 'carousel']));
test('refLabel pads to four digits', () => {
  assert.equal(refLabel(42), 'PO-0042'); assert.equal(refLabel(1), 'PO-0001'); assert.equal(refLabel(12345), 'PO-12345');
  for (const v of [0, -1, null, undefined, 'x', 1.5]) assert.equal(refLabel(v), 'PO-????', String(v));
});
test('isValidTimeZone accepts real zones only', () => {
  for (const z of ['Asia/Karachi', 'Europe/Copenhagen', 'America/New_York', 'UTC']) assert.equal(isValidTimeZone(z), true, z);
  for (const z of ['', 'Mars/Base', 'x'.repeat(200), null, undefined, 5, ['UTC'], { a: 1 }, 'Asia/Karachi; DROP']) assert.equal(isValidTimeZone(z), false, String(z).slice(0, 20));
});
test('approvedCurrent: approval counts only for the draft that was approved', () => {
  assert.equal(approvedCurrent({ status: 'approved', version: 2, approved_version: 2 }), true);
  assert.equal(approvedCurrent({ status: 'scheduled', version: 2, approved_version: 2 }), true);
  assert.equal(approvedCurrent({ status: 'approved', version: 3, approved_version: 2 }), false);
  assert.equal(approvedCurrent({ status: 'approved', version: 2, approved_version: null }), false);
  assert.equal(approvedCurrent({}), false);
  assert.equal(approvedCurrent(null), false);
});

// 1.9.32: auto-save keeps typing on the same draft while it is still being written, so drafts are not counted per keystroke
import { keepDraft, AUTOSAVE_MINUTES } from '../../src/delivery.js';
test('auto-save writes into the open draft: ours, not sent, not approved, the same writer, recent', () => {
  const now = Date.parse('2026-12-11T10:00:00Z'), at = '2026-12-11T09:50:00Z';
  const post = { status: 'draft', version: 3, sent_version: 2, approved_version: null };
  const last = { by: 'Tabish', source: 'us', at };
  assert.equal(AUTOSAVE_MINUTES, 30);
  assert.equal(keepDraft(post, last, 'Tabish', now), true);
  assert.equal(keepDraft({ ...post, status: 'feedback' }, last, 'Tabish', now), true);
  assert.equal(keepDraft(post, last, 'Ali', now), false, 'someone else wrote the last draft');
  assert.equal(keepDraft(post, { ...last, source: 'client' }, 'Tabish', now), false, 'the client\'s own draft is never written over');
  assert.equal(keepDraft({ ...post, sent_version: 3 }, last, 'Tabish', now), false, 'this draft went to the client');
  assert.equal(keepDraft({ ...post, approved_version: 3 }, last, 'Tabish', now), false, 'this draft was approved');
  for (const s of ['review', 'approved', 'scheduled', 'published']) assert.equal(keepDraft({ ...post, status: s }, last, 'Tabish', now), false, s);
  assert.equal(keepDraft(post, { ...last, at: '2026-12-11T09:20:00Z' }, 'Tabish', now), false, 'older than 30 minutes: a new draft');
  assert.equal(keepDraft(post, null, 'Tabish', now), false);
  assert.equal(keepDraft(post, { ...last, at: 'nonsense' }, 'Tabish', now), false);
});
