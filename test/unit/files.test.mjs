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

// 1.9.1.1: the real width and height are read from the file itself, so a portrait GIF never shows as a wide box
import { imageSize } from '../../src/files.js';
const be16 = (n) => [(n >> 8) & 255, n & 255], le16 = (n) => [n & 255, (n >> 8) & 255], be32 = (n) => [0, 0, ...be16(n)];
test('imageSize reads GIF, PNG, JPG and WebP sizes from the bytes', () => {
  assert.deepEqual(imageSize(bytes(str('GIF89a'), le16(1080), le16(1440), [0xf7, 0, 0])), { w: 1080, h: 1440 });
  assert.deepEqual(imageSize(bytes(str('GIF87a'), le16(320), le16(200), [0, 0, 0])), { w: 320, h: 200 });
  assert.deepEqual(imageSize(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0, 0, 0, 13], str('IHDR'), be32(1080), be32(1350), [8, 6, 0, 0, 0])), { w: 1080, h: 1350 });
  // JPG: an APP0 block first, then the frame header (SOF0) with height before width
  const app0 = [0xff, 0xe0, 0, 16, ...str('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  assert.deepEqual(imageSize(bytes([0xff, 0xd8], app0, [0xff, 0xc0, 0, 17, 8], be16(1440), be16(1080), [3, 1, 0x22, 0])), { w: 1080, h: 1440 });
  assert.deepEqual(imageSize(bytes([0xff, 0xd8], [0xff, 0xc2, 0, 17, 8], be16(600), be16(800), [3])), { w: 800, h: 600 }, 'progressive JPG');
  assert.deepEqual(imageSize(bytes(str('RIFF'), [0, 0, 0, 0], str('WEBPVP8X'), [10, 0, 0, 0, 0, 0, 0, 0], [0x37, 0x04, 0], [0x9f, 0x05, 0])), { w: 1080, h: 1440 }, 'WebP VP8X');
  assert.deepEqual(imageSize(bytes(str('RIFF'), [0, 0, 0, 0], str('WEBPVP8 '), [0, 0, 0, 0], [0, 0, 0], [0x9d, 0x01, 0x2a], le16(640), le16(480))), { w: 640, h: 480 }, 'WebP VP8');
  // VP8L: 14 bits width-1, 14 bits height-1, little endian after the 0x2f signature
  const wl = 1080 - 1, hl = 1440 - 1, bits = wl | (hl << 14);
  assert.deepEqual(imageSize(bytes(str('RIFF'), [0, 0, 0, 0], str('WEBPVP8L'), [0, 0, 0, 0], [0x2f], [bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >>> 24) & 255])), { w: 1080, h: 1440 }, 'WebP VP8L');
});
test('imageSize gives null for anything it cannot read, never throws', () => {
  for (const b of [bytes([]), GIF, PNG, JPG, WEBP, PDF, bytes(str('GIF89a'), [0, 0, 0, 0]), bytes([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff]), bytes([0xff, 0xd8], [0xff, 0xc0, 0, 2]),
    bytes(str('GIF89a'), le16(30000), le16(10)), null, undefined, 'GIF89a', {}])
    assert.equal(imageSize(b), null, String(b && b.length));
});
test('imageSize is quick and safe on hostile JPGs (security pass, 1.9.1.1)', () => {
  const fill = new Uint8Array(2 + 5_000_000).fill(0xff); fill[1] = 0xd8;   // millions of fill bytes
  const tiny = new Uint8Array(2 + 4 * 200_000); tiny[0] = 0xff; tiny[1] = 0xd8;
  for (let i = 2; i < tiny.length; i += 4) { tiny[i] = 0xff; tiny[i + 1] = 0xe1; tiny[i + 2] = 0; tiny[i + 3] = 2; }   // 200 000 empty blocks
  const past = bytes([0xff, 0xd8], [0xff, 0xe0, 0xff, 0xff], [0, 0]);   // a block length that points past the end
  const zero = bytes([0xff, 0xd8], [0xff, 0xe0, 0, 0], [0, 0, 0, 0]);   // a block length of 0 would loop forever
  const t = Date.now();
  for (const b of [fill, tiny, past, zero]) assert.equal(imageSize(b), null);
  assert.ok(Date.now() - t < 200, 'reads only the start of the file');
});
