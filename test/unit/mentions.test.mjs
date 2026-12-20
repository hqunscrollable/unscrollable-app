// 1.9.48: mentions in the post editor. The body keeps a plain @Name. A saved name with a LinkedIn id becomes a real tag when the post is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, readTarget, splitMentions, findMentions, mentionToken, kindOfUrn } from '../../src/mentions.js';
import { littleText, postBody } from '../../src/publish.js';

const book = [
  { name: 'Hired Abroad', urn: 'urn:li:organization:12345678' },
  { name: 'Katarzyna Slezak', urn: 'urn:li:person:aB3_xY-9' },
  { name: 'Kat', urn: null },                         // saved without an id: stays plain text
  { name: 'Acme Co', urn: 'urn:li:organization:42' }
];

test('cleanName keeps normal names and refuses markup characters', () => {
  assert.deepEqual(cleanName('  Katarzyna   Slezak '), { v: 'Katarzyna Slezak' });
  assert.deepEqual(cleanName("Zoë O'Brien-Smith & Co."), { v: "Zoë O'Brien-Smith & Co." });
  for (const bad of ['', '   ', 'a'.repeat(101), 'Anna [x]', 'Anna (x)', '<b>Anna</b>', 'a|b', 'a{b}', '@Anna', '#Anna', 'a\\b', 'a*b', 'a_b', 'a~b']) assert.ok(cleanName(bad).err, 'refused: ' + bad);
  for (const bad of [null, undefined, 5, {}, [], true]) assert.ok(cleanName(bad).err);
  assert.equal(cleanName('Anna\u0000\u0007 Lee\n').v, 'Anna Lee', 'control characters and line breaks are dropped');
});

test('readTarget: ids and links a founder may paste', () => {
  assert.deepEqual(readTarget('urn:li:organization:12345678'), { kind: 'organization', urn: 'urn:li:organization:12345678', url: null });
  assert.deepEqual(readTarget('urn:li:company:77'), { kind: 'organization', urn: 'urn:li:organization:77', url: null });
  assert.deepEqual(readTarget(' urn:li:person:aB3_xY-9 '), { kind: 'person', urn: 'urn:li:person:aB3_xY-9', url: null });
  assert.deepEqual(readTarget('https://www.linkedin.com/company/12345678/'), { kind: 'organization', urn: 'urn:li:organization:12345678', url: null });
  assert.deepEqual(readTarget('linkedin.com/company/12345678/admin/'), { kind: 'organization', urn: 'urn:li:organization:12345678', url: null });
  // the people search address that "See all employees" opens holds the number
  assert.equal(readTarget('https://www.linkedin.com/search/results/people/?currentCompany=%5B%2299887766%22%5D&origin=COMPANY_PAGE_CANNED_SEARCH').urn, 'urn:li:organization:99887766');
  assert.equal(readTarget('https://www.linkedin.com/search/results/people/?currentCompany=["5511"]').urn, 'urn:li:organization:5511');
  // a name in the address is not an id: the mention stays plain text, with the link kept
  assert.deepEqual(readTarget('https://www.linkedin.com/company/hired-abroad/'), { kind: 'organization', urn: null, url: 'https://www.linkedin.com/company/hired-abroad/' });
  assert.deepEqual(readTarget('https://uk.linkedin.com/in/katarzyna-slezak-123?utm_source=x#top'), { kind: 'person', urn: null, url: 'https://www.linkedin.com/in/katarzyna-slezak-123/' });
  assert.equal(readTarget('').kind, undefined);
});

test('readTarget refuses anything that is not LinkedIn, and odd ids', () => {
  for (const bad of [
    'https://evil.example/in/anna', 'https://linkedin.com.evil.example/in/anna', 'https://www.linkedin.com@evil.example/in/anna', 'javascript:alert(1)',
    'https://www.linkedin.com/feed/', 'https://www.linkedin.com/in/', 'https://www.linkedin.com/in/<script>', 'urn:li:person:', 'urn:li:person:a b', 'urn:li:person:' + 'a'.repeat(80),
    'urn:li:organization:abc', 'urn:li:organization:' + '9'.repeat(30), 'urn:li:share:123', 'http://www.linkedin.com/in/anna', 'x'.repeat(5000), 'urn:li:organization:12) injected', null, undefined, 7, {}, []
  ]) assert.ok(readTarget(bad).err, 'refused: ' + String(bad).slice(0, 40));
});

test('kindOfUrn', () => {
  assert.equal(kindOfUrn('urn:li:person:abc'), 'person');
  assert.equal(kindOfUrn('urn:li:organization:5'), 'organization');
  assert.equal(kindOfUrn('urn:li:share:5'), null);
  assert.equal(kindOfUrn(null), null);
});

test('mentionToken writes LinkedIn little text and escapes the reserved characters', () => {
  assert.equal(mentionToken('Hired Abroad', 'urn:li:organization:12345678'), '@[Hired Abroad](urn:li:organization:12345678)');
  assert.equal(mentionToken('Katarzyna Slezak', 'urn:li:person:aB3_xY-9'), '@[Katarzyna Slezak](urn:li:person:aB3\\_xY-9)');
});

