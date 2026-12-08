// 1.9.30 Content pillars: the pure rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PILLAR_COLORS, MAX_PILLARS, MIN_FOR_BEST, cleanPillar, parseWho, ownerKeyOf, fldPillar, weekRange, monthRange, mixOf, performanceOf } from '../../src/pillars.js';

const C = PILLAR_COLORS[0];

test('eight colours, five pillars at most, three posts before a pillar can be best', () => {
  assert.equal(PILLAR_COLORS.length, 8);
  assert.equal(new Set(PILLAR_COLORS).size, 8);
  assert.equal(MAX_PILLARS, 5);
  assert.equal(MIN_FOR_BEST, 3);
});

test('a new pillar needs a name and a colour; the line is optional', () => {
  assert.deepEqual(cleanPillar({ name: '  Lessons  ', covers: ' what we learned ', color: C }).v, { name: 'Lessons', covers: 'what we learned', color: C });
  assert.deepEqual(cleanPillar({ name: 'Lessons', color: C }).v, { name: 'Lessons', covers: '', color: C });
  assert.ok(cleanPillar({ color: C }).err);
  assert.ok(cleanPillar({ name: '   ', color: C }).err);
  assert.ok(cleanPillar({ name: 'X' }).err);
});

test('one line only: line breaks and control characters go', () => {
  const r = cleanPillar({ name: 'A\nB\u0000C', covers: 'one\r\ntwo\ttab', color: C });
  assert.equal(r.v.name, 'A B C');
  assert.equal(r.v.covers, 'one two tab');
});

test('too long, wrong type or a colour of our own is refused, not trimmed', () => {
  assert.ok(cleanPillar({ name: 'x'.repeat(41), color: C }).err);
  assert.ok(cleanPillar({ name: 'x', covers: 'y'.repeat(141), color: C }).err);
  for (const v of [1, true, ['a'], { a: 1 }]) {
    assert.ok(cleanPillar({ name: v, color: C }).err, 'name ' + JSON.stringify(v));
    assert.ok(cleanPillar({ name: 'x', covers: v, color: C }).err, 'covers ' + JSON.stringify(v));
  }
  for (const v of ['red', '#000000', C + ';x', '"><img>', 7, null]) assert.ok(cleanPillar({ name: 'x', color: v }).err, 'colour ' + v);
  for (const b of [null, undefined, [], 'x', 3]) assert.ok(cleanPillar(b).err);
});

test('a change only needs what changes, and something must change', () => {
  assert.deepEqual(cleanPillar({ covers: 'new' }, { partial: true }).v, { covers: 'new' });
  assert.deepEqual(cleanPillar({ color: PILLAR_COLORS[3] }, { partial: true }).v, { color: PILLAR_COLORS[3] });
  assert.ok(cleanPillar({}, { partial: true }).err);
  assert.ok(cleanPillar({ name: '' }, { partial: true }).err);
  assert.ok(cleanPillar({ owner_key: 'f:Ali' }, { partial: true }).err);
});

test('whose pillars: one of us or a client id, nothing else', () => {
  const us = ['Tabish', 'Ali'];
  assert.deepEqual(parseWho('f:Ali', us), { key: 'f:Ali', founder: 'Ali', clientId: null });
  assert.deepEqual(parseWho('c:cl_ab12', us), { key: 'c:cl_ab12', founder: null, clientId: 'cl_ab12' });
  for (const v of ['f:Eve', 'Ali', 'c:', 'c:a b', "c:x'--", 'x:1', '', null, 5, 'c:' + 'a'.repeat(80)]) assert.equal(parseWho(v, us), null, String(v));
  assert.equal(ownerKeyOf({ client_id: 'cl_1', for_founder: null }), 'c:cl_1');
  assert.equal(ownerKeyOf({ client_id: null, for_founder: 'Ali' }), 'f:Ali');
  assert.equal(ownerKeyOf({}), null);
});

