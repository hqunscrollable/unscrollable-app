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
  assert.equal(no({ client_id: null, for_founder: 'Tabish' }).due, false); // our own posts stay manual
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
