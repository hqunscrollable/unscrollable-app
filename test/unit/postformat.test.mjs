// 1.9.37: the app works out a post's format (text, picture, GIF, carousel, video, link) from its files and from what the button saw on the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFromFiles, formatFromHint, upgradeType } from '../../src/postformat.js';

const img = (mime = 'image/png') => ({ kind: 'image', mime });
test('no files is a text post', () => { assert.equal(formatFromFiles([]), 'text'); assert.equal(formatFromFiles(null), 'text'); });
test('one picture is a static post', () => assert.equal(formatFromFiles([img(), ]), 'static'));
// a GIF file can be a Motion infographic or a plain GIF: the files cannot tell, so the app does not guess (Tabish, 15 Dec)
test('one GIF is left alone, a person chooses Motion or GIF', () => assert.equal(formatFromFiles([img('image/gif')]), 'text'));
test('two or more pictures, or a PDF, is a carousel', () => {
  assert.equal(formatFromFiles([img(), img('image/jpeg')]), 'carousel');
  assert.equal(formatFromFiles([img('image/gif'), img()]), 'carousel');
  assert.equal(formatFromFiles([{ kind: 'pdf', mime: 'application/pdf' }]), 'carousel');
});
test('odd rows never crash it', () => assert.equal(formatFromFiles([null, {}, 7, { kind: 'image' }]), 'static'));

test('the button\'s hint counts only for video, carousel and link', () => {
  for (const h of ['video', 'carousel', 'link']) assert.equal(formatFromHint(h), h);
  for (const h of ['text', 'gif', 'static', 'motion', 'bogus', '', null, undefined, 5, {}, '__proto__']) assert.equal(formatFromHint(h), null);
});

test('only a text or single-picture post is ever changed by itself, and only upwards', () => {
  assert.equal(upgradeType('text', 'static'), 'static');
  assert.equal(upgradeType('text', 'text'), 'text');
  assert.equal(upgradeType('static', 'carousel'), 'carousel');
  assert.equal(upgradeType(null, 'static'), 'static');
  assert.equal(upgradeType('static', 'text'), 'static');          // never down
  assert.equal(upgradeType('gif', 'carousel'), 'gif');            // chosen or detected, it stays
  for (const t of ['motion', 'video', 'link', 'carousel', 'gif']) assert.equal(upgradeType(t, 'static'), t);   // a type someone chose is never overwritten
  assert.equal(upgradeType('text', 'video'), 'video');
  assert.equal(upgradeType('text', null), 'text');
});
