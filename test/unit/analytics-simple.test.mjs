// 1.9.42 A simpler Posts tab in Analytics: What worked is a ranked list of posts, each with its total impressions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/anview.js'), ctx);
const V = ctx.window.UNSAnView;
const P = (id, imp, extra = {}) => ({ id, label: 'Post ' + id, published_at: '2026-12-01', numbers: imp == null ? null : { impressions: imp, reactions: 1, comments: 0, reposts: 0 }, ...extra });
const ids = (xs) => Array.from(xs, (x) => x.id).join(',');

test('topPosts ranks posts by total impressions, biggest first', () => {
  assert.equal(ids(V.topPosts([P('a', 100), P('b', 900), P('c', 500)], 5)), 'b,c,a');
});
test('posts without numbers are never ranked, and a bad number is not a number', () => {
  const xs = [P('a', null), P('b', 10), { id: 'c', numbers: { impressions: 'lots' } }, { id: 'd', numbers: { impressions: NaN } }, null, undefined, 'x', P('e', 0)];
  assert.equal(ids(V.topPosts(xs, 5)), 'b,e');
});
test('a tie goes to the newer post, and the limit is respected', () => {
  const xs = [P('old', 50, { published_at: '2026-11-01' }), P('new', 50, { published_at: '2026-12-10' }), P('mid', 50, { published_at: '2026-11-20' }), P('top', 80)];
  assert.equal(ids(V.topPosts(xs, 3)), 'top,new,mid');
  assert.equal(V.topPosts(xs, 0).length, 0);
  assert.equal(V.topPosts(xs).length, 4, 'no limit given means all of them');
});
test('topPosts does not change the list it is given, and takes anything', () => {
  const xs = [P('a', 1), P('b', 2)]; V.topPosts(xs, 5);
  assert.equal(ids(xs), 'a,b');
  assert.equal(V.topPosts(null, 5).length, 0); assert.equal(V.topPosts({}, 5).length, 0); assert.equal(V.topPosts('x', 5).length, 0);
});
test('typeLine says which post type does best, and says nothing without data', () => {
  assert.equal(V.typeLine([{ label: 'Carousel', engagement_rate: 4.2 }, { label: 'Video', engagement_rate: 1 }]), 'Best type so far: Carousel');
  assert.equal(V.typeLine([{ label: 'Carousel', engagement_rate: null }]), '');
  assert.equal(V.typeLine([]), ''); assert.equal(V.typeLine(null), '');
  assert.equal(V.typeLine([{ label: '<b>x</b>', engagement_rate: 2 }]), 'Best type so far: <b>x</b>', 'plain text out, the screen escapes it');
});

const src = rd('public/app/js/analytics.js');
test('the Posts tab leads with three tiles and the ranked What worked list', () => {
  const posts = src.slice(src.indexOf('posts: function (d)'), src.indexOf('leads: function (d)'));
  assert.ok(/panel\('What worked'/.test(posts), 'the panel is called What worked');
  assert.ok(/worked\(R, s\)/.test(posts), 'the panel is filled by the ranked list');
  const w = src.slice(src.indexOf('function worked('), src.indexOf('U.acts.anmore'));
  assert.ok(/fmtN\(nb\.impressions\)/.test(w) && /<span>impressions<\/span>/.test(w), 'the total impressions of each post, with its label');
  assert.ok(/V\.topPosts\(R\.posts, 5\)/.test(w));
  assert.equal((posts.slice(0, posts.indexOf("panel('What worked'")).match(/kpi\(/g) || []).length, 3, 'three tiles above it');
});
test('the long tables sit behind one Show all button that remembers its state', () => {
  assert.ok(/data-act="anmore"/.test(src) && /U\.acts\.anmore = /.test(src));
  const posts = src.slice(src.indexOf('posts: function (d)'), src.indexOf('leads: function (d)'));
  const more = posts.slice(posts.indexOf('N.more'));
  assert.ok(/Every post with numbers/.test(more) && /Where the posts are/.test(more) && /What worked, by post type/.test(more), 'all three are inside the more part');
  assert.ok(!/Every post with numbers/.test(posts.slice(0, posts.indexOf('N.more'))), 'not shown by default');
});
test('post text from the server is always escaped, and no long dashes were added', () => {
  const posts = src.slice(src.indexOf('posts: function (d)'), src.indexOf('leads: function (d)'));
  const w = src.slice(src.indexOf('function worked('), src.indexOf('U.acts.anmore'));
  assert.ok(/esc\(p\.label \|\| p\.ref/.test(w) && /esc\(p\.who\)/.test(w) && /esc\(p\.url\)/.test(w) && /esc\(line\)/.test(w), 'label, owner, link and the type line are escaped');
  assert.ok(!/[–—]/.test(w), 'no long dash in the new code');
  assert.ok(!/\.innerHTML\s*=/.test(src));
});
