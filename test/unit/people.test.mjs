// 1.9.32: everyone whose posts we write (founders and clients) has a LinkedIn photo and headline for the preview.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headlineOk, HEADLINE_MAX } from '../../src/people.js';
import { readUserinfo } from '../../src/linkedin.js';

test('a headline is cleaned: spaces trimmed and squeezed, kept as typed otherwise', () => {
  assert.deepEqual(headlineOk('  Helping skilled people   get hired abroad | Work permits  '), { ok: true, value: 'Helping skilled people get hired abroad | Work permits' });
  assert.deepEqual(headlineOk('Founder @ UNS · Builder 🚀'), { ok: true, value: 'Founder @ UNS · Builder 🚀' });
});
test('an empty headline clears it', () => {
  for (const v of ['', '   ', null]) assert.deepEqual(headlineOk(v), { ok: true, value: null }, String(v));
});
test('HTML is kept as plain text, never changed or run', () => {
  assert.deepEqual(headlineOk('<b>Bold</b> & <script>x</script>'), { ok: true, value: '<b>Bold</b> & <script>x</script>' });
});
test('too long, not text, or with hidden control characters is refused', () => {
  assert.equal(HEADLINE_MAX, 220);
  assert.equal(headlineOk('a'.repeat(221)).ok, false);
  assert.equal(headlineOk('a'.repeat(220)).ok, true);
  for (const v of [123, {}, [], true, 'line one\nline two', 'bell\u0007', 'rtl‮trick']) assert.equal(headlineOk(v).ok, false, JSON.stringify(v));
});
test('LinkedIn sign-in: the photo link is kept only when it is a LinkedIn https photo', () => {
  assert.equal(readUserinfo({ sub: 'x', name: 'A', picture: 'https://media.licdn.com/dms/image/abc/profile.jpg' }).picture, 'https://media.licdn.com/dms/image/abc/profile.jpg');
  for (const p of ['http://media.licdn.com/a.jpg', 'https://evil.example/a.jpg', 'https://licdn.com.evil.example/a.jpg', 'javascript:alert(1)', 42, ''])
    assert.equal(readUserinfo({ sub: 'x', name: 'A', picture: p }).picture, undefined, String(p));
  assert.deepEqual(readUserinfo({ sub: 'x', name: 'A' }), { sub: 'x', name: 'A' }, 'no picture, no extra key');
});
