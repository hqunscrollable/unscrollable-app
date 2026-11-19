// Unit tests for src/analytics.js. Every number is checked against a hand count of the fixture below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeAnalytics, stageDurations, pct, mondayOf } from '../../src/analytics.js';

const TODAY = '2026-11-19';   // a Thursday
const L = (o) => ({ id: 'l_' + Math.random(), name: 'x', owner: 'Tabish', stage: 'comment', tag: 'warm', next_due: null, sent_at: null, accepted_at: null, created_at: '2026-11-01 09:00:00', away_reason: null, ...o });
const T = (o) => ({ id: 't_' + Math.random(), title: 't', owner: 'Tabish', status: 'todo', due: null, done_at: null, created_at: '2026-11-01 09:00:00', ...o });
const EV = (lead_id, at, detail, kind = 'stage') => ({ id: Math.random(), lead_id, at, kind, detail });

test('pct rounds, and returns null for an empty base', () => {
  assert.equal(pct(1, 3), 33);
  assert.equal(pct(2, 3), 67);
  assert.equal(pct(0, 5), 0);
  assert.equal(pct(5, 5), 100);
  assert.equal(pct(0, 0), null);
  assert.equal(pct(3, 0), null);
});

test('mondayOf gives the Monday of the week', () => {
  assert.equal(mondayOf('2026-11-19'), '2026-11-16');   // Thursday
  assert.equal(mondayOf('2026-11-16'), '2026-11-16');   // Monday
  assert.equal(mondayOf('2026-11-22'), '2026-11-16');   // Sunday
  assert.equal(mondayOf('2026-11-23'), '2026-11-23');
});

test('empty account: zeros, null rates, empty flag', () => {
  const a = computeAnalytics({ today: TODAY });
  assert.equal(a.empty, true);
  assert.equal(a.leads.total, 0);
  assert.equal(a.leads.accept_rate, null);
  assert.equal(a.leads.booked_rate, null);
  assert.equal(a.tasks.open, 0);
  assert.equal(a.tasks.on_time_rate, null);
  assert.equal(a.followups.overdue, 0);
  assert.equal(a.calendar.weeks.length, 8);
  assert.ok(a.calendar.weeks.every(w => w.count === 0));
  assert.equal(a.calendar.weeks[0].start, '2026-11-16');
  assert.equal(a.clients.total, 0);
});

test('stageDurations: days spent in each stage before moving on', () => {
  // created 1 Nov at "comment", to dm on 4 Nov (3 days), to guide on 10 Nov (6 days), still at guide on 19 Nov
  const lead = L({ id: 'a', stage: 'guide', created_at: '2026-11-01 00:00:00' });
  const evs = [EV('a', '2026-11-04 00:00:00', 'comment to dm'), EV('a', '2026-11-10 00:00:00', 'dm to guide')];
  const d = stageDurations(lead, evs, TODAY);
  assert.deepEqual(d.closed, [{ stage: 'comment', days: 3 }, { stage: 'dm', days: 6 }]);
  assert.equal(d.open.stage, 'guide');
  assert.equal(d.open.days, 9);
});
test('stageDurations: away leads have no open stage; unsorted events are sorted; junk details are skipped', () => {
  const lead = L({ id: 'b', stage: 'away', created_at: '2026-11-01 00:00:00' });
  const evs = [EV('b', '2026-11-05 00:00:00', 'dm to away (no reply)'), EV('b', '2026-11-03 00:00:00', 'comment to dm'), EV('b', '2026-11-04 00:00:00', 'hello', 'note'), EV('b', '2026-11-04 00:00:00', 'garbage', 'stage')];
  const d = stageDurations(lead, evs, TODAY);
  assert.deepEqual(d.closed, [{ stage: 'comment', days: 2 }, { stage: 'dm', days: 2 }]);
  assert.equal(d.open, null);
});
test('stageDurations: no stage events means one open stretch since creation', () => {
  const d = stageDurations(L({ id: 'c', stage: 'sent', created_at: '2026-11-14 12:00:00' }), [], TODAY);
  assert.deepEqual(d.closed, []);
  assert.equal(d.open.stage, 'sent');
  assert.equal(d.open.days, 5);
});

