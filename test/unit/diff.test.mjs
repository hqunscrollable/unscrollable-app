import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordDiff } from '../../src/diff.js';

const join = (ops, t) => ops.filter((o) => o.t === t).map((o) => o.s).join('');
test('same text is all "same"', () => {
  const d = wordDiff('Hello brave world', 'Hello brave world');
  assert.ok(d.every((o) => o.t === 'same'));
  assert.equal(d.map((o) => o.s).join(''), 'Hello brave world');
});
test('added and removed words are marked', () => {
  const d = wordDiff('We cut onboarding from three weeks', 'We cut onboarding from three weeks to four days');
  assert.equal(join(d, 'add').trim(), 'to four days');
  assert.equal(join(d, 'del'), '');
  const e = wordDiff('one two three', 'one three');
  assert.equal(join(e, 'del').trim(), 'two');
});
test('rebuilding the new text from same and add gives exactly the new text, old text from same and del', () => {
  const a = 'Line one\n\nLine two is here', b = 'Line one\n\nLine 2 is here now';
  const d = wordDiff(a, b);
  assert.equal(d.filter((o) => o.t !== 'del').map((o) => o.s).join(''), b);
  assert.equal(d.filter((o) => o.t !== 'add').map((o) => o.s).join(''), a);
});
test('empty sides', () => {
  assert.deepEqual(wordDiff('', ''), []);
  assert.equal(join(wordDiff('', 'new text'), 'add'), 'new text');
  assert.equal(join(wordDiff('old text', ''), 'del'), 'old text');
});
test('bad input does not throw', () => {
  for (const v of [null, undefined, 5, [], {}]) assert.doesNotThrow(() => wordDiff(v, 'x'));
});
test('3000 character texts finish quickly', () => {
  const a = ('word ' + 'a'.repeat(3)).repeat(300), b = a.replace(/word/g, (m, i) => (i % 3 ? m : 'term'));
  const t = Date.now(); wordDiff(a, b); assert.ok(Date.now() - t < 1500);
});
