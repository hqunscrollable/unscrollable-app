// 1.9.9: post text formatting. LinkedIn has no bold or italic, so we swap letters for Unicode look-alikes, like the tools people use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = { window: {} };
runInNewContext(readFileSync(new URL('../../public/app/js/fmt.js', import.meta.url), 'utf8'), ctx);
const F = ctx.window.UNSFmt;
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));   // sandbox objects are not deepEqual across realms
const all = (t, kind) => F.style(t, 0, t.length, kind).text;

test('bold, italic and both', () => {
  assert.equal(all('Hello 42', 'bold'), '𝗛𝗲𝗹𝗹𝗼 𝟰𝟮');
  assert.equal(all('Hello', 'italic'), '𝘏𝘦𝘭𝘭𝘰');
  assert.equal(all(all('Hi', 'bold'), 'italic'), '𝙃𝙞');           // bold, then italic, is bold italic
  assert.equal(all(all('Hi', 'italic'), 'bold'), '𝙃𝙞');
});

test('pressing the same button again takes the style off', () => {
  assert.equal(all(all('Hello 42', 'bold'), 'bold'), 'Hello 42');
  assert.equal(all(all(all('Hi', 'bold'), 'italic'), 'bold'), '𝘏𝘪');   // bold italic, minus bold, is italic
  assert.equal(all(all('Hi', 'underline'), 'underline'), 'Hi');
});

test('underline and strikethrough mark each letter, not the spaces', () => {
  assert.equal(all('a b', 'underline'), 'a̲ b̲');
  assert.equal(all('a b', 'strike'), 'a̶ b̶');
  assert.equal(all(all('ab', 'bold'), 'strike'), '𝗮̶𝗯̶');
});

test('only the selected part changes, and the selection follows it', () => {
  const r = F.style('Say hello now', 4, 9, 'bold');
  assert.equal(r.text, 'Say 𝗵𝗲𝗹𝗹𝗼 now');
  assert.equal(r.text.slice(r.start, r.end), '𝗵𝗲𝗹𝗹𝗼');
  const u = F.style(r.text, r.start, r.end, 'bold');
  assert.equal(u.text, 'Say hello now');
  assert.equal(u.text.slice(u.start, u.end), 'hello');
});

test('a mixed selection gets the style everywhere first', () => {
  const t = 'ab'; const half = F.style(t, 0, 1, 'bold').text;   // 𝗮b
  assert.equal(all(half, 'bold'), '𝗮𝗯');
});

test('emoji, accents and other scripts are left as they are', () => {
  assert.equal(all('café 🚀 مرحبا', 'bold'), '𝗰𝗮𝗳é 🚀 مرحبا');
  assert.equal(F.plain('𝗰𝗮𝗳é 🚀'), 'café 🚀');
});

test('plain text back from any style', () => {
  assert.equal(F.plain('𝗛𝗲𝘭𝘭𝙤 a̲b̶ 𝟰'), 'Hello ab 4');
});

test('bullet and numbered lists, line by line, and off again', () => {
  const t = 'First\nSecond\nThird';
  const b = F.list(t, 0, t.length, 'bullet');
  assert.equal(b.text, '• First\n• Second\n• Third');
  assert.equal(F.list(b.text, 0, b.text.length, 'bullet').text, t);
  const n = F.list(t, 0, t.length, 'number');
  assert.equal(n.text, '1. First\n2. Second\n3. Third');
  assert.equal(F.list(n.text, 0, n.text.length, 'number').text, t);
  assert.equal(F.list(b.text, 0, b.text.length, 'number').text, '1. First\n2. Second\n3. Third');   // bullets become numbers
  assert.equal(F.list('One\n\nTwo', 0, 8, 'bullet').text, '• One\n\n• Two');   // empty lines stay empty
  const mid = F.list('A\nB\nC', 2, 3, 'bullet');   // cursor on the middle line only
  assert.equal(mid.text, 'A\n• B\nC');
});

test('counts: characters as LinkedIn sees them and words', () => {
  same(F.counts('Hello world'), { chars: 11, words: 2 });
  same(F.counts('𝗛𝗶 🚀'), { chars: 4, words: 2 });   // one styled letter or emoji is one character
  same(F.counts('  \n '), { chars: 4, words: 0 });
  same(F.counts(''), { chars: 0, words: 0 });
  assert.equal(F.units('𝗛𝗶'), 4);   // but it takes two places of the 3,000 in storage
});

test('nonsense in, no crash out', () => {
  assert.equal(F.style(null, 0, 0, 'bold').text, '');
  assert.equal(F.style('abc', 5, 1, 'bold').text, 'abc');
  assert.equal(F.style('abc', 0, 3, 'wobble').text, 'abc');
  assert.equal(F.list(undefined, 0, 0, 'bullet').text, '');
});