function fixture() {
  const leads = [
    L({ id: 'l1', owner: 'Tabish', stage: 'sent', sent_at: '2026-11-10', next_due: null }),
    L({ id: 'l2', owner: 'Tabish', stage: 'accepted', sent_at: '2026-11-05', accepted_at: '2026-11-09', next_due: '2026-11-19' }),
    L({ id: 'l3', owner: 'Ali', stage: 'dm', sent_at: '2026-11-01', accepted_at: '2026-11-03', next_due: '2026-11-15' }),
    L({ id: 'l4', owner: 'Ali', stage: 'booked', next_due: '2026-11-18', created_at: '2026-11-01 00:00:00' }),
    L({ id: 'l5', owner: 'Mehak', stage: 'away', away_reason: 'no reply', sent_at: '2026-11-02', next_due: '2026-11-10', created_at: '2026-11-01 00:00:00' }),
    L({ id: 'l6', owner: 'Mehak', stage: 'guide', next_due: '2026-11-24', created_at: '2026-11-01 00:00:00' }),
    L({ id: 'l7', owner: 'Tabish', stage: 'comment', next_due: '2026-11-27' }),
    L({ id: 'l8', owner: 'Tabish', stage: 'away', away_reason: 'timing', created_at: '2026-11-01 00:00:00' })
  ];
  const leadEvents = [
    EV('l4', '2026-11-03 00:00:00', 'comment to dm'), EV('l4', '2026-11-06 00:00:00', 'dm to booked'),
    EV('l6', '2026-11-04 00:00:00', 'comment to dm'), EV('l6', '2026-11-07 00:00:00', 'dm to guide'),
    EV('l5', '2026-11-04 00:00:00', 'sent to accepted'), EV('l5', '2026-11-08 00:00:00', 'accepted to away (no reply)'),
    EV('l8', '2026-11-05 00:00:00', 'comment to away (timing)')
  ];
  const tasks = [
    T({ id: 't1', owner: 'Tabish', status: 'todo', due: '2026-11-18' }),                                  // late
    T({ id: 't2', owner: 'Tabish', status: 'doing', due: '2026-11-19' }),                                 // due today, not late
    T({ id: 't3', owner: 'Ali', status: 'blocked', due: '2026-11-10' }),                                  // late and blocked
    T({ id: 't4', owner: 'Ali', status: 'done', due: '2026-11-17', done_at: '2026-11-16T10:00:00.000Z' }),  // on time, done 3 days ago
    T({ id: 't5', owner: 'Mehak', status: 'done', due: '2026-11-10', done_at: '2026-11-12T10:00:00.000Z' }), // late, done 7 days ago
    T({ id: 't6', owner: 'Mehak', status: 'done', due: null, done_at: '2026-10-01T10:00:00.000Z' }),     // no due date, long ago
    T({ id: 't7', owner: 'Everyone', status: 'todo', due: '2026-11-25' })
  ];
  const clients = [{ id: 'c1', owner: 'Ali', stage: 'pilot', next_checkin: '2026-11-20', pilot_end: '2026-12-01' }, { id: 'c2', owner: 'Tabish', stage: 'active', next_checkin: null, pilot_end: null }, { id: 'c3', owner: 'Ali', stage: 'ended', next_checkin: '2026-11-20', pilot_end: null }];
  const events = [
    { id: 'e1', owner: 'Ali', date: '2026-11-19' }, { id: 'e2', owner: 'Everyone', date: '2026-11-19' }, { id: 'e3', owner: 'Tabish', date: '2026-11-23' },
    { id: 'e4', owner: null, date: '2027-01-30' }, { id: 'e5', owner: 'Tabish', date: '2026-11-01' }
  ];
  return { today: TODAY, leads, leadEvents, tasks, clients, events };
}

