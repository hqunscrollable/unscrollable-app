// 1.9.7: reading LinkedIn's single post analytics export (XLSX). The sample is a copy with made-up numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readXlsxRows, readLiExport, postIdsOf, sameLinkedInPost, zonedToUtc, parseLiFile, FILE_MAX } from '../../src/liexport.js';

const sample = new Uint8Array(readFileSync(new URL('../fixtures/li-export-sample.xlsx', import.meta.url)));

test('reads the rows of the sheet, shared text and all', async () => {
  const rows = await readXlsxRows(sample);
  assert.equal(rows[0][0], 'Post URL');
  assert.match(rows[0][1], /ugcPost-7400000000000000001/);
  assert.deepEqual(rows.find((r) => r[0] === 'Category'), ['Category', 'Value & more', '%']);
});

test('pulls out the post, its time and every number', async () => {
  const x = readLiExport(await readXlsxRows(sample));
  assert.equal(x.url, 'https://www.linkedin.com/posts/test-founder_sample-post-ugcPost-7400000000000000001-AbCd');
  assert.equal(x.date, '2026-11-20');
  assert.equal(x.time, '20:15');
  assert.deepEqual(x.numbers, { impressions: 1234, members_reached: 567, reactions: 45, comments: 12, reposts: 3, saves: 2, sends: 1,
    video_views: 89, watch_seconds: 3725, profile_views: 5, followers_gained: 1, link_clicks: 3 });
  assert.ok(x.viewers.length >= 10);
  assert.deepEqual(x.viewers[0], { cat: 'Location', value: 'Karachi', pct: 12 });
});

test('the whole file in one call, and it refuses what is not an export', async () => {
  const r = await parseLiFile(sample);
  assert.equal(r.err, undefined);
  assert.equal(r.v.numbers.impressions, 1234);
  assert.match((await parseLiFile(new Uint8Array([1, 2, 3]))).err, /LinkedIn/);
  assert.match((await parseLiFile(new Uint8Array(FILE_MAX + 1))).err, /too big/i);
  assert.match((await parseLiFile('not bytes')).err, /LinkedIn/);
});

test('a sheet without the post link or numbers is refused', () => {
  assert.match(readLiExport([['Hello', 'world']]).err, /LinkedIn/);
  assert.match(readLiExport([['Post URL', 'https://evil.example/x'], ['Impressions', '5']]).err, /link/i);
  assert.match(readLiExport([['Post URL', 'https://www.linkedin.com/posts/a-ugcPost-7400000000000000001-x']]).err, /numbers/i);
});

test('strange values are dropped, not trusted', () => {
  const x = readLiExport([['Post URL', 'https://www.linkedin.com/posts/a-ugcPost-7400000000000000001-x'], ['Impressions', '1,234'], ['Reactions', '<b>9</b>'], ['Comments', '-3'], ['Saves', '99999999999'],
    ['Category', 'Value', '%'], ['Location', 'x'.repeat(500), '12%'], ['Location', 'y', '400%']]);
  assert.equal(x.numbers.impressions, 1234);
  assert.equal(x.numbers.reactions, null);
  assert.equal(x.numbers.comments, null);
  assert.equal(x.numbers.saves, null);
  assert.equal(x.viewers[0].value.length, 80);
  assert.equal(x.viewers.length, 1);   // 400% is dropped
});

test('post ids from every LinkedIn link shape, and matching them', () => {
  assert.deepEqual(postIdsOf('https://www.linkedin.com/feed/update/urn:li:activity:7532099905964732418/'), ['7532099905964732418']);
  assert.deepEqual(postIdsOf('https://www.linkedin.com/posts/a_b-ugcPost-7532099869776175105-SJjy'), ['7532099869776175105']);
  assert.deepEqual(postIdsOf('urn:li:share:7400000000000000001'), ['7400000000000000001']);
  assert.equal(sameLinkedInPost(['https://www.linkedin.com/feed/update/urn:li:ugcPost:7532099869776175105/'], 'https://www.linkedin.com/posts/a_b-ugcPost-7532099869776175105-SJjy'), true);
  assert.equal(sameLinkedInPost(['https://www.linkedin.com/feed/update/urn:li:share:1111111111111111111/', null], 'https://www.linkedin.com/posts/a_b-ugcPost-7532099869776175105-SJjy'), false);
  assert.equal(sameLinkedInPost([null, undefined], 'https://www.linkedin.com/posts/a_b-ugcPost-7532099869776175105-SJjy'), false);
});

