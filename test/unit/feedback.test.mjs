// 1.9.31: the client's change notes, read back from the Inbox, so they show on the post itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parseFeedback, feedbackOf, openNote, statusTone } from '../../src/feedback.js';

const it = (text, extra = {}) => ({ id: 'ib_1', kind: 'feedback', post_id: 'po_1', text, created_at: '2026-12-10T09:00:00Z', ...extra });

test('a change asked on the client door: who, which draft, the note, where', () => {
  const f = parseFeedback(it('PO-0035 "Warpped 2026": Katarzyna Slezak asked for changes on draft 1 on the client door: Update it please, I have 60 more followers'));
  assert.deepEqual({ ...f }, { id: 'ib_1', who: 'Katarzyna Slezak', draft: 1, note: 'Update it please, I have 60 more followers', via: 'client door', at: '2026-12-10T09:00:00Z' });
});
test('a change asked on the approval link', () => {
  const f = parseFeedback(it('PO-0007 "A story": Sam asked for changes on draft 3: Shorter first line'));
  assert.equal(f.who, 'Sam'); assert.equal(f.draft, 3); assert.equal(f.note, 'Shorter first line'); assert.equal(f.via, 'approval link');
});
test('a change we logged by hand has no note, but still counts', () => {
  const f = parseFeedback(it('PO-0009 "Hello": changes asked, draft 2 (logged by Ali)'));
  assert.equal(f.who, 'Ali'); assert.equal(f.draft, 2); assert.equal(f.note, ''); assert.equal(f.via, 'logged');
});
test('a title with a colon and quotes in it does not confuse the reader', () => {
  const f = parseFeedback(it('PO-0010 "Why: "this" works": Ana asked for changes on draft 2 on the client door: Say: less'));
  assert.equal(f.who, 'Ana'); assert.equal(f.note, 'Say: less');
});
test('a note that repeats the phrase keeps all of it', () => {
  const f = parseFeedback(it('PO-0011 "T": Bo asked for changes on draft 4: Bo asked for changes on draft 9: no'));
  assert.equal(f.who, 'Bo'); assert.equal(f.draft, 4); assert.equal(f.note, 'Bo asked for changes on draft 9: no');
});
test('comments, approvals, notes and bad rows are not change notes', () => {
  assert.equal(parseFeedback(it('PO-0001 "T": Sam left a comment on the client door: nice')), null);
  assert.equal(parseFeedback(it('PO-0001 "T": draft 1 approved by Sam', { kind: 'approved' })), null);
  assert.equal(parseFeedback(it('anything', { kind: 'note' })), null);
  assert.equal(parseFeedback(null), null);
  assert.equal(parseFeedback({ kind: 'feedback', text: 42 }), null);
  assert.equal(parseFeedback(it('random feedback text')), null);
});
test('the notes of one post, newest first; other posts kept apart', () => {
  const rows = [
    it('PO-1 "T": A asked for changes on draft 1: one', { id: 'a', created_at: '2026-12-01T00:00:00Z' }),
    it('PO-1 "T": A asked for changes on draft 2: two', { id: 'b', created_at: '2026-12-03T00:00:00Z' }),
    it('PO-2 "U": B asked for changes on draft 1: other', { id: 'c', post_id: 'po_2' }),
    it('PO-1 "T": A left a comment: hi', { id: 'd' })
  ];
  const m = feedbackOf(rows);
  assert.deepEqual(m.po_1.map((x) => x.note), ['two', 'one']);
  assert.deepEqual(m.po_2.map((x) => x.note), ['other']);
  assert.equal(Object.keys(m).length, 2);
});
test('the open note shows only while the post waits on us after a change request', () => {
  const list = [{ note: 'two', draft: 2 }, { note: 'one', draft: 1 }];
  assert.equal(openNote({ status: 'feedback' }, list).note, 'two');
  assert.equal(openNote({ status: 'draft' }, list), null);
  assert.equal(openNote({ status: 'review' }, list), null);
  assert.equal(openNote({ status: 'feedback' }, []), null);
  assert.equal(openNote({ status: 'feedback' }, undefined), null);
});
test('one colour per status, late wins over everything but live', () => {
  assert.equal(statusTone({ status: 'draft' }), 'draft');
  assert.equal(statusTone({ status: 'feedback' }), 'changes');
  assert.equal(statusTone({ status: 'review' }), 'waiting');
  assert.equal(statusTone({ status: 'approved' }), 'ready');
  assert.equal(statusTone({ status: 'scheduled' }), 'ready');
  assert.equal(statusTone({ status: 'published' }), 'live');
  assert.equal(statusTone({ status: 'draft', scheduled_date: '2026-12-01' }, '2026-12-11'), 'late');
  assert.equal(statusTone({ status: 'published', scheduled_date: '2026-12-01' }, '2026-12-11'), 'live');
  assert.equal(statusTone({ status: 'weird' }), 'draft');
});
test('the screens use the same colour rule as the server', () => {
  const ctx = { window: {} };
  runInNewContext(readFileSync(new URL('../../public/app/js/editorview.js', import.meta.url), 'utf8'), ctx);
  const E = ctx.window.UNSEditor;
  for (const p of [{ status: 'draft' }, { status: 'feedback' }, { status: 'review' }, { status: 'approved' }, { status: 'published' }, { status: 'review', scheduled_date: '2026-01-01' }])
    assert.equal(E.tone(p, '2026-12-11'), statusTone(p, '2026-12-11'));
});
test('1.9.31: no screen gets the numbers strip on top any more, only Analytics has numbers', () => {
  const a = readFileSync(new URL('../../public/app/js/analytics.js', import.meta.url), 'utf8');
  assert.equal(/\n\s*wrap\('/.test(a), false, 'analytics.js still wraps screens with the numbers strip');
});
