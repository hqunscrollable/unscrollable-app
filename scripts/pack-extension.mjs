// Packs the Save to UNS Chrome button (extension/) into public/app/save-to-uns.zip, so founders can download it from My account.
// Run after any change to extension/: node scripts/pack-extension.mjs  (a unit test fails until the zip matches the files).
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['manifest.json', 'page.js', 'extract.js', 'content.js', 'content.css', 'background.js', 'options.html', 'options.js', 'icons/icon-16.png', 'icons/icon-32.png', 'icons/icon-48.png', 'icons/icon-128.png'];
const locals = [], centrals = []; let off = 0;
// a fixed date (1 Jan 2026) so the zip only changes when a file changes
const DOS_TIME = 0, DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
for (const f of FILES) {
  const body = f.endsWith('.png') ? readFileSync(join(root, 'extension', f)) : Buffer.from(readFileSync(join(root, 'extension', f), 'utf8').replace(/\r\n/g, '\n')), name = Buffer.from('save-to-uns/' + f), crc = crc32(body);   // line endings fixed, so Git settings never change the zip
  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(10, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(0, 8); lh.writeUInt16LE(DOS_TIME, 10); lh.writeUInt16LE(DOS_DATE, 12);
  lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(body.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(10, 6); ch.writeUInt16LE(0, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(DOS_TIME, 12); ch.writeUInt16LE(DOS_DATE, 14);
  ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(body.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
  locals.push(lh, name, body); centrals.push(ch, name); off += 30 + name.length + body.length;
}
const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(FILES.length, 8); end.writeUInt16LE(FILES.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
writeFileSync(join(root, 'public', 'app', 'save-to-uns.zip'), Buffer.concat([...locals, cd, end]));
console.log('public/app/save-to-uns.zip written, ' + FILES.length + ' files');
