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

// 1.9.51: people, favourites and "copy all"
import { personKey as serverKey } from '../../src/inspiration.js';
const items = [
  { id: 'a', author: 'Ansh Jain', text: 'one', posted_at: '2026-12-01T00:00:00Z', fav: true, tag: 'hook', saved_by: 'Ali' },
  { id: 'b', author: 'ansh  jain', text: 'two\nlines', posted_at: '2026-12-10T00:00:00Z', author_url: 'https://www.linkedin.com/in/ansh-jain/', saved_by: 'Ali' },
  { id: 'c', author: 'Mahe Ghanchi', text: '', posted_at: '2026-12-05T00:00:00Z', saved_by: 'Tabish' },
  { id: 'd', author: '', text: 'nameless', saved_by: 'Ali' }
];

test('the page and the server agree on who is the same person', () => {
  for (const n of ['  Ansh   JAIN ', 'kartik B.', '', 'É  Ünal']) assert.equal(N.personKey(n), serverKey(n), n);
});

test('people: one card each, favourites first, then by number of posts', () => {
  const p = N.people(items, ['mahe ghanchi']);
  assert.deepEqual(JSON.parse(JSON.stringify(p.map((x) => [x.name, x.count, x.fav]))), [['Mahe Ghanchi', 1, true], ['Ansh Jain', 2, false]]);
  assert.equal(p[1].url, 'https://www.linkedin.com/in/ansh-jain/');
  assert.equal(p[1].last, '2026-12-10T00:00:00Z');
  assert.equal(N.people([], []).length, 0);
});

test('which posts show: all, favourites, one person, with tag and saved-by filters', () => {
  const ids = (o) => JSON.parse(JSON.stringify(N.show(items, o).map((x) => x.id)));
  assert.deepEqual(ids({ view: 'all' }), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids({ view: 'fav' }), ['a']);
  assert.deepEqual(ids({ view: 'people', person: 'ansh jain' }), ['a', 'b']);
  assert.deepEqual(ids({ view: 'people', person: 'ansh jain', tag: 'hook' }), ['a']);
  assert.deepEqual(ids({ view: 'all', who: 'Tabish' }), ['c']);
  assert.deepEqual(ids({ view: 'all', tag: 'none' }), ['b', 'c', 'd']);
});

test('copy all: the texts as saved, empty ones left out, two blank lines between', () => {
  assert.equal(N.copyText(items.slice(0, 3)), 'one\n\n\ntwo\nlines');
  assert.equal(N.copyText([]), '');
});

test('their profile: the saved link if it is really LinkedIn, otherwise a LinkedIn search for the name', () => {
  assert.equal(N.profileHref({ name: 'A B', url: 'https://www.linkedin.com/in/a-b/' }), 'https://www.linkedin.com/in/a-b/');
  assert.equal(N.profileHref({ name: 'A & B', url: 'javascript:alert(1)' }), 'https://www.linkedin.com/search/results/all/?keywords=A%20%26%20B');
});

test('download all: one plain text file with every post, its date and its link', () => {
  const u = (n) => 'https://www.linkedin.com/feed/update/urn:li:activity:' + n + '/';
  const t = N.downloadText('Ansh\n  Jain', [
    { text: '  one\nmore ', posted_at: '2026-12-03T10:00:00Z', url: u(1), files: [] },
    { text: '', posted_at: '2026-11-20T10:00:00Z', url: u(2), files: [{ id: 'a' }, { id: 'b' }] },
    { text: 'three', posted_at: null, url: u(3), files: [{ id: 'c' }] }
  ]);
  assert.equal(t, 'Ansh Jain: 3 saved posts\n\n----------\n\n'
    + 'Posted 3 Dec 2026\n\none\nmore\n\n' + u(1) + '\n\n----------\n\n'
    + 'Posted 20 Nov 2026\n\n(No text was saved.)\n(2 images, not in this file. Open the link to see them.)\n\n' + u(2) + '\n\n----------\n\n'
    + 'three\n(1 image, not in this file. Open the link to see it.)\n\n' + u(3) + '\n');
  assert.equal(N.downloadText('A', [{ text: 'x', url: u(9) }]).split('\n')[0], 'A: 1 saved post');
});

test('the file name is made only of safe characters, whatever the writer is called', () => {
  assert.equal(N.fileName('Ansh Jain'), 'uns-posts-ansh-jain.txt');
  assert.equal(N.fileName('kartik B.'), 'uns-posts-kartik-b.txt');
  assert.equal(N.fileName('..\\..//etc/passwd'), 'uns-posts-etc-passwd.txt');
  assert.equal(N.fileName('CON'), 'uns-posts-con.txt');
  assert.equal(N.fileName('a\u202Egpj.exe\u0000'), 'uns-posts-a-gpj-exe.txt');
  assert.equal(N.fileName('\u0639\u0644\u06cc \u062d\u0633\u0646'), 'uns-posts-\u0639\u0644\u06cc-\u062d\u0633\u0646.txt');
  for (const bad of ['', '\uD83D\uDD25\uD83D\uDD25', '...', null, undefined]) assert.equal(N.fileName(bad), 'uns-posts-writer.txt');
  assert.equal(N.fileName('x'.repeat(500)), 'uns-posts-' + 'x'.repeat(60) + '.txt');
});

test('download all: newest post first, whatever order they were saved in', () => {
  const xs = [{ text: 'old', posted_at: '2026-01-05T10:00:00Z', url: 'u1' }, { text: 'nodate', posted_at: null, url: 'u2' }, { text: 'new', posted_at: '2026-06-05T10:00:00Z', url: 'u3' }];
  const t = N.downloadText('A', xs);
  assert.ok(t.indexOf('new') < t.indexOf('old') && t.indexOf('old') < t.indexOf('nodate'), t);
  assert.equal(xs[0].text, 'old', 'the list on screen is not reordered');
});
