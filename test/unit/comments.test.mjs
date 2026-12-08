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

// ---- 1.9.17: the app posts the comment itself when LinkedIn lets it, and falls back to the reminder when not
import { commentRequest, commentVerdict, blockedRecently, BLOCKED_HOURS, commentConnProblem } from '../../src/comments.js';
test('commentRequest: the LinkedIn address and body for one comment on a live post', () => {
  const r = commentRequest({ postUrn: 'urn:li:share:7000000000000000001', memberId: 'abc123', text: '  Thanks all!  ' });
  assert.equal(r.path, '/socialActions/urn%3Ali%3Ashare%3A7000000000000000001/comments');
  assert.deepEqual(r.body, { actor: 'urn:li:person:abc123', object: 'urn:li:share:7000000000000000001', message: { text: 'Thanks all!' } });
  assert.ok(commentRequest({ postUrn: 'urn:li:ugcPost:123', memberId: 'm', text: 'x' }));
});
test('commentRequest: refuses anything that is not a real post, member or text', () => {
  const ok = { postUrn: 'urn:li:share:123', memberId: 'm', text: 'hi' };
  assert.ok(commentRequest(ok));
  for (const bad of [{ postUrn: null }, { postUrn: 'urn:li:share:../x' }, { postUrn: 'urn:li:person:1' }, { postUrn: 'https://evil.example' }, { memberId: '' }, { memberId: 'a/b' }, { memberId: 'x'.repeat(200) }, { text: '' }, { text: '   ' }, { text: 5 }, { text: 'x'.repeat(1251) }])
    assert.equal(commentRequest({ ...ok, ...bad }), null, JSON.stringify(bad).slice(0, 40));
});
test('commentVerdict: what each LinkedIn answer means', () => {
  for (const s of [200, 201]) assert.equal(commentVerdict(s), 'ok');
  for (const s of [401, 403]) assert.equal(commentVerdict(s), 'blocked');      // no permission for comments, or the connection is gone
  assert.equal(commentVerdict(429), 'throttled');
  for (const s of [400, 404, 409, 422]) assert.equal(commentVerdict(s), 'refused');
  for (const s of [500, 502, 503]) assert.equal(commentVerdict(s), 'down');
  assert.equal(commentVerdict(0), 'down'); assert.equal(commentVerdict(undefined), 'down');
});
test('blockedRecently: after LinkedIn says no, do not try again for a day', () => {
  const now = Date.parse('2026-12-02T10:00:00Z');
  assert.equal(BLOCKED_HOURS, 24);
  assert.equal(blockedRecently('2026-12-02T09:00:00.000Z', now), true);
  assert.equal(blockedRecently('2026-12-01T10:00:01.000Z', now), true);
  assert.equal(blockedRecently('2026-12-01T09:59:59.000Z', now), false);
  assert.equal(blockedRecently(null, now), false);
  assert.equal(blockedRecently('nonsense', now), false);
});
test('commentConnProblem: a connection that can post can comment, others say why not', () => {
  const now = Date.parse('2026-12-02T10:00:00Z'), good = { member_id: 'abc', scope: 'openid,profile,email,w_member_social', expires_at: '2027-01-01T00:00:00Z' };
  assert.equal(commentConnProblem(good, now), null);
  assert.match(commentConnProblem(null, now), /not connected/);
  assert.match(commentConnProblem({ ...good, expires_at: '2026-12-01T00:00:00Z' }, now), /ran out/);
  assert.match(commentConnProblem({ ...good, scope: 'openid profile email' }, now), /sign-in only/);
  assert.match(commentConnProblem({ ...good, member_id: '' }, now), /member id/);
});

import { autoCommentProblem } from '../../src/comments.js';
test('autoCommentProblem: a comment is only posted by itself when it is switched on and, for a client, approved', () => {
  assert.equal(autoCommentProblem({ auto_comments: 1, client_id: null }), null);                                   // our own post, switched on
  assert.equal(autoCommentProblem({ auto_comments: 0, client_id: null }), 'not_switched_on');                      // not switched on: the reminder only
  assert.equal(autoCommentProblem({ auto_comments: null, client_id: 'c1', approved_version: 2, version: 2 }), 'not_switched_on');
  assert.equal(autoCommentProblem({ auto_comments: 1, client_id: 'c1', approved_version: 2, version: 2 }), null);   // client post: switched on and approved
  assert.equal(autoCommentProblem({ auto_comments: 1, client_id: 'c1', approved_version: 1, version: 2 }), 'client_not_approved');
  assert.equal(autoCommentProblem({ auto_comments: 1, client_id: 'c1', approved_version: null, version: 1 }), 'client_not_approved');
  assert.equal(autoCommentProblem(null), 'not_switched_on');
});

// 1.9.29.1: keep LinkedIn's own words when it refuses a comment, so we know why, with nothing secret in them.
import { refusalReason } from '../../src/comments.js';
const denied = JSON.stringify({ status: 403, serviceErrorCode: 100, code: 'ACCESS_DENIED', message: 'Not enough permissions to access: partnerApiSocialActions.CREATE.20260901' });
test('refusal: status, code and message from LinkedIn', () => {
  assert.equal(refusalReason(403, denied), '403 ACCESS_DENIED: Not enough permissions to access: partnerApiSocialActions.CREATE.20260901');
});
test('refusal: no body, junk body and non-text fields do not crash', () => {
  assert.equal(refusalReason(403, ''), '403');
  assert.equal(refusalReason(500, undefined), '500');
  assert.equal(refusalReason(403, '{"message":{"a":1},"code":7}'), '403');
  assert.equal(refusalReason(403, 'null'), '403');
  assert.equal(refusalReason(502, '<html><body><h1>Bad gateway</h1></body></html>'), '502 Bad gateway');
});
test('refusal: tokens never stay in it', () => {
  const tok = 'AQV' + 'x9_-'.repeat(20);
  const a = refusalReason(422, JSON.stringify({ message: 'rejected (seen with ' + tok + ') Bearer abc.def' }), [tok]);
  assert.ok(!a.includes(tok) && !a.includes('abc.def') && a.includes('[hidden]'), a);
  assert.ok(!refusalReason(422, 'unknown long secret ' + tok).includes(tok));
});
test('refusal: no markup or line breaks, and short', () => {
  const a = refusalReason(403, JSON.stringify({ message: 'bad <img src=x onerror=alert(1)>\n\n' + 'word '.repeat(500) }));
  assert.ok(!/[<>\n]/.test(a) && a.length <= 210, a);
});
