// 1.9.45 Analytics by time: each number for the last 7, 30 and 90 days, and the same length of time just before it.
// Pure function, hand-counted examples. Today in these tests is 2026-12-18.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computePeriods, PERIOD_RANGES, PERIOD_BUCKETS } from '../../src/analytics.js';

const today = '2026-12-18';
const L = (id, owner, extra = {}) => ({ id, owner, stage: 'sent', sent_at: null, accepted_at: null, created_at: '2026-10-01 10:00:00', ...extra });
const ev = (lead_id, at, detail) => ({ lead_id, at, kind: 'stage', detail });
const P = (id, okey, day, num) => ({ id, okey, published_at: day + 'T09:00:00Z', has_numbers: !!num, ...(num || {}) });
const num = (impressions, reactions, comments = 0, reposts = 0) => ({ impressions, reactions, comments, reposts });

const input = {
  today, owner: 'All',
  leads: [
    L('l1', 'Tabish', { sent_at: '2026-12-17 08:00:00', accepted_at: '2026-12-17 20:00:00', stage: 'booked' }),   // sent now, accepted, booked now
    L('l2', 'Tabish', { sent_at: '2026-12-10 08:00:00' }),                                                          // sent in the time before, never accepted
    L('l3', 'Ali', { sent_at: '2026-12-18 08:00:00' }),                                                             // sent today
    L('l4', 'Ali', { sent_at: '2026-11-01 08:00:00', stage: 'accepted' })                                           // old
  ],
  leadEvents: [
    ev('l1', '2026-12-16 10:00:00', 'accepted to dm'),
    ev('l1', '2026-12-18 07:00:00', 'dm to booked'),
    ev('l4', '2026-12-09 10:00:00', 'accepted to dm')
  ],
  tasks: [
    { id: 't1', owner: 'Tabish', status: 'done', due: '2026-12-17', done_at: '2026-12-16 10:00:00' },   // on time
    { id: 't2', owner: 'Tabish', status: 'done', due: '2026-12-15', done_at: '2026-12-17 10:00:00' },   // late
    { id: 't3', owner: 'Ali', status: 'done', due: null, done_at: '2026-12-17 10:00:00' }                // no due date: not counted for on time
  ],
  posts: [
    P('p1', 'Tabish', '2026-12-15', num(1500, 100)),
    P('p2', 'Tabish', '2026-12-16', num(500, 20)),
    P('p3', 'Ali', '2026-12-17', null),                    // live, no numbers yet
    P('p4', 'Ali', '2026-12-05', num(900, 9))               // in the time before
  ],
  comments: [
    { day: '2026-12-18', by: 'Tabish' }, { day: '2026-12-18', by: 'Tabish' }, { day: '2026-12-12', by: 'Ali' },
    { day: '2026-12-11', by: 'Ali' }, { day: '2026-12-01', by: 'Ali' }
  ]
};

test('the ranges and how many chart steps each has', () => {
  assert.deepEqual(PERIOD_RANGES, [7, 30, 90]);
  assert.deepEqual(PERIOD_BUCKETS, { 7: 7, 30: 10, 90: 12 });
});

test('outreach counts by the day each thing happened, this time and the time before', () => {
  const r = computePeriods(input).ranges['7'];
  assert.equal(r.sent.v, 2); assert.equal(r.sent.p, 1);                       // l1 and l3 now, l2 before
  assert.equal(r.acc.v, 50); assert.equal(r.acc.p, 0);                         // 1 of 2 accepted now; 0 of 1 before
  assert.equal(r.dm.v, 1); assert.equal(r.dm.p, 1);                            // l1 reached a DM on the 16th; l4's was on the 9th, the time before
  assert.equal(r.call.v, 1); assert.equal(r.call.p, 0);                        // l1 booked today
  assert.equal(r.sent.n, 3, 'three requests behind it');
});

test('the time before is the same length straight before, and the edges are exact', () => {
  const r = computePeriods(input).ranges['7'];
  const edge = computePeriods({ today, leads: [L('a', 'Ali', { sent_at: '2026-12-12 01:00:00' }), L('b', 'Ali', { sent_at: '2026-12-11 23:59:00' }), L('c', 'Ali', { sent_at: '2026-12-19 01:00:00' })] }).ranges['7'];
  assert.equal(edge.sent.v, 1, 'the 12th is the first day of 7, the 11th is not, tomorrow is not');
  assert.equal(edge.sent.p, 1, 'the 11th is the last day of the time before');
});

test('content: impressions, engagement, posts published and the best post', () => {
  const r = computePeriods(input).ranges['7'];
  assert.equal(r.imp.v, 2000); assert.equal(r.imp.p, 900);
  assert.equal(r.eng.v, 6); assert.equal(r.eng.p, 1);                           // 120 of 2000; 9 of 900
  assert.equal(r.pub.v, 3, 'a live post without numbers is still a published post'); assert.equal(r.pub.p, 1);
  assert.equal(r.best.v, 1500); assert.equal(r.best.p, 900);
  assert.equal(r.imp.n, 3, 'only posts with numbers are behind impressions');
});

test('work: finished on time and watchlist comments', () => {
  const r = computePeriods(input).ranges['7'];
  assert.equal(r.ont.v, 50); assert.equal(r.ont.n, 2, 'a task with no due date is not counted');
  assert.equal(r.cm.v, 3); assert.equal(r.cm.p, 1);
});

test('the wider ranges count more', () => {
  const r = computePeriods(input).ranges['30'];
  assert.equal(r.sent.v, 3, 'l1, l2, l3 are inside 30 days');
  assert.equal(r.cm.v, 5);
});