test('reading the pillar a post is tagged with', () => {
  assert.deepEqual(fldPillar({}), { has: false });
  assert.deepEqual(fldPillar({ pillar_id: null }), { has: true, v: null });
  assert.deepEqual(fldPillar({ pillar_id: '' }), { has: true, v: null });
  assert.deepEqual(fldPillar({ pillar_id: 'pl_abc123' }), { has: true, v: 'pl_abc123' });
  for (const v of ['po_abc', 'pl_', "pl_a'--", 4, true, ['pl_a'], 'pl_' + 'a'.repeat(80)]) assert.ok(fldPillar({ pillar_id: v }).err, JSON.stringify(v));
});

test('the week runs Monday to Sunday, the month is the calendar month', () => {
  assert.deepEqual(weekRange('2026-12-09'), { from: '2026-12-07', to: '2026-12-13' });
  assert.deepEqual(weekRange('2026-12-07'), { from: '2026-12-07', to: '2026-12-13' });
  assert.deepEqual(weekRange('2026-12-13'), { from: '2026-12-07', to: '2026-12-13' });
  assert.deepEqual(weekRange('2027-01-01'), { from: '2026-12-28', to: '2027-01-03' });
  assert.deepEqual(monthRange('2026-12-09'), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(monthRange('2028-02-10'), { from: '2028-02-01', to: '2028-02-29' });
});

test('the mix counts posts by pillar inside the dates; an unknown or missing tag is "no pillar"', () => {
  const posts = [
    { pillar_id: 'a', day: '2026-12-07' }, { pillar_id: 'a', day: '2026-12-13' }, { pillar_id: 'b', day: '2026-12-09' },
    { pillar_id: null, day: '2026-12-09' }, { pillar_id: 'gone', day: '2026-12-10' }, { pillar_id: '__proto__', day: '2026-12-10' },
    { pillar_id: 'a', day: '2026-12-14' }, { pillar_id: 'a', day: null }
  ];
  const m = mixOf(posts, ['a', 'b', 'c'], '2026-12-07', '2026-12-13');
  assert.equal(m.total, 6);
  assert.deepEqual(m.counts, { a: 2, b: 1, c: 0 });
  assert.equal(m.none, 3);
});

test('performance: averages over live posts with numbers, same engagement sum as Analytics', () => {
  const p = (pillar_id, impressions, reactions = 0, comments = 0, reposts = 0, status = 'published') => ({ pillar_id, status, impressions, reactions, comments, reposts });
  const rows = performanceOf([
    p('a', 1000, 20, 10, 0), p('a', 1000, 20, 10, 0), p('a', 1000, 20, 10, 0), p('a', null),
    p('b', 500, 40, 9, 1), p('b', 500, 40, 9, 1), p('b', 500, 40, 9, 1),
    p('c', 100, 90), p('c', 999, 1, 1, 1, 'draft'),
    p(null, 5000, 5), p('gone', 5000, 5)
  ], ['a', 'b', 'c', 'd']);
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.deepEqual([by.a.live, by.a.with_numbers, by.a.avg_impressions, by.a.avg_comments, by.a.engagement_rate], [4, 3, 1000, 10, 3]);
  assert.deepEqual([by.b.with_numbers, by.b.engagement_rate], [3, 10]);
  assert.deepEqual([by.c.live, by.c.with_numbers, by.c.few, by.c.best], [1, 1, true, false]);
  assert.deepEqual([by.d.live, by.d.with_numbers, by.d.avg_impressions, by.d.engagement_rate], [0, 0, null, null]);
  assert.equal(by.b.best, true);
  assert.equal(by.a.best, false);
  assert.deepEqual(rows.map((r) => r.id), ['b', 'a', 'c', 'd']);   // enough posts first, best first
});

test('nobody is "best" without a second pillar to beat', () => {
  const p = { pillar_id: 'a', status: 'published', impressions: 100, reactions: 5, comments: 1, reposts: 0 };
  const rows = performanceOf([p, p, p], ['a', 'b']);
  assert.equal(rows.find((r) => r.id === 'a').best, false);
});
