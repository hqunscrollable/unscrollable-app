// 1.9.20: Download the creative. The saved file name and the download header are built here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { downloadName, contentDisposition } from '../../src/files.js';

test('downloadName keeps a good name', () => {
  assert.equal(downloadName('cover.png', 'image/png'), 'cover.png');
  assert.equal(downloadName('Deck v2.pdf', 'application/pdf'), 'Deck v2.pdf');
});
test('downloadName adds the right ending when the name has none or a wrong one', () => {
  assert.equal(downloadName('pasted image', 'image/png'), 'pasted image.png');
  assert.equal(downloadName('photo', 'image/jpeg'), 'photo.jpg');
  assert.equal(downloadName('anim', 'image/gif'), 'anim.gif');
  assert.equal(downloadName('x', 'image/webp'), 'x.webp');
  assert.equal(downloadName('slides', 'application/pdf'), 'slides.pdf');
  assert.equal(downloadName('photo.exe', 'image/png'), 'photo.exe.png');
  assert.equal(downloadName('photo.jpeg', 'image/jpeg'), 'photo.jpeg');
  assert.equal(downloadName('PHOTO.JPG', 'image/jpeg'), 'PHOTO.JPG');
});
test('downloadName never lets a name escape a folder or hide control characters', () => {
  assert.equal(downloadName('../../evil.png', 'image/png'), 'evil.png');
  assert.equal(downloadName(['C:', 'Windows', 'x.png'].join(String.fromCharCode(92)), 'image/png'), 'x.png');
  assert.equal(downloadName('a\r\nSet-Cookie: x.png', 'image/png'), 'aSet-Cookie x.png');
  assert.equal(downloadName('<b>hi</b>.png', 'image/png'), 'b.png');
});
test('downloadName falls back to creative when nothing is left', () => {
  assert.equal(downloadName('', 'image/png'), 'creative.png');
  assert.equal(downloadName(null, 'application/pdf'), 'creative.pdf');
  assert.equal(downloadName('../', 'image/gif'), 'creative.gif');
});
test('downloadName keeps names short', () => {
  const n = downloadName('a'.repeat(500), 'image/png');
  assert.ok(n.length <= 124 && n.endsWith('.png'), n);
});
test('contentDisposition: images show in the page unless a download is asked for', () => {
  assert.equal(contentDisposition({ kind: 'image', mime: 'image/png', name: 'cover.png' }, false), "inline; filename*=UTF-8''cover.png");
  assert.equal(contentDisposition({ kind: 'image', mime: 'image/png', name: 'cover.png' }, true), "attachment; filename*=UTF-8''cover.png");
});
test('contentDisposition: a PDF always downloads', () => {
  assert.equal(contentDisposition({ kind: 'pdf', mime: 'application/pdf', name: 'deck.pdf' }, false), "attachment; filename*=UTF-8''deck.pdf");
});
test('contentDisposition: the name is encoded, so it cannot break the header', () => {
  const h = contentDisposition({ kind: 'image', mime: 'image/png', name: 'a"; b=c ü.png' }, true);
  assert.ok(!/[\r\n"]/.test(h.split("''")[1]), h);
  assert.ok(h.startsWith("attachment; filename*=UTF-8''"), h);
});
