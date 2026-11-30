// Calendar views (1.9.14): the pure rules behind Month, Week and Agenda, for the founders screen and the client page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = { window: {} };
runInNewContext(readFileSync(new URL('../../public/app/js/calview.js', import.meta.url), 'utf8'), ctx);
const K = ctx.window.UNSCal;
const deq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);   // the module runs in its own realm

test('weeks start on Monday', () => {
  assert.equal(K.weekStart('2026-12-03'), '2026-11-30');   // a Thursday
  assert.equal(K.weekStart('2026-11-30'), '2026-11-30');   // already Monday
  assert.equal(K.weekStart('2026-12-06'), '2026-11-30');   // Sunday belongs to the week before
  deq(K.weekDays('2026-12-03'), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
});

test('month grid: blanks before the 1st, every day once, rows of seven', () => {
  const g = K.monthCells(2026, 11);                       // December 2026 starts on a Tuesday
  assert.equal(g.length % 7, 0);
  assert.equal(g[0].iso, null); assert.equal(g[1].iso, '2026-12-01');
  assert.equal(g.filter((c) => c.iso).length, 31);
  assert.equal(K.monthCells(2028, 1).filter((c) => c.iso).length, 29);   // leap year
});

test('month and week labels', () => {
  assert.equal(K.monthLabel(2026, 11), 'Dec 2026');
  assert.equal(K.weekLabel('2026-12-03'), '30 Nov to 6 Dec');
  assert.equal(K.weekLabel('2026-12-10'), '7 to 13 Dec');
  assert.equal(K.weekLabel('2026-12-30'), '28 Dec to 3 Jan');
});

test('moving by days, weeks and months', () => {
  assert.equal(K.addDays('2026-12-31', 1), '2027-01-01');
  deq(K.addMonths(2026, 11, 1), { y: 2027, m: 0 });
  deq(K.addMonths(2026, 0, -1), { y: 2025, m: 11 });
});

test('founder dots: posts are filled, everything else is a ring; the colour comes from one function', () => {
  deq({ ...K.founderDot({ kind: 'post', who: 'Ali' }) }, { hollow: false, tone: 'o-ali' });
  assert.equal(K.founderDot({ kind: 'post', who: 'Someone Else' }).tone, 'o-us');
  assert.equal(K.founderDot({ kind: 'post', who: 'Tabish', client: true }).tone, 'o-client');
  for (const kind of ['call', 'task', 'meeting', 'lead', 'client', 'pilot', 'event', 'deadline', 'reminder']) assert.equal(K.founderDot({ kind }).hollow, true, kind);
  // stage colours plug in later by replacing this one function
  const was = K.founderTone; K.founderTone = () => 'st-attract';
  assert.equal(K.founderDot({ kind: 'post', who: 'Ali' }).tone, 'st-attract'); K.founderTone = was;
});

test('owner names never become CSS by accident', () => {
  assert.equal(K.founderDot({ kind: 'post', who: '"><img src=x onerror=1>' }).tone, 'o-us');
});

test('dots in one day: at most three, then a count', () => {
  const d = K.dotsFor([1, 2, 3, 4, 5].map(() => ({ kind: 'post', who: 'Ali' })), K.founderDot);
  assert.equal(d.dots.length, 3); assert.equal(d.more, 2);
  assert.equal(K.dotsFor([], K.founderDot).dots.length, 0);
});

const D = {
  today: '2026-12-01',
  waiting: [{ id: 'po_w', ref: 'PO-0012', label: 'Why your feed lies', draft: 2, date: '2026-12-02' }],
  coming: [{ id: 'po_c', ref: 'PO-0013', label: 'How we plan one week', status: 'scheduled', date: '2026-12-03', time: '10:30' }],
  with_us: [{ id: 'po_x', ref: 'PO-0014', label: 'secret words', status: 'draft' }],
  live: [{ id: 'po_l', ref: 'PO-0011', label: 'Satire: the 5am club', published_at: '2026-12-01T04:00:00.000Z' }],
  calendar: [
    { date: '2026-12-02', time: null, kind: 'post', label: 'Why your feed lies', id: 'po_w' },
    { date: '2026-12-03', time: '10:30', kind: 'post', label: 'How we plan one week', id: 'po_c' },
    { date: '2026-12-08', time: '09:30', kind: 'post', label: 'Being written', id: 'po_x' },
    { date: '2026-12-10', time: '15:00', kind: 'checkin', label: 'Check-in with us' },
    { date: '2026-12-12', time: null, kind: 'call', label: 'Strategy call' }
  ]
};

test('client statuses come from the lists she already gets, nothing new', () => {
  const e = K.clientEntries(D), by = (id) => e.find((x) => x.id === id);
  assert.equal(by('po_w').status, 'yes');
  assert.equal(by('po_c').status, 'up');
  assert.equal(by('po_x').status, 'writing');
  assert.equal(by('po_l').status, 'live');
  assert.equal(by('po_l').date, '2026-12-01');
  assert.equal(e.filter((x) => x.status === 'call').length, 2);
  assert.ok(e.every((x) => x.date && x.label));
});

test('client entries never carry founder fields', () => {
  const e = K.clientEntries({ ...D, calendar: D.calendar.map((c) => ({ ...c, owner: 'Tabish', stage: 'attract', notes: 'internal' })) });
  for (const x of e) for (const k of Object.keys(x)) assert.ok(['date', 'time', 'kind', 'label', 'id', 'status'].includes(k), 'unexpected field ' + k);
  assert.ok(!JSON.stringify(e).includes('Tabish') && !JSON.stringify(e).includes('internal'));
});

test('client entries survive missing or odd data', () => {
  deq(K.clientEntries({}), []);
  deq(K.clientEntries(null), []);
  const e = K.clientEntries({ calendar: [{ date: 'not-a-date', kind: 'post', label: 'x' }, { date: '2026-12-05', kind: 'weird', label: '<b>hi</b>' }], live: [{ id: 'a', label: 'x', published_at: 'nope' }] });
  assert.equal(e.length, 1); assert.equal(e[0].label, '<b>hi</b>');   // kept as plain text; the page adds it with textContent
});

test('client dot tones follow the status', () => {
  deq({ ...K.clientDot({ status: 'yes' }) }, { hollow: false, tone: 's-yes' });
  assert.equal(K.clientDot({ status: 'up' }).tone, 's-up');
  assert.equal(K.clientDot({ status: 'live' }).tone, 's-live');
  assert.equal(K.clientDot({ status: 'writing' }).hollow, true);
  assert.equal(K.clientDot({ status: 'call' }).hollow, true);
  assert.equal(K.clientDot({ status: 'nonsense' }).hollow, true);
});

test('agenda: today first, grouped by day, past days left out, busy days sorted by time', () => {
  const g = K.agendaGroups(K.clientEntries(D), '2026-12-01');
  deq(g.map((x) => x.date), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-08', '2026-12-10', '2026-12-12']);
  const two = K.agendaGroups([{ date: '2026-12-05', time: '17:00', label: 'b' }, { date: '2026-12-05', time: '09:00', label: 'a' }, { date: '2026-12-05', time: null, label: 'c' }, { date: '2026-11-20', label: 'old' }], '2026-12-01');
  assert.equal(two.length, 1); deq(two[0].items.map((x) => x.label), ['a', 'b', 'c']);
});

test('needs your yes: counted from the waiting list only', () => {
  deq(K.needsYes(D).map((x) => x.id), ['po_w']);
  deq(K.needsYes({}), []);
});

test('week cards: seven days, items on the right day, empty days empty', () => {
  const w = K.weekCards(K.clientEntries(D), '2026-12-01');
  assert.equal(w.length, 7); assert.equal(w[0].iso, '2026-11-30'); assert.equal(w[0].items.length, 0);
  assert.equal(w[1].items[0].id, 'po_l'); assert.equal(w[2].items[0].id, 'po_w');
});
