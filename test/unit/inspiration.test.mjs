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