test('a local date and time in a zone becomes the right moment', () => {
  assert.equal(zonedToUtc('2026-11-27', '20:15', 'Asia/Karachi'), '2026-11-27T15:15:00.000Z');
  assert.equal(zonedToUtc('2026-07-01', '09:00', 'Europe/London'), '2026-07-01T08:00:00.000Z');
  assert.equal(zonedToUtc('2026-11-27', null, 'Asia/Karachi'), '2026-11-27T07:00:00.000Z');   // no time: noon there
  assert.equal(zonedToUtc('2026-02-30', '09:00', 'Asia/Karachi'), null);
  assert.equal(zonedToUtc('2026-11-27', '25:00', 'Asia/Karachi'), null);
});

// A tiny zip builder for attack files: stored or deflated parts, no checks of our own.
import { deflateRawSync } from 'node:zlib';
function zip(parts) {
  const enc = new TextEncoder(), locals = [], centrals = []; let off = 0;
  for (const [name, data, deflate, lie] of parts) {
    const raw = typeof data === 'string' ? enc.encode(data) : data, body = deflate ? deflateRawSync(raw) : raw, nm = enc.encode(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(deflate ? 8 : 0, 8); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(lie || raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(deflate ? 8 : 0, 10); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(lie || raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, body); centrals.push(ch, nm); off += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(parts.length, 8); end.writeUInt16LE(parts.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}
const sheet = (rows) => '<worksheet><sheetData>' + rows.map((r, i) => '<row r="' + (i + 1) + '">' + r.map((v, j) => '<c r="' + 'ABC'[j] + (i + 1) + '" t="inlineStr"><is><t>' + v + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>';

test('a zip bomb is refused, not unpacked', async () => {
  const big = new Uint8Array(5000000);   // 5 MB of zeros packs into a few KB
  const r = await parseLiFile(zip([['xl/worksheets/sheet1.xml', big, true]]));
  assert.match(r.err, /too big/i);
  const liar = await parseLiFile(zip([['xl/worksheets/sheet1.xml', big, true, 100]]));   // says 100 bytes, unpacks to 5 MB
  assert.match(liar.err, /too big/i);
});
test('a home-made file with inline text works, and entities are only decoded, never followed', async () => {
  const r = await parseLiFile(zip([['xl/worksheets/sheet1.xml', sheet([['Post URL', 'https://www.linkedin.com/posts/a-activity-7400000000000000009-x'], ['Impressions', '1&amp;2'], ['Reactions', '7'], ['Category', 'Value', '%'], ['Company', '&lt;script&gt;x&lt;/script&gt;', '5%']]), true]]));
  assert.equal(r.v.numbers.impressions, null);
  assert.equal(r.v.numbers.reactions, 7);
  assert.equal(r.v.viewers[0].value, '<script>x</script>');   // kept as text; the screen escapes it
});
test('broken zips are refused without crashing', async () => {
  const good = zip([['xl/worksheets/sheet1.xml', sheet([['Post URL', 'x']]), false]]);
  for (const cut of [10, 40, good.length - 5]) assert.ok((await parseLiFile(good.slice(0, cut))).err);
  const bad = good.slice(); bad[bad.length - 6] = 0xff; bad[bad.length - 5] = 0xff;   // central directory points past the end
  assert.ok((await parseLiFile(bad)).err);
  assert.ok((await parseLiFile(zip([['xl/other.xml', 'x', false]]))).err);
});