test('a chart series has the right number of steps and adds up to the count', () => {
  const x = computePeriods(input).ranges;
  assert.equal(x['7'].sent.s.length, 7); assert.equal(x['30'].sent.s.length, 10); assert.equal(x['90'].sent.s.length, 12);
  assert.equal(x['7'].sent.s.reduce((a, b) => a + b, 0), x['7'].sent.v);
  assert.equal(x['30'].cm.s.reduce((a, b) => a + b, 0), x['30'].cm.v);
  assert.equal(x['7'].sent.s[6], 1, 'today is the last step');
  assert.equal(x['7'].best.s[3], 1500, 'the 15th is the fourth day of 12 to 18');
});

test('a rate with nothing under it is null, never zero', () => {
  const r = computePeriods({ today }).ranges['7'];
  for (const k of ['acc', 'eng', 'ont', 'best']) assert.equal(r[k].v, null, k);
  for (const k of ['sent', 'dm', 'call', 'imp', 'pub', 'cm']) assert.equal(r[k].v, 0, k);
  assert.ok(r.acc.s.every((v) => v === null));
});

test('one person: only their rows, and the split by person is only on the team answer', () => {
  const all = computePeriods(input), ali = computePeriods({ ...input, owner: 'Ali' });
  assert.equal(ali.ranges['7'].sent.v, 1); assert.equal(ali.ranges['7'].pub.v, 1); assert.equal(ali.ranges['7'].cm.v, 1);
  assert.equal(ali.by, undefined);
  assert.deepEqual(Object.keys(all.by), ['Tabish', 'Ali', 'Mehak']);
  assert.equal(all.by.Tabish['7'].sent.v, 1); assert.equal(all.by.Ali['7'].sent.v, 1); assert.equal(all.by.Mehak['7'].sent.v, 0);
  assert.equal(all.by.Tabish['7'].sent.s, undefined, 'the split carries no chart, to stay small');
  const sum = ['Tabish', 'Ali', 'Mehak'].reduce((a, o) => a + all.by[o]['7'].imp.v, 0);
  assert.equal(sum, all.ranges['7'].imp.v, 'the people add up to the team');
});

test('bad input never throws and never makes a bad number', () => {
  const junk = computePeriods({
    today: 'not a date', owner: '__proto__',
    leads: [null, 7, 'x', { id: 'a', sent_at: 12 }, { id: 'b', owner: 'Ali', sent_at: '2026-13-45' }, L('c', 'Ali', { sent_at: '9999-99-99' })],
    leadEvents: [null, { lead_id: 'a' }, { lead_id: 'c', kind: 'stage', detail: { x: 1 }, at: 5 }],
    tasks: [null, { status: 'done', due: 'x', done_at: 'y' }], posts: [null, { published_at: '2026-12-01', has_numbers: true, impressions: 'lots' }, { published_at: '2026-12-01', has_numbers: true, impressions: -5, reactions: NaN }],
    comments: [null, { day: 'x' }, { by: 'Ali' }]
  });
  assert.equal(junk.owner, 'All');
  const walk = (o) => { for (const v of Object.values(o)) { if (v && typeof v === 'object') walk(v); else if (typeof v === 'number') assert.ok(Number.isFinite(v)); } };
  walk(junk.ranges);
  assert.equal(junk.ranges['7'].imp.v, 0);
  assert.doesNotThrow(() => computePeriods(null)); assert.doesNotThrow(() => computePeriods('x')); assert.doesNotThrow(() => computePeriods({ leads: {} }));
});

test('the same rows give the same answer, and the rows are not changed', () => {
  const copy = JSON.stringify(input);
  const a = computePeriods(input), b = computePeriods(input);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(JSON.stringify(input), copy);
});

// 1.9.46: the server sends one row per day and person with a count (n), not one row per comment, so the answer stays small and quick.
test('comments sent as a count per day and person give the same numbers as one row each', () => {
  const rows = [];
  const add = (day, by, k) => { for (let i = 0; i < k; i++) rows.push({ day, by }); };
  add('2026-12-18', 'Ali', 4); add('2026-12-17', 'Ali', 2); add('2026-12-17', 'Mehak', 3); add('2026-12-01', 'Tabish', 5); add('2026-10-25', 'Ali', 6); add('2026-12-12', 'Tabish', 1);
  const counted = [{ day: '2026-12-18', by: 'Ali', n: 4 }, { day: '2026-12-17', by: 'Ali', n: 2 }, { day: '2026-12-17', by: 'Mehak', n: 3 }, { day: '2026-12-01', by: 'Tabish', n: 5 }, { day: '2026-10-25', by: 'Ali', n: 6 }, { day: '2026-12-12', by: 'Tabish', n: 1 }];
  const a = computePeriods({ today, owner: 'All', comments: rows }), b = computePeriods({ today, owner: 'All', comments: counted });
  assert.deepEqual(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(a)));
  assert.equal(b.ranges['7'].cm.v, 10);   // 4+2+3 and Tabish's one on 12 Dec
  assert.equal(b.by.Ali['7'].cm.v, 6);
});

test('a bad count in a comment row counts as one, never NaN, negative or huge', () => {
  const r = computePeriods({ today, owner: 'All', comments: [{ day: today, by: 'Ali', n: -4 }, { day: today, by: 'Ali', n: 'x' }, { day: today, by: 'Ali', n: NaN }, { day: today, by: 'Ali' }, { day: today, by: 'Ali', n: 1e12 }] });
  assert.ok(Number.isFinite(r.ranges['7'].cm.v) && r.ranges['7'].cm.v >= 4 && r.ranges['7'].cm.v < 1e7, r.ranges['7'].cm.v);
});