test('leads: counts, stages, funnel, rates (hand counted)', () => {
  const a = computeAnalytics(fixture());
  assert.equal(a.empty, false);
  assert.equal(a.leads.total, 8);
  assert.equal(a.leads.open, 5);        // not away, not booked: l1 l2 l3 l6 l7
  assert.equal(a.leads.booked, 1);
  assert.equal(a.leads.away, 2);
  assert.deepEqual(a.leads.by_stage, { sent: 1, accepted: 1, comment: 1, dm: 1, guide: 1, audit: 0, booked: 1, away: 2 });
  assert.deepEqual(a.leads.away_reasons, { 'no reply': 1, timing: 1 });
  // accept rate: leads that had a request sent = l1 l2 l3 l5 (4). Accepted = l2 l3 (accepted_at) + l5 (accepted per its stage events) = 3
  assert.equal(a.leads.sent_total, 4);
  assert.equal(a.leads.accepted_total, 3);
  assert.equal(a.leads.accept_rate, 75);
  // funnel: how many leads ever reached each step. Added = 8.
  // reached comment or later: everyone except l1 (sent), l2 (accepted), l5 (accepted then away) = l3 l4 l6 l7 l8 = 5
  // reached dm or later: l3 (dm) l4 (booked) l6 (guide) = 3 ; guide or later: l4 l6 = 2 ; audit or later: l4 = 1 ; booked: l4 = 1
  const f = Object.fromEntries(a.leads.funnel.map(x => [x.stage, x.reached]));
  assert.deepEqual(f, { added: 8, comment: 5, dm: 3, guide: 2, audit: 1, booked: 1 });
  assert.equal(a.leads.booked_rate, 13);   // 1 of 8 = 12.5 rounds to 13
  assert.equal(a.leads.funnel.find(x => x.stage === 'dm').pct_of_prev, 60);   // 3 of 5
});

test('leads: average days in each stage before moving on (closed stretches only)', () => {
  const a = computeAnalytics(fixture());
  // comment: l4 2d, l6 3d, l8 4d = 3.0 ; dm: l4 3d, l6 3d = 3.0 ; sent: l5 3d ; accepted: l5 4d ; guide: none closed
  assert.deepEqual(a.leads.days_in_stage, { sent: 3, accepted: 4, comment: 3, dm: 3, guide: null, audit: null, booked: null });
});

test('tasks: hand count', () => {
  const t = computeAnalytics(fixture()).tasks;
  assert.equal(t.open, 4);
  assert.equal(t.done, 3);
  assert.equal(t.late, 2);
  assert.equal(t.blocked, 1);
  assert.equal(t.done_7d, 2);
  assert.equal(t.done_30d, 2);
  assert.equal(t.on_time_rate, 50);
  assert.deepEqual(t.by_owner, { Tabish: { open: 2, done: 0, late: 1 }, Ali: { open: 1, done: 1, late: 1 }, Mehak: { open: 0, done: 2, late: 0 }, Everyone: { open: 1, done: 0, late: 0 } });
});

test('follow-ups: open leads by due date', () => {
  const f = computeAnalytics(fixture()).followups;
  assert.equal(f.overdue, 1);
  assert.equal(f.due_today, 1);
  assert.equal(f.next_7, 1);
  assert.equal(f.no_date, 1);
  assert.deepEqual(f.by_owner, { Tabish: { overdue: 0, due_today: 1, next_7: 0 }, Ali: { overdue: 1, due_today: 0, next_7: 0 }, Mehak: { overdue: 0, due_today: 0, next_7: 1 } });
});

