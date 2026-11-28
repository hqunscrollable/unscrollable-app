// 1.9.8: the new post types, what may change on a live post, the takeaway note, and results by post type.
import test from 'node:test';
import assert from 'node:assert/strict';
import { POST_TYPES, TYPE_LABEL, newType, liveEditProblem } from '../../src/delivery.js';
import { cleanTakeaway, typeResults, VERDICTS } from '../../src/stats.js';

test('the seven post types, each with a plain name', () => {
  assert.deepEqual(POST_TYPES, ['text', 'link', 'static', 'motion', 'gif', 'video', 'carousel']);
  assert.equal(TYPE_LABEL.text, 'Single text post');
  assert.equal(TYPE_LABEL.link, 'Single text post with link');
  assert.equal(TYPE_LABEL.static, 'Static visual');
  assert.equal(TYPE_LABEL.motion, 'Motion infographic');
  assert.equal(TYPE_LABEL.gif, 'GIF');
  assert.equal(TYPE_LABEL.video, 'Video');
  assert.equal(TYPE_LABEL.carousel, 'Carousel');
});

test('old types move to the closest new one', () => {
  assert.equal(newType('image'), 'static');
  assert.equal(newType('pdf'), 'carousel');
  assert.equal(newType('carousel'), 'carousel');
  assert.equal(newType('link'), 'link');
  assert.equal(newType('text'), 'text');
  assert.equal(newType(null), 'text');
  assert.equal(newType('nonsense'), 'text');
});

test('a live post takes a new type, title and text, never a new link, day, time, owner or status', () => {
  assert.equal(liveEditProblem({ post_type: 'video', title: 'x', body: 'y', owner: 'Ali' }), null);
  for (const k of ['url', 'scheduled_date', 'post_time', 'tz', 'status', 'client_id', 'for_founder', 'first_comment'])
    assert.match(liveEditProblem({ [k]: 'z' }), /live post/i, k);
});

test('the takeaway: hit, ok or miss, and a short note', () => {
  assert.deepEqual(VERDICTS, ['hit', 'ok', 'miss']);
  assert.deepEqual(cleanTakeaway({ verdict: 'hit', note: '  Hook worked. Do a part two.  ' }).v, { verdict: 'hit', note: 'Hook worked. Do a part two.' });
  assert.deepEqual(cleanTakeaway({ verdict: null, note: '' }).v, { verdict: null, note: null });
  assert.equal(cleanTakeaway({ verdict: 'meh' }).err, 'Pick Hit, OK or Miss.');
  assert.match(cleanTakeaway({ note: 'x'.repeat(501) }).err, /500/);
  assert.match(cleanTakeaway({ note: ['x'] }).err, /note/i);
  assert.equal(cleanTakeaway({ note: '<b>bold</b>' }).v.note, '<b>bold</b>');   // kept as text; screens escape it
  assert.ok(cleanTakeaway(null).err);
});

test('results by post type: averages over posts with numbers, best type first, hits and misses counted', () => {
  // engagement: video 4.3%, text 3.5%, static 2.7%, carousel has no numbers
  const rows = typeResults([
    { post_type: 'video', impressions: 1000, reactions: 50, comments: 30, reposts: 5, saves: 10, verdict: 'hit' },
    { post_type: 'video', impressions: 3000, reactions: 70, comments: 10, reposts: 5, saves: 2, verdict: 'hit' },
    { post_type: 'text', impressions: 400, reactions: 10, comments: 4, reposts: 0, saves: 0, verdict: 'miss' },
    { post_type: 'text', impressions: null, reactions: null, comments: null, reposts: null, saves: null },
    { post_type: 'image', impressions: 600, reactions: 12, comments: 3, reposts: 1, saves: 1 },
    { post_type: 'carousel' }
  ]);
  assert.deepEqual(rows.map((r) => r.type), ['video', 'text', 'static', 'carousel']);
  const v = rows[0];
  assert.equal(v.label, 'Video');
  assert.equal(v.posts, 2);
  assert.equal(v.with_numbers, 2);
  assert.equal(v.avg_impressions, 2000);
  assert.equal(v.avg_reactions, 60);
  assert.equal(v.avg_comments, 20);
  assert.equal(v.avg_saves, 6);
  assert.equal(v.engagement_rate, 4.3);   // (120 + 40 + 10) / 4000
  assert.equal(v.hits, 2); assert.equal(v.misses, 0);
  const t = rows.find((r) => r.type === 'text');
  assert.equal(t.posts, 2); assert.equal(t.with_numbers, 1); assert.equal(t.misses, 1);
  const c = rows.find((r) => r.type === 'carousel');
  assert.equal(c.with_numbers, 0); assert.equal(c.avg_impressions, null); assert.equal(c.engagement_rate, null);
  assert.deepEqual(typeResults(null), []);
});
