// 1.9.48: the editor side of mentions (public/app/js/mention.js): spotting "@ and a few letters" at the caret, filtering the list, inserting the name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { findMentions } from '../../src/mentions.js';

const ctx = { window: {} };
runInNewContext(readFileSync(new URL('../../public/app/js/mention.js', import.meta.url), 'utf8'), ctx);
const M = ctx.window.UNSMention;
const j = (x) => JSON.parse(JSON.stringify(x));   // objects made inside the sandbox are not deepEqual across realms

test('atQuery: an @ at the start of a word, with what was typed after it', () => {
  assert.deepEqual(j(M.atQuery('Thanks @', 8)), { start: 7, query: '' });
  assert.deepEqual(j(M.atQuery('Thanks @Kat', 11)), { start: 7, query: 'Kat' });
  assert.deepEqual(j(M.atQuery('@Hired Ab', 9)), { start: 0, query: 'Hired Ab' });
  assert.deepEqual(j(M.atQuery('line one\n@An', 12)), { start: 9, query: 'An' });
  assert.deepEqual(j(M.atQuery('(@An', 4)), { start: 1, query: 'An' });
  assert.deepEqual(j(M.atQuery('Thanks @Kat and more', 11)), { start: 7, query: 'Kat' });   // only up to the caret
});

test('atQuery: not a mention', () => {
  assert.equal(M.atQuery('mail me@acme.com', 16), null);        // an e-mail address
  assert.equal(M.atQuery('no at sign', 5), null);
  assert.equal(M.atQuery('@Kat done\nnext line', 19), null);     // the @ is on an earlier line
  assert.equal(M.atQuery('@' + 'a'.repeat(40), 41), null);       // too long to be a name being typed
  assert.equal(M.atQuery('Hi @@', 5), null);
  assert.equal(M.atQuery('', 0), null);
  assert.equal(M.atQuery(null, 0), null);
  assert.equal(M.atQuery('abc', 99), null);
});

const list = [
  { name: 'Hired Abroad', kind: 'organization', tag: true }, { name: 'Katarzyna Slezak', kind: 'person', tag: true },
  { name: 'Kat Smith', kind: 'person', tag: false }, { name: 'Acme Co', kind: 'organization', tag: false }, { name: 'The Kat Cafe', kind: 'organization', tag: true }
];
test('filter: names that start with the letters first, then names that hold them, any letter case', () => {
  assert.deepEqual(j(M.filter(list, 'kat')).map((x) => x.name), ['Katarzyna Slezak', 'Kat Smith', 'The Kat Cafe']);
  assert.deepEqual(j(M.filter(list, '')).map((x) => x.name), list.map((x) => x.name));
  assert.deepEqual(j(M.filter(list, 'zzz')), []);
  assert.equal(M.filter(Array.from({ length: 30 }, (_, i) => ({ name: 'N' + i })), '').length, 8);
  assert.deepEqual(j(M.filter(null, 'a')), []);
});

test('insertAt puts the name where the typed letters were, with a space after', () => {
  assert.deepEqual(j(M.insertAt('Thanks @Ka', 7, 10, 'Katarzyna Slezak')), { text: 'Thanks @Katarzyna Slezak ', caret: 25 });
  assert.deepEqual(j(M.insertAt('Thanks @Ka, bye', 7, 10, 'Kat Smith')), { text: 'Thanks @Kat Smith, bye', caret: 17 });   // punctuation follows: no extra space
  assert.deepEqual(j(M.insertAt('Hi @', 3, 4, 'Acme Co')), { text: 'Hi @Acme Co ', caret: 12 });
  assert.equal(M.insertAt('x'.repeat(2995) + '@', 2995, 2996, 'Katarzyna Slezak'), null);   // would go over 3,000
});

test('spans finds each saved name written with its @, and agrees with the server', () => {
  const names = ['Hired Abroad', 'Kat', 'Acme Co'];
  const t = 'Thanks @Hired Abroad, @Kat! mail x@Acme Co and @Acme Company and @Acme Co';
  assert.deepEqual(j(M.spans(t, names)), [[7, 20], [22, 26], [t.length - 8, t.length]]);
  assert.deepEqual(j(M.spans('', names)), []);
  assert.deepEqual(j(M.spans('@Kat', null)), []);
  const book = names.map((n) => ({ name: n, urn: 'urn:li:person:1' }));
  for (const text of [t, '@Kat@Kat', 'hi @Kat.', '(@Kat)', 'hi.@Kat', '@KatKat', '@Kat_x', '@Hired Abroad Inc']) {
    const mine = [...new Set(j(M.spans(text, names)).map(([a, b]) => text.slice(a + 1, b)))];
    assert.deepEqual(mine, findMentions(text, book).map((m) => m.name), 'same names as the server for: ' + text);
    assert.equal(M.spans(text, names).length > 0, findMentions(text, book).length > 0, 'same verdict as the server for: ' + text);
  }
});

test('used lists the saved names found in the text, once each, and whether they tag', () => {
  assert.deepEqual(j(M.used('Thanks @Kat Smith, @Hired Abroad and @Kat Smith', list)), [{ name: 'Kat Smith', tag: false }, { name: 'Hired Abroad', tag: true }]);
  assert.deepEqual(j(M.used('nothing', list)), []);
});

test('the editor module loads with the other post editor files, before the post screen', () => {
  const boot = readFileSync(new URL('../../public/app/js/boot.js', import.meta.url), 'utf8');
  const later = /LATER = \[([^\]]*)\]/.exec(boot)[1];
  assert.ok(later.indexOf("'mention.js'") > later.indexOf("'feed.js'") && later.indexOf("'mention.js'") < later.indexOf("'delivery.js'"));
});