test('calendar load: eight weeks from this Monday, every kind of date counted once', () => {
  const w = computeAnalytics(fixture()).calendar.weeks;
  assert.deepEqual(w.map(x => x.start), ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04']);
  assert.deepEqual(w.map(x => x.count), [6, 4, 1, 0, 0, 0, 0, 0]);
});

test('clients: totals and stages', () => {
  const c = computeAnalytics(fixture()).clients;
  assert.equal(c.total, 3);
  assert.equal(c.active, 2);
  assert.deepEqual(c.by_stage, { onboarding: 0, pilot: 1, active: 1, review: 0, ended: 1 });
});

test('owner filter narrows everything to one person (tasks and events also include Everyone)', () => {
  const a = computeAnalytics({ ...fixture(), owner: 'Ali' });
  assert.equal(a.owner, 'Ali');
  assert.equal(a.leads.total, 2);
  assert.equal(a.leads.booked, 1);
  assert.equal(a.tasks.open, 2);        // t3 and t7 (Everyone)
  assert.equal(a.tasks.done, 1);
  assert.equal(a.clients.total, 2);
  assert.deepEqual(a.calendar.weeks.map(x => x.count).slice(0, 2), [3, 1]);   // week 1: e1, e2, c1 check-in = 3 ; week 2: t7 (Everyone) = 1 ; l3 is overdue so not counted
});

test('unknown owner values fall back to everyone', () => {
  for (const o of ['Bob', '', null, undefined, "x' OR 1=1", ['Ali'], { a: 1 }, '<b>']) {
    const a = computeAnalytics({ ...fixture(), owner: o });
    assert.equal(a.owner, 'All', JSON.stringify(o));
    assert.equal(a.leads.total, 8);
  }
});

test('bad rows do not crash it (missing fields, odd dates, junk event text)', () => {
  const a = computeAnalytics({
    today: TODAY,
    leads: [{ id: 'z', stage: 'nonsense', owner: null }, L({ id: 'y', created_at: 'garbage' })],
    leadEvents: [{ lead_id: 'y', at: 'garbage', kind: 'stage', detail: 'a to b' }, { lead_id: 'nope', at: '2026-11-01', kind: 'stage', detail: 'dm to guide' }, null],
    tasks: [{ id: 'q' }, T({ due: 'not a date', status: 'weird' })],
    clients: [{ id: 'k', stage: 'strange' }],
    events: [{ id: 'e', date: 'bad' }, null]
  });
  assert.equal(a.leads.total, 2);
  assert.ok(Number.isFinite(a.tasks.open));
  assert.equal(a.calendar.weeks.length, 8);
});

test('output has only plain numbers, strings and nulls (safe to send to the browser)', () => {
  const a = computeAnalytics(fixture());
  const bad = [];
  (function walk(v, path) {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
    if (typeof v === 'number') { if (!Number.isFinite(v)) bad.push(path); return; }
    if (typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], path + '.' + k);
    else bad.push(path);
  })(a, 'a');
  assert.deepEqual(bad, []);
});

// ---------------- Phase 3 (1.8.2): Delivery group ----------------
const P = (o) => ({ id: 'p_' + Math.random(), owner: 'Tabish', status: 'draft', scheduled_date: null, published_at: null, client_id: null, ...o });
const IBX = (o) => ({ id: 'i_' + Math.random(), kind: 'note', read: 0, created_by: 'Tabish', created_at: '2026-11-01 10:00:00', ...o });
function delivery() {
  const posts = [
    P({ id: 'p1', owner: 'Tabish', status: 'draft', scheduled_date: '2026-11-25' }), P({ id: 'p2', owner: 'Ali', status: 'review', scheduled_date: '2026-11-21' }),
    P({ id: 'p3', owner: 'Ali', status: 'feedback', scheduled_date: '2026-11-18' }), P({ id: 'p4', owner: 'Mehak', status: 'approved', scheduled_date: '2026-11-20' }),
    P({ id: 'p5', owner: 'Tabish', status: 'scheduled', scheduled_date: '2026-11-17' }), P({ id: 'p6', owner: 'Ali', status: 'published', scheduled_date: '2026-11-10', published_at: '2026-11-10T09:00:00.000Z' }),
    P({ id: 'p7', owner: 'Tabish', status: 'published', scheduled_date: '2026-09-01', published_at: '2026-09-01T09:00:00.000Z' }), P({ id: 'p8', owner: 'Ali', status: 'draft', client_id: 'c1' })
  ];
  const inbox = [IBX({ id: 'i1', kind: 'reply', created_at: '2026-11-18 10:00:00' }), IBX({ id: 'i2', kind: 'feedback', created_by: 'Ali', created_at: '2026-11-10 10:00:00' }),
    IBX({ id: 'i3', kind: 'approved', read: 1, created_at: '2026-11-19 08:00:00' }), IBX({ id: 'i4', kind: 'note', read: 1, created_at: '2026-10-01 10:00:00' })];
  const leads = [{ id: 'lA', owner: 'Ali', stage: 'booked', created_at: '2026-11-01 00:00:00' }, { id: 'lB', owner: 'Tabish', stage: 'dm', created_at: '2026-11-01 00:00:00' }, { id: 'lC', owner: 'Mehak', stage: 'away', created_at: '2026-11-01 00:00:00' }];
  const audits = [{ id: 'a1', lead_id: 'lA', logged: 1, created_by: 'Ali', created_at: '2026-11-15 10:00:00' }, { id: 'a2', lead_id: 'lB', logged: 1, created_by: 'Tabish', created_at: '2026-11-18 10:00:00' }, { id: 'a3', lead_id: 'lC', logged: 0, created_by: 'Mehak', created_at: '2026-10-01 10:00:00' }];
  const templates = [{ id: 't1', owner: 'Tabish', status: 'approved' }, { id: 't2', owner: 'Both', status: 'draft' }, { id: 't3', owner: 'Ali', status: 'draft' }];
  const clients = [{ id: 'c1', owner: 'Ali', stage: 'pilot', next_checkin: '2026-11-18', pilot_end: '2026-11-30' }, { id: 'c2', owner: 'Ali', stage: 'active', next_checkin: '2026-11-20', pilot_end: null }, { id: 'c3', owner: 'Ali', stage: 'ended', next_checkin: '2026-11-01', pilot_end: null }];
  return { today: TODAY, posts, inbox, leads, audits, templates, clients };
}

