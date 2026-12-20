// 1.9.3.1: the launch list count in the Command center. Pure logic only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pktDayStart, launchSummary } from '../../src/launchlist.js';

test('pktDayStart: the start of today in Pakistan time, as a UTC moment', () => {
  // 28 Nov 03:00 in Karachi is 27 Nov 22:00 UTC; the Karachi day began 27 Nov 19:00 UTC
  assert.equal(pktDayStart(Date.parse('2026-11-27T22:00:00Z')), '2026-11-27T19:00:00.000Z');
  // 27 Nov 18:59 UTC is still 27 Nov 23:59 in Karachi
  assert.equal(pktDayStart(Date.parse('2026-11-27T18:59:00Z')), '2026-11-26T19:00:00.000Z');
  assert.equal(pktDayStart(Date.parse('2026-11-27T22:00:00Z'), 6), '2026-11-21T19:00:00.000Z');
});
test('launchSummary: counts and whole days left to the launch', () => {
  const now = Date.parse('2026-11-27T22:00:00Z');
  assert.deepEqual(launchSummary({ total: 12, today: 3, week: 9, latest: '2026-11-27T21:00:00.000Z' }, now),
    { total: 12, today: 3, week: 9, latest: '2026-11-27T21:00:00.000Z', days_left: 43, launched: false });
});
test('launchSummary: empty list and missing numbers become 0', () => {
  assert.deepEqual(launchSummary({ total: null, today: undefined, week: 'x', latest: null }, Date.parse('2026-12-19T18:00:00Z')),
    { total: 0, today: 0, week: 0, latest: null, days_left: 22, launched: false });
});
test('launchSummary: after launch day starts', () => {
  const s = launchSummary({ total: 40, today: 0, week: 5, latest: null }, Date.parse('2027-01-09T19:00:00Z'));
  assert.equal(s.launched, true); assert.equal(s.days_left, 0);
});
