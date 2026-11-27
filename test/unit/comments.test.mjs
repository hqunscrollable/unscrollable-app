// 1.9.5: Comments with set times. Pure rules only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMMENT_MAX, TEXT_MAX, AFTER_MAX, NUDGE_MINUTES, cleanPlan, dueAt, commentState, whatToSend } from '../../src/comments.js';

test('limits: 5 comments, 1,250 characters, up to a day after live, nudge after 30 minutes', () => {
  assert.deepEqual([COMMENT_MAX, TEXT_MAX, AFTER_MAX, NUDGE_MINUTES], [5, 1250, 1440, 30]);
});
test('cleanPlan: keeps a good plan, trimmed and numbered', () => {
  assert.deepEqual(cleanPlan([{ text: '  First!  ', after_min: 2, pin: true }, { text: 'Second', after_min: 60 }]),
    { v: [{ n: 1, text: 'First!', after_min: 2, pin: true }, { n: 2, text: 'Second', after_min: 60, pin: false }] });
  assert.deepEqual(cleanPlan([]), { v: [] });
});
test('cleanPlan: refuses what LinkedIn or the reminder could not use', () => {
  const E = (x) => cleanPlan(x).err;
  assert.equal(E(null), 'Send a list of comments.');
  assert.equal(E({ text: 'a' }), 'Send a list of comments.');
  assert.equal(E(new Array(6).fill({ text: 'a', after_min: 1 })), 'Up to 5 comments per post.');
  assert.equal(E([{ text: '   ', after_min: 1 }]), 'Comment 1 is empty.');
  assert.equal(E([{ text: 5, after_min: 1 }]), 'Comment 1 is empty.');
  assert.equal(E([{ text: 'x'.repeat(1251), after_min: 1 }]), 'Comment 1 is longer than 1,250 characters.');
  for (const m of [-1, 1441, 1.5, '5', null, undefined, NaN]) assert.equal(E([{ text: 'a', after_min: m }]), 'Comment 1 needs minutes after live, from 0 to 1440.', String(m));
  assert.equal(E([{ text: 'a', after_min: 1, pin: true }, { text: 'b', after_min: 2, pin: true }]), 'Only one comment can be pinned.');
  assert.equal(E([{ text: 'a', after_min: 1, pin: 'yes' }]), 'Comment 1: pin must be yes or no.');
  assert.equal(E(['a']), 'Comment 1 is empty.');
});
test('dueAt: live time plus the minutes', () => {
  assert.equal(dueAt('2026-11-28T10:00:00.000Z', 2), '2026-11-28T10:02:00.000Z');
  assert.equal(dueAt('2026-11-28T10:00:00.000Z', 0), '2026-11-28T10:00:00.000Z');
  assert.equal(dueAt(null, 2), null);
});
const LIVE = '2026-11-28T10:00:00.000Z', at = (m) => Date.parse(LIVE) + m * 60000;
test('commentState: waiting, due, done; a pin needs the pinned tick too', () => {
  const c = { after_min: 5, pin: 0, done_at: null, pinned_at: null };
  assert.equal(commentState(c, null, at(100)), 'waiting');
  assert.equal(commentState(c, LIVE, at(4)), 'waiting');
  assert.equal(commentState(c, LIVE, at(5)), 'due');
  assert.equal(commentState({ ...c, done_at: LIVE }, LIVE, at(6)), 'done');
  assert.equal(commentState({ ...c, pin: 1, done_at: LIVE }, LIVE, at(6)), 'pin');
  assert.equal(commentState({ ...c, pin: 1, done_at: LIVE, pinned_at: LIVE }, LIVE, at(6)), 'done');
});
test('whatToSend: remind what is due once, nudge what is still open 30 minutes later', () => {
  const rows = [
    { id: 'a', after_min: 2, published_at: LIVE, reminded_at: null, nudged_at: null, done_at: null },
    { id: 'b', after_min: 60, published_at: LIVE, reminded_at: null, nudged_at: null, done_at: null },
    { id: 'c', after_min: 0, published_at: LIVE, reminded_at: LIVE, nudged_at: null, done_at: null },
    { id: 'd', after_min: 0, published_at: LIVE, reminded_at: LIVE, nudged_at: null, done_at: LIVE },
    { id: 'e', after_min: 0, published_at: LIVE, reminded_at: LIVE, nudged_at: LIVE, done_at: null },
    { id: 'f', after_min: 0, published_at: null, reminded_at: null, nudged_at: null, done_at: null },
    { id: 'g', after_min: 0, pin: 1, published_at: LIVE, reminded_at: LIVE, nudged_at: null, done_at: LIVE, pinned_at: null }
  ];
  assert.deepEqual(whatToSend(rows, at(10)), { remind: ['a'], nudge: [] });
  assert.deepEqual(whatToSend(rows, at(31)), { remind: ['a'], nudge: ['c', 'g'] });
  assert.deepEqual(whatToSend(rows, at(61)), { remind: ['a', 'b'], nudge: ['c', 'g'] });
});
test('whatToSend: a comment never reminded is not nudged in the same run', () => {
  const rows = [{ id: 'a', after_min: 0, published_at: LIVE, reminded_at: null, nudged_at: null, done_at: null }];
  assert.deepEqual(whatToSend(rows, at(500)), { remind: ['a'], nudge: [] });
});
