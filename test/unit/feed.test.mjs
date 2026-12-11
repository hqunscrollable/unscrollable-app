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
const doc = { createElement: node, createElementNS: (ns, tag) => node(tag), createTextNode: (t) => ({ text: t }), head: node('head'), querySelectorAll: () => [] };   // createElementNS: 1.9.9 icons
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

// 1.9.1.2: a truer phone card, a remembered choice, and Both (phone and desktop together) in the editor.
const css = doc.head.children.map((s) => s.textContent).join('');
const rule = (sel) => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
test('phone card runs edge to edge like the LinkedIn app: no side borders, no rounded corners', () => {
  const r = rule('.uf-card.phone');
  assert.match(r, /border-radius:0/);
  assert.match(r, /border-left:0/);
  assert.match(r, /border-right:0/);
  assert.doesNotMatch(rule('.uf-card.desktop'), /border-radius:0/, 'desktop keeps its rounded box');
});
test('pickSize: only phone, desktop and both are allowed, anything else falls back', () => {
  assert.equal(F.pickSize('phone', 'desktop'), 'phone');
  assert.equal(F.pickSize('desktop', 'phone'), 'desktop');
  assert.equal(F.pickSize('both', 'phone'), 'both');
  for (const bad of [null, undefined, '', 'tablet', 'PHONE', ' phone', '<img src=x onerror=alert(1)>', 'both;phone', {}, ['phone'], 1]) assert.equal(F.pickSize(bad, 'phone'), 'phone', String(bad));
  assert.equal(F.pickSize('both', 'phone', ['phone', 'desktop']), 'phone', 'both is refused where it is not offered');
});
test('loadSize and saveSize remember the choice, and blocked storage never breaks the page', () => {
  const box = {}; const st = { getItem: (k) => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = String(v); } };
  assert.equal(F.loadSize(st, 'uns_k', 'phone'), 'phone', 'nothing saved yet');
  F.saveSize(st, 'uns_k', 'desktop');
  assert.equal(F.loadSize(st, 'uns_k', 'phone'), 'desktop');
  F.saveSize(st, 'uns_k', 'evil'); assert.equal(box.uns_k, 'desktop', 'a bad value is never saved');
  box.uns_k = 'javascript:alert(1)'; assert.equal(F.loadSize(st, 'uns_k', 'phone'), 'phone', 'a tampered value is ignored');
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(F.loadSize(blocked, 'uns_k', 'phone'), 'phone');
  assert.doesNotThrow(() => F.saveSize(blocked, 'uns_k', 'desktop'));
  assert.equal(F.loadSize(null, 'uns_k', 'desktop'), 'desktop', 'no storage at all');
});
test('pair: Both draws a phone card and a desktop card from one post, each with its own see more', () => {
  const p = F.pair({ name: 'Katarzyna', body: 'Line one\nLine two\nLine three\nLine four', files: [], urlOf: () => '' });
  const cards = find(p, 'uf-card');
  assert.equal(cards.length, 2);
  assert.deepEqual(cards.map((c) => c.className), ['uf-card phone', 'uf-card desktop']);
  const mores = find(p, 'uf-more'), wraps = find(p, 'uf-tw');
  assert.equal(mores.length, 2);
  mores[0].on.click.forEach((f) => f());
  assert.equal(wraps[0].attrs['data-open'], '1');
  assert.notEqual(wraps[1].attrs['data-open'], '1', 'opening the phone card leaves the desktop card closed');
});
test('pair: HTML typed in a name or the post stays plain text', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const p = F.pair({ name: evil, body: evil, files: [], urlOf: () => '' });
  const nm = find(p, 'uf-nm'); assert.equal(nm.length, 2); nm.forEach((n) => assert.equal(n.textContent, evil));
  find(p, 'uf-tx').forEach((t) => assert.ok(t.children.every((c) => c.text === evil || c.textContent === evil)));
});
test('the editor no longer carries the old 210 character preview', () => {
  const d = rd('public/app/js/delivery.js');
  assert.ok(!/FOLD\s*=\s*210/.test(d)); assert.ok(!/function preview\(/.test(d));
});

// 1.9.9: the action bar has our own icons, and the counts line shows only when the post has numbers.
const findAll = (n, pred, out = []) => { if (!n || typeof n !== 'object') return out; if (pred(n)) out.push(n); (n.children || []).forEach((c) => findAll(c, pred, out)); return out; };
test('the action bar shows Like, Comment, Repost and Send with an icon each', () => {
  const c = F.card({ name: 'Tabish', body: 'Hi', files: [], urlOf: () => '', size: 'desktop' });
  const bar = findAll(c, (n) => n.className === 'uf-bar')[0];
  assert.equal(bar.children.length, 4);
  assert.deepEqual(bar.children.map((s) => s.children[1].text), ['Like', 'Comment', 'Repost', 'Send']);
  assert.ok(bar.children.every((s) => s.children[0].tagName === 'SVG'));
});
test('the counts line shows reactions, comments and reposts only when there are some', () => {
  const none = F.card({ name: 'T', body: 'x', files: [], urlOf: () => '' });
  assert.equal(findAll(none, (n) => n.className === 'uf-cnt').length, 0);
  const c = F.card({ name: 'T', body: 'x', files: [], urlOf: () => '', counts: { reactions: 1234, comments: 1, reposts: 3 } });
  const row = findAll(c, (n) => n.className === 'uf-cnt')[0];
  assert.equal(row.children[0].children[3].textContent, '1,234');   // 1.9.32: after the three reaction badges
  assert.equal(row.children[1].textContent, '1 comment · 3 reposts');
});

// 1.9.28: every planned comment shows in the preview, as a slider
const PLAN = [{ n: 1, text: 'First <b>one</b>', after_min: 0, pin: true }, { n: 2, text: 'Second', after_min: 30 }, { n: 3, text: 'Third', after_min: 120 }];
const words = (n) => (n.textContent || n.text || '') + (n.children || []).map(words).join(' ');
const mk = (o) => F.card({ name: 'Sam', body: 'Hi', files: [], urlOf: () => '', ...o });

test('commentList: the plan wins, with plain times; no plan falls back to the first comment', () => {
  const l = F.commentList('First <b>one</b>', PLAN);
  assert.deepEqual(JSON.parse(JSON.stringify(l.map((c) => c.text))), ['First <b>one</b>', 'Second', 'Third']);
  assert.deepEqual(JSON.parse(JSON.stringify(l.map((c) => c.when))), ['As it goes live · pinned', '30 min after', '2 h after']);
  assert.equal(F.commentList('Only this', []).length, 1);
  assert.equal(F.commentList('Only this', undefined)[0].text, 'Only this');
  assert.equal(F.commentList('', []).length, 0);
  assert.equal(F.commentList(null, [{ text: '' }, null]).length, 0);
});
test('every comment is in the preview, one slide each, with arrows and a counter', () => {
  for (const size of ['phone', 'desktop']) {
    const c = mk({ size, comments: F.commentList('', PLAN) });
    assert.equal(find(c, 'uf-fc').length, 3, size);
    for (const t of ['First <b>one</b>', 'Second', 'Third', '30 min after']) assert.ok(words(c).includes(t), t);
    assert.equal(find(c, 'uf-arrow').length, 2);
    assert.equal(find(c, 'uf-count')[0].textContent, '1 of 3');
    for (const b of find(c, 'uf-arrow')) { assert.equal(b.attrs.type, 'button'); assert.ok(b.attrs['aria-label']); }
  }
});
test('the arrows and a swipe move the counter and stop at both ends', () => {
  const c = mk({ comments: F.commentList('', PLAN) });
  const track = find(c, 'uf-track')[0], [prev, next] = find(c, 'uf-arrow'), count = find(c, 'uf-count')[0];
  track.clientWidth = 300; track.scrollLeft = 0; track.scrollTo = (o) => { track.scrollLeft = o.left; };
  const click = (b) => b.on.click.forEach((f) => f());
  click(prev); assert.equal(track.scrollLeft, 0);
  click(next); assert.equal(track.scrollLeft, 300); assert.equal(count.textContent, '2 of 3');
  click(next); click(next); assert.equal(track.scrollLeft, 600); assert.equal(count.textContent, '3 of 3');
  track.scrollLeft = 310; track.on.scroll.forEach((f) => f()); assert.equal(count.textContent, '2 of 3');
});
test('one comment has no arrows; the old firstComment option still works', () => {
  assert.equal(find(mk({ comments: F.commentList('Hello', []) }), 'uf-arrow').length, 0);
  assert.equal(find(mk({ firstComment: 'Hello' }), 'uf-fc').length, 1);
  assert.equal(find(mk({}), 'uf-fc').length, 0);
});
test('the client page, the approval link page and the team editor all pass every comment', () => {
  assert.match(rd('public/app/door.js'), /comments: window\.UNSFeed\.commentList\(P\.first_comment, P\.comment_plan\)/);
  assert.match(rd('public/app/review.js'), /comments: window\.UNSFeed\.commentList\(D\.first_comment, D\.comment_plan\)/);
  assert.match(rd('public/app/js/delivery.js'), /comments: window\.UNSFeed\.commentList\(f\.first_comment, f\.comment_plan\)/);
});

// ---- 1.9.32: the card looks like LinkedIn: the real photo, the headline, "1h" and a globe, reaction badges, our own icons
const flat = (n, out = []) => { if (!n) return out; if (n.text) out.push(n.text); if (n.textContent) out.push(n.textContent); (n.children || []).forEach((c) => flat(c, out)); return out; };
const tagged = (n, tag, out = []) => { if (n && n.tagName === tag) out.push(n); (n && n.children || []).forEach((c) => tagged(c, tag, out)); return out; };
test('photoOk: only our own avatar links or a plain image data link may be shown as a photo', () => {
  for (const u of ['/app/api/avatar/user/u_1?v=3', '/app/api/avatar/client/c_9?v=1700000000', 'data:image/png;base64,iVBORw0KGgo=', 'data:image/jpeg;base64,/9j/4AA=', 'data:image/webp;base64,UklGR='])
    assert.equal(F.photoOk(u), true, u);
  for (const u of ['javascript:alert(1)', 'https://evil.example/a.png', '//evil.example/a.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PGI+', '/app/api/avatar/user/../../x', '/app/api/avatar/user/u_1?v=3"onerror="x', '', null, 42])
    assert.equal(F.photoOk(u), false, String(u));
});
test('the card shows the photo when there is one, the first letter when not', () => {
  const withPhoto = F.card({ name: 'Ali Hamza', photo: '/app/api/avatar/user/u_1?v=3', headline: 'Founder at UNS', body: 'Hi' });
  const av = find(withPhoto, 'uf-av')[0], im = tagged(av, 'IMG')[0];
  assert.ok(im, 'an image in the avatar'); assert.equal(im.src, '/app/api/avatar/user/u_1?v=3'); assert.equal(im.alt, '');
  const noPhoto = F.card({ name: 'Ali Hamza', photo: 'javascript:alert(1)', body: 'Hi' });
  assert.equal(tagged(find(noPhoto, 'uf-av')[0], 'IMG').length, 0, 'an unsafe photo link is never used');
  assert.equal(find(noPhoto, 'uf-av')[0].textContent, 'A');
});
test('the headline sits under the name as text; HTML in it stays text', () => {
  const c = F.card({ name: 'Maria', headline: '<img src=x onerror=alert(1)> Helping people move abroad', body: 'Hi' });
  const h = find(c, 'uf-hl')[0];
  assert.equal(h.textContent, '<img src=x onerror=alert(1)> Helping people move abroad');
  assert.equal(tagged(h, 'IMG').length, 0);
  assert.equal(find(F.card({ name: 'Maria', body: 'Hi' }), 'uf-hl').length, 0, 'no headline, no empty line');
});
test('the time line reads like LinkedIn: 1h, a dot and the globe', () => {
  const c = F.card({ name: 'Maria', body: 'Hi' });
  const sub = find(c, 'uf-sub')[0];
  assert.ok(flat(sub).join('').startsWith('1h • '), flat(sub).join(''));
  assert.equal(tagged(sub, 'SVG').length, 1, 'a globe icon');
});
test('reactions show three coloured badges (like, celebrate, love) with the number', () => {
  const c = F.card({ name: 'Maria', body: 'Hi', counts: { reactions: 128, comments: 14, reposts: 3 } });
  const b = find(c, 'uf-rx');
  assert.equal(b.length, 3);
  assert.deepEqual(b.map((x) => x.className.split(' ')[1]), ['like', 'clap', 'love']);
  assert.ok(flat(find(c, 'uf-cnt')[0]).join(' ').includes('128'));
});
test('the action bar has Like, Comment, Repost, Send, each with a drawn icon', () => {
  const c = F.card({ name: 'Maria', body: 'Hi' });
  const bar = find(c, 'uf-bar')[0];
  assert.deepEqual(bar.children.map((s) => s.children[1].text), ['Like', 'Comment', 'Repost', 'Send']);
  bar.children.forEach((s) => assert.equal(s.children[0].tagName, 'SVG'));
});
test('See it in the feed: the post sits between two grey placeholder posts, on a phone or a computer', () => {
  const v = F.feedView({ name: 'Maria', body: 'Hi' }, 'phone');
  assert.equal(find(v, 'uf-ghost').length, 2);
  assert.equal(find(v, 'uf-card').length, 1);
  assert.ok(v.className.includes('phone'));
  assert.ok(F.feedView({ name: 'Maria', body: 'Hi' }, 'desktop').className.includes('desktop'));
  assert.ok(F.feedView({ name: 'Maria', body: 'Hi' }, 'nonsense').className.includes('phone'), 'unknown size falls back to phone');
});
