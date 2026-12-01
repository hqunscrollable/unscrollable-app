// 1.9.13: a client's own space. How long a client stays signed in, checking a post she suggests,
// when an approved scheduled post goes out by itself, and the message that carries an approval link.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionEnd, cleanSuggestion, suggestTitle, dueToPublish, AUTO_LATE_HOURS, approvalMessage, whatsappLink, SUGGEST_PER_DAY } from '../../src/clientspace.js';

const DAY = 864e5, t0 = Date.parse('2026-11-29T10:00:00Z');

test('a founder stays at most 90 days; a client renews 90 days every time she opens it, with no limit', () => {
  assert.equal(sessionEnd({ role: 'founder', createdMs: t0, nowMs: t0 + 10 * DAY }), t0 + 40 * DAY);   // 30 more days
  assert.equal(sessionEnd({ role: 'founder', createdMs: t0, nowMs: t0 + 80 * DAY }), t0 + 90 * DAY);   // capped
  assert.equal(sessionEnd({ role: 'client', createdMs: t0, nowMs: t0 + 400 * DAY }), t0 + 490 * DAY);  // a year on, still signed in
  assert.equal(sessionEnd({ role: 'contractor', createdMs: t0, nowMs: t0 + 89 * DAY }), t0 + 90 * DAY);
});

test('a suggested post: a day from today on, words, and an optional time', () => {
  const today = '2026-11-29';
  assert.equal(JSON.stringify(cleanSuggestion({ date: '2026-12-02', text: '  My idea\nmore  ', time: '09:30' }, today).v), JSON.stringify({ date: '2026-12-02', text: 'My idea\nmore', time: '09:30' }));
  assert.equal(cleanSuggestion({ date: '2026-11-29', text: 'today is fine' }, today).v.time, null);
  assert.match(cleanSuggestion({ date: '2026-11-28', text: 'x' }, today).err, /past/);
  assert.match(cleanSuggestion({ date: '2028-01-01', text: 'x' }, today).err, /year/);
  assert.match(cleanSuggestion({ date: '2026-02-30', text: 'x' }, today).err, /day/);
  assert.match(cleanSuggestion({ date: '2026-12-02', text: '   ' }, today).err, /Write/);
  assert.match(cleanSuggestion({ date: '2026-12-02', text: 'x'.repeat(3001) }, today).err, /3,000/);
  assert.match(cleanSuggestion({ date: '2026-12-02', text: 'x', time: '25:00' }, today).err, /time/);
  assert.match(cleanSuggestion({ date: '2026-12-02', text: ['x'] }, today).err, /Write/);
  assert.ok(cleanSuggestion(null, today).err);
  assert.equal(SUGGEST_PER_DAY, 20);
});

test('the title we see for her idea', () => {
  assert.equal(suggestTitle('  \nOpen to work is not a strategy.\nMore text', '2026-12-02'), 'Open to work is not a strategy.');
  assert.equal(suggestTitle('x'.repeat(200), '2026-12-02').length, 80);
  assert.equal(suggestTitle('', '2026-12-02'), 'Idea for 2 Dec');
});

const ready = { status: 'scheduled', client_id: 'c1', version: 3, approved_version: 3, scheduled_date: '2026-12-02', post_time: '09:00', tz: 'Europe/Warsaw', li_started_at: null, li_unsure: 0, auto_tries: 0 };
const at = (iso) => Date.parse(iso);
test('an approved scheduled client post goes out once its time has come', () => {
  assert.equal(dueToPublish(ready, at('2026-12-02T07:59:00Z')).due, false);   // 08:59 in Warsaw
  assert.equal(dueToPublish(ready, at('2026-12-02T08:00:00Z')).due, true);    // 09:00 in Warsaw
  assert.equal(dueToPublish(ready, at('2026-12-02T10:00:00Z')).due, true);
});
test('it never goes out on its own when anything is not right', () => {
  const no = (p, iso = '2026-12-02T09:00:00Z') => dueToPublish({ ...ready, ...p }, at(iso));
  assert.equal(no({ approved_version: 2 }).due, false);                  // she approved an older draft
  assert.equal(no({ approved_version: null }).due, false);
  assert.equal(no({ status: 'approved' }).due, false);                   // not scheduled
  assert.equal(no({ client_id: null, for_founder: null }).due, false);   // a post that belongs to nobody never goes out
  assert.equal(no({ client_id: null, for_founder: null }).why, 'not_a_scheduled_post');
  assert.equal(no({ post_time: null }).due, false);                      // no time, no automatic posting
  assert.equal(no({ post_time: null }).why, 'no_time');
  assert.equal(no({ li_unsure: 1 }).due, false);                         // a past try may have gone out
  assert.equal(no({ li_started_at: '2026-12-02T08:58:00Z' }).due, false); // going out right now
  assert.equal(no({ auto_tries: 3 }).due, false);                        // tried three times, a person looks
  const late = no({}, '2026-12-03T09:00:01Z');
  assert.equal(late.due, false); assert.equal(late.why, 'too_late');     // more than a day late: ask, do not post
  assert.equal(AUTO_LATE_HOURS, 24);
});
test('no time zone on the post means Pakistan time', () => {
  assert.equal(dueToPublish({ ...ready, tz: null }, at('2026-12-02T04:00:00Z')).due, true);   // 09:00 in Karachi
  assert.equal(dueToPublish({ ...ready, tz: null }, at('2026-12-02T03:59:00Z')).due, false);
});

