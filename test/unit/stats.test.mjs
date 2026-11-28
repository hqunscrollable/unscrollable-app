import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAT_KEYS, cleanStats, statTotals, teamToday } from '../../src/stats.js';

test('the six numbers we keep per post', () => {
  assert.deepEqual(STAT_KEYS, ['impressions', 'reactions', 'comments', 'reposts', 'saves', 'profile_views', 'dms']);
});
test('cleanStats: whole numbers and digit strings are kept, blanks become empty', () => {
  const r = cleanStats({ impressions: 1200, reactions: '45', comments: '', reposts: null, profile_views: 0 });
  assert.deepEqual(r.v, { impressions: 1200, reactions: 45, comments: null, reposts: null, saves: null, profile_views: 0, dms: null });
});
test('cleanStats: at least one number', () => {
  assert.ok(cleanStats({}).err);
  assert.ok(cleanStats({ impressions: '', dms: null }).err);
});
test('cleanStats: refuses anything that is not a whole number from 0 to a billion', () => {
  for (const v of [-1, 1.5, 1e10, NaN, Infinity, '12a', ' 1 2', '1e3', '-4', true, ['1'], { a: 1 }, '<b>9</b>', '9'.repeat(400)]) {
    assert.ok(cleanStats({ impressions: v }).err, JSON.stringify(v));
  }
  assert.equal(cleanStats({ impressions: 1e9 }).v.impressions, 1e9);
  assert.equal(cleanStats({ impressions: ' 300 ' }).v.impressions, 300);
});
test('cleanStats: unknown keys are ignored, not stored', () => {
  const r = cleanStats({ impressions: 5, evil: 'x', __proto__: { dms: 3 } });
  assert.deepEqual(Object.keys(r.v), STAT_KEYS);
  assert.equal(r.v.dms, null);
});
test('statTotals: sums, counts posts with numbers, engagement rate', () => {
  const t = statTotals([
    { impressions: 1000, reactions: 30, comments: 15, reposts: 5, profile_views: 40, dms: 2 },
    { impressions: 3000, reactions: 60, comments: null, reposts: null, profile_views: null, dms: 1 },
    { impressions: null, reactions: null, comments: null, reposts: null, profile_views: null, dms: null }
  ]);
  assert.equal(t.posts, 2);
  assert.equal(t.impressions, 4000); assert.equal(t.reactions, 90); assert.equal(t.comments, 15);
  assert.equal(t.reposts, 5); assert.equal(t.profile_views, 40); assert.equal(t.dms, 3);
  assert.equal(t.engagement_rate, 2.8);   // (90 + 15 + 5) / 4000
});
test('statTotals: nothing yet gives zeros and no rate', () => {
  const t = statTotals([]);
  assert.equal(t.posts, 0); assert.equal(t.impressions, 0); assert.equal(t.engagement_rate, null);
  assert.equal(statTotals(null).posts, 0);
  assert.equal(statTotals([null, 'x', 5]).posts, 0);
});
test('teamToday: comments today and in the last 7 days per founder', () => {
  const r = teamToday({
    today: '2026-11-27', target: 25, owners: ['Tabish', 'Ali', 'Mehak'],
    comments: [
      { day: '2026-11-27', by: 'Tabish' }, { day: '2026-11-27', by: 'Tabish' }, { day: '2026-11-27', by: 'Ali' },
      { day: '2026-11-21', by: 'Mehak' }, { day: '2026-11-20', by: 'Mehak' }, { day: '2026-11-28', by: 'Ali' },
      { day: '2026-11-27', by: 'Stranger' }, { day: 'garbage', by: 'Ali' }, null
    ]
  });
  assert.equal(r.target, 25);
  assert.deepEqual(r.by.Tabish, { today: 2, last7: 2 });
  assert.deepEqual(r.by.Ali, { today: 1, last7: 1 });
  assert.deepEqual(r.by.Mehak, { today: 0, last7: 1 });   // the 21st is inside the 7 days, the 20th is not
  assert.equal(r.today_total, 3);
  assert.equal(r.by.Stranger, undefined);
});
