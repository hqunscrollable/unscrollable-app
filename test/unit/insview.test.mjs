// 1.9.22 Inspiration rows: the pure rules behind the small visual on each row and the big LinkedIn-size view.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const src = readFileSync(new URL('../../public/app/js/insview.js', import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(src, ctx);
const N = ctx.window.UNSInsp;
const deq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

test('the small visual keeps the real shape of the image', () => {
  assert.equal(N.thumbRatio({ w: 800, h: 1000 }), 1.25);   // 4:5, the usual LinkedIn portrait
  assert.equal(N.thumbRatio({ w: 800, h: 800 }), 1);       // square
  assert.equal(N.thumbRatio({ w: 1200, h: 627 }), 0.5225); // a link card shape
});

test('very tall or very wide images are kept in a sane box', () => {
  assert.equal(N.thumbRatio({ w: 100, h: 1000 }), 1.35);
  assert.equal(N.thumbRatio({ w: 4000, h: 100 }), 0.5);
});

test('no size, or a bad one, falls back to 4:5', () => {
  for (const f of [null, {}, { w: 0, h: 10 }, { w: -5, h: 10 }, { w: 'x', h: 10 }, { w: 10, h: Infinity }, { w: NaN, h: 3 }]) assert.equal(N.thumbRatio(f), 1.25, JSON.stringify(f));
});

test('the badge says View, or how many images', () => {
  assert.equal(N.badge(1), 'View');
  assert.equal(N.badge(0), 'View');
  assert.equal(N.badge(3), '3 images');
  assert.equal(N.badge('7'), 'View');
});

test('the big view gets only image ids and sizes, nothing else from the row', () => {
  deq(N.feedFiles([{ id: 'if_1', w: 800, h: 1000, insp_id: 'in_1', r2_key: 'secret/key' }, { id: 'if_2', w: '9', h: null }]),
    [{ id: 'if_1', kind: 'image', w: 800, h: 1000, name: '' }, { id: 'if_2', kind: 'image', w: 0, h: 0, name: '' }]);
  deq(N.feedFiles(null), []);
  deq(N.feedFiles([null, { w: 1 }, { id: 5 }]), []);
});

test('file links are built from encoded ids only', () => {
  assert.equal(N.fileUrl('in_1', 'if_2'), '/app/api/inspiration/in_1/files/if_2');
  assert.equal(N.fileUrl('../../x', 'a?b#c'), '/app/api/inspiration/..%2F..%2Fx/files/a%3Fb%23c');
});

test('the big view starts in Computer size on a wide screen and Phone size on a phone', () => {
  assert.equal(N.sizeFor(1280), 'desktop');
  assert.equal(N.sizeFor(640), 'desktop');
  assert.equal(N.sizeFor(639), 'phone');
  assert.equal(N.sizeFor(375), 'phone');
  assert.equal(N.sizeFor(undefined), 'desktop');
});

test('the rules file builds no HTML and reaches nothing', () => {
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.|fetch\(|eval\(|localStorage|cookie/.test(src));
});
