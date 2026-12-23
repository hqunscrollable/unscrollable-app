// 1.9.12: Inspiration. Posts we like from anyone, saved with the button. Tags, notes and what a founder may change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { INSP_TAGS, TAG_LABEL, cleanInspEdit } from '../../src/inspiration.js';

test('the tags: Hook, Format, Topic, Visual', () => {
  assert.deepEqual(INSP_TAGS, ['hook', 'format', 'topic', 'visual']);
  assert.equal(TAG_LABEL.hook, 'Hook');
});
test('a tag and a note, both optional, both checked', () => {
  assert.deepEqual(cleanInspEdit({ tag: 'hook', note: '  Great first line  ' }).v, { tag: 'hook', note: 'Great first line' });
  assert.deepEqual(cleanInspEdit({ tag: null }).v, { tag: null });
  assert.deepEqual(cleanInspEdit({ note: '' }).v, { note: null });
  assert.equal(cleanInspEdit({ tag: 'meme' }).err, 'Pick Hook, Format, Topic or Visual.');
  assert.match(cleanInspEdit({ note: 'x'.repeat(501) }).err, /500/);
  assert.match(cleanInspEdit({ note: 5 }).err, /text/);
  assert.equal(cleanInspEdit({ note: '<b>x</b>' }).v.note, '<b>x</b>');   // kept as text, screens escape it
  assert.match(cleanInspEdit({}).err, /Nothing/);
  assert.match(cleanInspEdit({ text: 'rewrite' }).err, /Nothing|only/);
  assert.ok(cleanInspEdit(null).err);
});

// 1.9.51: favourites and people. A starred post, a person we like, and a safe link to their profile.
import { personKey, profileLink, cleanPerson } from '../../src/inspiration.js';

test('a post can be starred and unstarred, and only with true or false', () => {
  assert.deepEqual(cleanInspEdit({ fav: true }).v, { fav: 1 });
  assert.deepEqual(cleanInspEdit({ fav: false }).v, { fav: 0 });
  for (const bad of ['yes', 1, null, {}]) assert.match(cleanInspEdit({ fav: bad }).err, /star/i, JSON.stringify(bad));
});

test('one person is one key, however the name is typed', () => {
  assert.equal(personKey('  Ansh   JAIN '), 'ansh jain');
  assert.equal(personKey('kartik B.'), 'kartik b.');
  assert.equal(personKey(''), ''); assert.equal(personKey(null), ''); assert.equal(personKey(5), '');
});

test('a profile link is only a real LinkedIn person or company', () => {
  assert.equal(profileLink('https://www.linkedin.com/in/ansh-jain/?x=1'), 'https://www.linkedin.com/in/ansh-jain/');
  assert.equal(profileLink('https://linkedin.com/company/unscrollable/posts/'), 'https://www.linkedin.com/company/unscrollable/');
  for (const bad of ['http://www.linkedin.com/in/a-b', 'https://evil.example/in/a-b', 'https://www.linkedin.com.evil.example/in/a', 'https://www.linkedin.com/feed/', 'javascript:alert(1)', 'https://www.linkedin.com/in/', 'x'.repeat(600), null, 7])
    assert.equal(profileLink(bad), null, String(bad).slice(0, 60));
});

test('starring a person needs their name and true or false', () => {
  assert.deepEqual(cleanPerson({ name: '  Ansh  Jain ', fav: true }).v, { name: 'Ansh Jain', key: 'ansh jain', fav: true });
  for (const bad of [null, [], {}, { name: '', fav: true }, { name: 'x'.repeat(121), fav: true }, { name: 'A', fav: 'yes' }, { name: ['A'], fav: true }]) assert.ok(cleanPerson(bad).err, JSON.stringify(bad));
});