test('the approval message and its WhatsApp link', () => {
  const m = approvalMessage({ client: 'Katarzyna Slezak', url: 'https://unscrollable.studio/app/r/pl_abc', title: 'Open to <b>work</b>' });
  assert.match(m, /^Hi Katarzyna,/);
  assert.ok(m.includes('https://unscrollable.studio/app/r/pl_abc'));
  assert.ok(m.includes('Open to <b>work</b>'));   // plain text, WhatsApp shows it as typed
  assert.match(m, /24 hours/);
  const w = whatsappLink(m);
  assert.ok(w.startsWith('https://wa.me/?text='));
  assert.equal(decodeURIComponent(w.slice('https://wa.me/?text='.length)), m);
});

// ---- 1.9.16: our own posts go out by themselves too, at their time, with no approval
const own = { status: 'scheduled', client_id: null, for_founder: 'Tabish', version: 1, approved_version: null, scheduled_date: '2026-12-02', post_time: '09:00', tz: 'Europe/Warsaw', li_started_at: null, li_unsure: 0, auto_tries: 0, updated_at: '2026-12-01T10:00:00.000Z' };
test('an own scheduled post goes out once its time has come, with no approval', () => {
  assert.equal(dueToPublish(own, at('2026-12-02T07:59:00Z')).due, false);
  assert.equal(dueToPublish(own, at('2026-12-02T08:00:00Z')).due, true);
  assert.equal(dueToPublish(own, at('2026-12-02T10:00:00Z')).due, true);
});
test('an own post is only trusted if it was set up before its time', () => {
  // scheduled (or edited) at 09:30 for a 09:00 slot: it never goes out by surprise, a person decides
  const late = dueToPublish({ ...own, updated_at: '2026-12-02T08:30:00.000Z' }, at('2026-12-02T09:00:00Z'));
  assert.equal(late.due, false); assert.equal(late.why, 'scheduled_after_time');
  assert.equal(dueToPublish({ ...own, updated_at: '2026-12-02T07:59:59.000Z' }, at('2026-12-02T08:00:00Z')).due, true);
  assert.equal(dueToPublish({ ...own, updated_at: undefined }, at('2026-12-02T09:00:00Z')).due, true);   // no stamp on an old row: the other guards still apply
});
test('an own post stops for the same reasons a client post does', () => {
  const no = (x, iso = '2026-12-02T09:00:00Z') => dueToPublish({ ...own, ...x }, at(iso));
  assert.equal(no({ status: 'draft' }).due, false);
  assert.equal(no({ status: 'approved' }).due, false);
  assert.equal(no({ status: 'published' }).due, false);
  assert.equal(no({ post_time: null }).why, 'no_time');
  assert.equal(no({ li_unsure: 1 }).why, 'unsure');
  assert.equal(no({ li_started_at: '2026-12-02T08:58:00Z' }).why, 'sending');
  assert.equal(no({ auto_tries: 3 }).why, 'tries');
  assert.equal(no({}, '2026-12-03T09:00:01Z').why, 'too_late');
  assert.equal(no({ scheduled_date: 'nonsense' }).due, false);
});
test('a client post still needs her approval, an own post never asks for one', () => {
  assert.equal(dueToPublish({ ...ready, approved_version: null }, at('2026-12-02T09:00:00Z')).due, false);
  assert.equal(dueToPublish({ ...own, approved_version: null }, at('2026-12-02T09:00:00Z')).due, true);
});