test('empty account: delivery blocks are zeros and null rates', () => {
  const a = computeAnalytics({ today: TODAY });
  assert.equal(a.posts.total, 0); assert.equal(a.posts.late, 0); assert.equal(a.inbox.unread, 0); assert.equal(a.audits.total, 0);
  assert.equal(a.audits.booked_rate, null); assert.equal(a.templates.total, 0); assert.equal(a.clients.overdue_checkin, 0);
  assert.deepEqual(a.posts.by_status, { draft: 0, review: 0, feedback: 0, approved: 0, scheduled: 0, published: 0 });
});

test('posts: hand count', () => {
  const p = computeAnalytics(delivery()).posts;
  assert.equal(p.total, 8);
  assert.deepEqual(p.by_status, { draft: 2, review: 1, feedback: 1, approved: 1, scheduled: 1, published: 2 });
  assert.equal(p.late, 2);          // p3 (18 Nov, feedback) and p5 (17 Nov, scheduled) are past their date and not published
  assert.equal(p.due_7d, 3);        // p1 25 Nov, p2 21 Nov, p4 20 Nov
  assert.equal(p.published_30d, 1); // p6 only
  assert.equal(p.unscheduled, 1);   // p8 has no date
});

test('inbox: hand count', () => {
  const i = computeAnalytics(delivery()).inbox;
  assert.equal(i.total, 4); assert.equal(i.unread, 2); assert.equal(i.last_7d, 2);
  assert.deepEqual(i.by_kind, { reply: 1, feedback: 1, approved: 1, note: 1 });
});

test('audits: hand count, and how many audited leads booked a call', () => {
  const a = computeAnalytics(delivery()).audits;
  assert.equal(a.total, 3); assert.equal(a.logged, 2); assert.equal(a.last_30d, 2);
  assert.equal(a.booked_after, 1); assert.equal(a.booked_rate, 33);
});

test('templates and clients extras: hand count', () => {
  const d = computeAnalytics(delivery());
  assert.deepEqual({ t: d.templates.total, a: d.templates.approved, d: d.templates.draft }, { t: 3, a: 1, d: 2 });
  assert.equal(d.clients.overdue_checkin, 1);     // c1 (18 Nov); c3 is ended
  assert.equal(d.clients.pilot_ending_14d, 1);    // c1 ends 30 Nov
});

test('scheduled posts add to the calendar load, published ones do not', () => {
  const w = computeAnalytics({ today: TODAY, posts: delivery().posts }).calendar.weeks.map((x) => x.count);
  assert.deepEqual(w, [4, 1, 0, 0, 0, 0, 0, 0]);   // week of 16 Nov: p2 p3 p4 p5. week of 23 Nov: p1
});

test('owner filter narrows delivery numbers', () => {
  const a = computeAnalytics({ ...delivery(), owner: 'Ali' });
  assert.equal(a.posts.total, 4);          // p2 p3 p6 p8
  assert.equal(a.templates.total, 2);      // t2 (Both) and t3 (Ali)
  assert.equal(a.inbox.total, 1);          // i2
  assert.equal(a.audits.total, 1);         // a1
});

test('delivery blocks survive junk rows', () => {
  const a = computeAnalytics({ today: TODAY, posts: [null, { status: 'weird' }, { id: 'x', status: 'draft', scheduled_date: 'bad' }], inbox: [{ kind: 'zzz' }], audits: [{ lead_id: 'none' }], templates: [{}] });
  assert.equal(a.posts.total, 2); assert.ok(Number.isFinite(a.audits.total));   // the null row is dropped
});