test('splitMentions finds a saved name after @ and leaves everything else', () => {
  const parts = splitMentions('Thanks @Hired Abroad and @Katarzyna Slezak!', book);
  assert.deepEqual(parts, [{ s: 'Thanks ' }, { name: 'Hired Abroad', urn: 'urn:li:organization:12345678' }, { s: ' and ' }, { name: 'Katarzyna Slezak', urn: 'urn:li:person:aB3_xY-9' }, { s: '!' }]);
  assert.deepEqual(splitMentions('no mentions here', book), [{ s: 'no mentions here' }]);
  assert.deepEqual(splitMentions('', book), []);
});

test('a saved name without an id is not tagged, and a name must end where a word ends', () => {
  assert.deepEqual(splitMentions('hi @Kat', book), [{ s: 'hi @Kat' }]);                       // no id: plain text
  assert.deepEqual(splitMentions('hi @Acme Company', book), [{ s: 'hi @Acme Company' }]);     // not the whole word
  assert.deepEqual(splitMentions('hi @Acme Co, welcome', book), [{ s: 'hi ' }, { name: 'Acme Co', urn: 'urn:li:organization:42' }, { s: ', welcome' }]);
  assert.deepEqual(splitMentions('mail me at x@Acme Co', book), [{ s: 'mail me at x@Acme Co' }]);   // an e-mail address is not a mention
  assert.deepEqual(splitMentions('hi @acme co', book), [{ s: 'hi @acme co' }]);                // LinkedIn matches the case, so do we
});

test('the longest saved name wins', () => {
  const b = [{ name: 'Ann', urn: 'urn:li:person:1' }, { name: 'Ann Lee', urn: 'urn:li:person:2' }];
  assert.deepEqual(splitMentions('@Ann Lee wrote', b)[0], { name: 'Ann Lee', urn: 'urn:li:person:2' });
  assert.deepEqual(splitMentions('@Ann wrote', b)[0], { name: 'Ann', urn: 'urn:li:person:1' });
});

test('a bad book never breaks the text', () => {
  for (const b of [null, undefined, 'x', [null, 5, {}, { name: 'A', urn: 'urn:li:share:9' }, { name: 7, urn: 'urn:li:person:1' }, { name: 'B', urn: 'urn:li:person:x) injected' }]]) {
    assert.deepEqual(splitMentions('hi @A and @B', b), [{ s: 'hi @A and @B' }]);
  }
});

test('findMentions lists each saved name used in the text once, with or without an id', () => {
  assert.deepEqual(findMentions('Thanks @Hired Abroad, @Kat and @Hired Abroad again. Not @Nobody.', book).map((m) => m.name), ['Hired Abroad', 'Kat']);
  assert.deepEqual(findMentions('', book), []);
  const f = findMentions('@Kat @Acme Co', book);
  assert.deepEqual(f.map((m) => !!m.urn), [false, true]);
});

test('littleText with a book: tags saved names, still escapes and keeps hashtags', () => {
  assert.equal(littleText('Thanks @Hired Abroad! #growth', book), 'Thanks @[Hired Abroad](urn:li:organization:12345678)! {hashtag|\\#|growth}');
  assert.equal(littleText('Hi @Katarzyna Slezak (CEO) #a_b', book), 'Hi @[Katarzyna Slezak](urn:li:person:aB3\\_xY-9) \\(CEO\\) {hashtag|\\#|a\\_b}');
  assert.equal(littleText('hi @Kat', book), 'hi \\@Kat');                  // no id: the @ stays plain text
  assert.equal(littleText('hi @Hired Abroad'), 'hi \\@Hired Abroad');      // no book: same as before 1.9.48
});

test('a name cannot carry its own markup into the tag', () => {
  const evil = [{ name: 'Bob', urn: 'urn:li:person:1' }];
  assert.equal(littleText('@Bob](urn:li:person:2) @[x](urn:li:person:3)', evil), '@[Bob](urn:li:person:1)\\]\\(urn:li:person:2\\) \\@\\[x\\]\\(urn:li:person:3\\)');
});

test('postBody carries the tags in the commentary', () => {
  const b = postBody({ author: 'urn:li:person:me', text: 'Thanks @Acme Co', book });
  assert.equal(b.commentary, 'Thanks @[Acme Co](urn:li:organization:42)');
});

test('security: hidden direction and zero width characters cannot disguise a name', () => {
  assert.equal(cleanName('Anna\u202eEvil\u202c').v, 'Anna Evil');
  assert.equal(cleanName('A\u200bnna\u2066x\u2069').v, 'A nna x');
  assert.equal(cleanName('\ufeffAnna').v, 'Anna');
  assert.ok(cleanName('\u202e\u200b').err, 'only hidden characters is no name');
});

test('security: thousands of @ signs and a full list stay fast', () => {
  const big = Array.from({ length: 500 }, (_, i) => ({ name: 'Name Number ' + i, urn: 'urn:li:person:p' + i }));
  const text = '@'.repeat(3000);
  const t0 = Date.now();
  splitMentions(text, big); findMentions(text, big); littleText(text, big); littleText('@Name Number 499 '.repeat(170), big);
  assert.ok(Date.now() - t0 < 1000, 'took ' + (Date.now() - t0) + ' ms');
});
