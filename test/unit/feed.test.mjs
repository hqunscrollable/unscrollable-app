// LinkedIn feed card (1.9.1.1): one image or GIF keeps its real shape, portrait down to 3:4, on phone, desktop and the client pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
// just enough of a page for feed.js to build a card without a browser
function node(tag) {
  const n = { tagName: tag.toUpperCase(), className: '', style: {}, children: [], attrs: {}, on: {}, textContent: '', isConnected: false };
  n.appendChild = (c) => { n.children.push(c); return c; };
  n.setAttribute = (k, v) => { n.attrs[k] = v; }; n.getAttribute = (k) => n.attrs[k];
  n.addEventListener = (e, f) => { (n.on[e] = n.on[e] || []).push(f); };
  n.querySelector = () => null; n.classList = { add() {}, remove() {} };
  return n;
}
const doc = { createElement: node, createTextNode: (t) => ({ text: t }), head: node('head'), querySelectorAll: () => [] };
const ctx = { window: { addEventListener() {} }, document: doc, requestAnimationFrame() {} };
runInNewContext(rd('public/app/js/feed.js'), ctx);
const F = ctx.window.UNSFeed;
const find = (n, cls, out = []) => { if (n && n.className && n.className.split(' ').includes(cls)) out.push(n); (n && n.children || []).forEach((c) => find(c, cls, out)); return out; };
const one = (file, size) => {
  const c = F.card({ name: 'Katarzyna', body: 'Hi', files: [{ id: 'pf_1', kind: 'image', name: 'a.gif', ...file }], urlOf: () => 'data:image/gif;base64,AA', size });
  const t = find(c, 'uf-t')[0]; return { t, im: t.children[0] };
};
const load = (im, w, h) => { im.naturalWidth = w; im.naturalHeight = h; (im.on.load || []).forEach((f) => f()); };

test('ratio: portrait down to 3:4 shows whole, landscape up to 1.91:1', () => {
  assert.equal(F.ratio({ w: 1080, h: 1440 }), 0.75);
  assert.equal(F.ratio({ w: 1080, h: 1350 }), 0.8);
  assert.equal(F.ratio({ w: 1080, h: 1080 }), 1);
  assert.equal(F.ratio({ w: 1000, h: 2000 }), 0.75, 'taller than 3:4 is trimmed to 3:4');
  assert.equal(F.ratio({ w: 4000, h: 1000 }), 1.91);
});
test('ratio: an unknown size is unknown, never a guessed landscape', () => {
  for (const f of [{}, { w: 1080 }, { h: 1440 }, { w: 0, h: 0 }, { w: null, h: null }, { w: 'x', h: 'y' }, { w: -5, h: 10 }]) assert.equal(F.ratio(f), null, JSON.stringify(f));
});
for (const size of ['phone', 'desktop']) {
  test('a 3:4 GIF with a saved size shows in portrait on ' + size, () => {
    const { t } = one({ w: 1080, h: 1440 }, size);
    assert.equal(t.style.aspectRatio, '0.75');
  });
  test('a GIF without a saved size takes its real shape once it loads on ' + size, () => {
    const { t, im } = one({}, size);
    assert.notEqual(t.style.aspectRatio, '1.2', 'no landscape guess');
    load(im, 1080, 1440);
    assert.equal(t.style.aspectRatio, '0.75');
  });
  test('a wrong saved size is corrected by the real image on ' + size, () => {
    const { t, im } = one({ w: 1920, h: 1080 }, size);
    load(im, 1080, 1350);
    assert.equal(t.style.aspectRatio, '0.8');
  });
}
test('a broken image keeps a box and does not throw', () => {
  const { t, im } = one({}, 'phone');
  load(im, 0, 0);
  assert.ok(t.style.aspectRatio, 'still has a shape');
});
test('the card still builds with DOM calls only', () => assert.ok(!rd('public/app/js/feed.js').includes('innerHTML')));
