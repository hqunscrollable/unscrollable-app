import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FILE_BYTES, MAX_IMAGES, sniffType, cleanFileName, dimHint, canAdd } from '../../src/files.js';

const bytes = (...a) => new Uint8Array(a.flat());
const str = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0, 0, 0, 13]);
const JPG = bytes([0xff, 0xd8, 0xff, 0xe0], [0, 16]);
const GIF = bytes(str('GIF89a'), [1, 0]);
const WEBP = bytes(str('RIFF'), [0, 0, 0, 0], str('WEBPVP8 '));
const PDF = bytes(str('%PDF-1.7\n'));

test('limits: 15 MB a file, 20 images a post', () => { assert.equal(MAX_FILE_BYTES, 15 * 1024 * 1024); assert.equal(MAX_IMAGES, 20); });
test('sniffType reads the real type from the first bytes', () => {
  assert.equal(sniffType(PNG), 'image/png');
  assert.equal(sniffType(JPG), 'image/jpeg');
  assert.equal(sniffType(GIF), 'image/gif');
  assert.equal(sniffType(bytes(str('GIF87a'), [0])), 'image/gif');
  assert.equal(sniffType(WEBP), 'image/webp');
  assert.equal(sniffType(PDF), 'application/pdf');
});
test('sniffType refuses everything else, whatever the file is called', () => {
  for (const b of [bytes(str('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), bytes(str('<!doctype html><script>')), bytes(str('MZ\x90\x00')), bytes(str('PK\x03\x04')), bytes(str('RIFF\x00\x00\x00\x00AVI ')), bytes([0x89, 0x50, 0x4e]), bytes([]), bytes(str(' %PDF-1.4'))])
    assert.equal(sniffType(b), null, String.fromCharCode(...b.slice(0, 12)));
  for (const v of [null, undefined, 'abc', 5, {}]) assert.equal(sniffType(v), null);
});
test('cleanFileName keeps a safe display name', () => {
  assert.equal(cleanFileName('Playbook final.pdf'), 'Playbook final.pdf');
  assert.equal(cleanFileName('../../etc/passwd'), 'passwd');
  assert.equal(cleanFileName('C:\\Users\\x\\photo.png'), 'photo.png');
  assert.equal(cleanFileName('a\r\nSet-Cookie: x=1.png'), 'aSet-Cookie x=1.png');
  assert.equal(cleanFileName('"quoted";name.png'), 'quotedname.png');
  assert.equal(cleanFileName('x'.repeat(300) + '.png').length, 120);
  assert.equal(cleanFileName('Résumé ünicode.pdf'), 'Résumé ünicode.pdf');
  for (const v of ['', '   ', '...', null, undefined, 5, ['a']]) assert.equal(cleanFileName(v), 'file', String(v));
});
test('dimHint accepts whole numbers 1 to 20000 only', () => {
  assert.equal(dimHint('1080'), 1080); assert.equal(dimHint(1350), 1350);
  for (const v of ['0', '-5', '20001', '1.5', 'abc', '', null, undefined, '1080px', '1e3']) assert.equal(dimHint(v), null, String(v));
});
test('canAdd: images up to 20, one PDF alone, never mixed', () => {
  assert.equal(canAdd([], 'image'), null);
  assert.equal(canAdd([], 'pdf'), null);
  assert.equal(canAdd(Array(19).fill('image'), 'image'), null);
  assert.match(canAdd(Array(20).fill('image'), 'image'), /20/);
  assert.match(canAdd(['pdf'], 'pdf'), /one PDF/);
  assert.match(canAdd(['pdf'], 'image'), /PDF/);
  assert.match(canAdd(['image'], 'pdf'), /images/);
  assert.match(canAdd([], 'exe'), /type/);
});
