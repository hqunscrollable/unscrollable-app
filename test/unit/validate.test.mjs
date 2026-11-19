import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRealDate, isTimeOfDay, isPlainObject, addDays, daysBetween } from '../../src/validate.js';

test('isRealDate accepts real calendar days', () => {
  for (const d of ['2026-11-19', '2024-02-29', '2000-01-01', '2026-12-31']) assert.equal(isRealDate(d), true, d);
});
test('isRealDate refuses impossible days and wrong shapes', () => {
  for (const d of ['2026-02-31', '2026-13-01', '2026-00-10', '0000-00-00', '9999-99-99', '2026-11-31', '2025-02-29', '19-11-2026', '2026-1-1', ' 2026-11-19', '2026-11-19 ', '2026-11-19T00:00', '', null, undefined, 20261119, ['2026-11-19'], { a: 1 }, true])
    assert.equal(isRealDate(d), false, JSON.stringify(d));
});
test('isTimeOfDay accepts HH:MM only', () => {
  for (const t of ['00:00', '09:05', '23:59']) assert.equal(isTimeOfDay(t), true, t);
  for (const t of ['24:00', '25:00', '9:05', '12:60', '12:5', '', null, undefined, 1000, ['10:00'], { a: 1 }]) assert.equal(isTimeOfDay(t), false, JSON.stringify(t));
});
test('isPlainObject', () => {
  assert.equal(isPlainObject({}), true);
  assert.equal(isPlainObject({ a: 1 }), true);
  for (const v of [null, [], 'x', 12, true, undefined]) assert.equal(isPlainObject(v), false, JSON.stringify(v));
});
test('addDays and daysBetween', () => {
  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2024-03-01', -1), '2024-02-29');
  assert.equal(daysBetween('2026-11-19', '2026-11-12'), 7);
  assert.equal(daysBetween('2026-11-12', '2026-11-19'), -7);
});
