// 1.9.9.1: pasting a copied image (for example from LinkedIn) into a post. The helper picks the images and names them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = { window: {} };
runInNewContext(readFileSync(new URL('../../public/app/js/clip.js', import.meta.url), 'utf8'), ctx);
const C = ctx.window.UNSClip;
const f = (type, name, size = 100) => ({ type, name, size });

test('only images we accept are taken from what was pasted', () => {
  const got = C.images([f('image/png', 'image.png'), f('text/plain', 'x.txt'), f('image/webp', ''), f('image/svg+xml', 'a.svg'), f('image/gif', 'g.gif'), f('image/jpeg', 'p.jpg'), f('application/pdf', 'd.pdf')], 1700000000000);
  assert.equal(got.length, 4);
  assert.equal(JSON.stringify(got.map((x) => x.type)), JSON.stringify(['image/png', 'image/webp', 'image/gif', 'image/jpeg']));
});
test('pasted images get a clear name with the right ending', () => {
  const got = C.images([f('image/png', 'image.png'), f('image/webp', '')], 1700000000000);
  assert.match(got[0].name, /^pasted-\d{8}-\d{6}-1\.png$/);
  assert.match(got[1].name, /^pasted-\d{8}-\d{6}-2\.webp$/);
});
test('a pasted file bigger than 15 MB is left out, and nonsense gives nothing', () => {
  assert.equal(C.images([f('image/png', 'big.png', 16 * 1024 * 1024)], 0).length, 0);
  assert.equal(C.images(null, 0).length, 0);
  assert.equal(C.images([null, 5, 'x'], 0).length, 0);
});
test('the post editor takes a paste and has a Paste image button', () => {
  const d = readFileSync(new URL('../../public/app/js/delivery.js', import.meta.url), 'utf8');
  assert.ok(/addEventListener\('paste'/.test(d) && /clipboardData/.test(d), 'paste listener');
  assert.ok(/dvfpaste/.test(d) && /navigator\.clipboard/.test(d), 'Paste image button');
  const boot = readFileSync(new URL('../../public/app/js/boot.js', import.meta.url), 'utf8');
  assert.ok(boot.indexOf("'clip.js'") >= 0 && boot.indexOf("'clip.js'") < boot.indexOf("'delivery.js'"), 'clip.js loads before delivery.js');
});
