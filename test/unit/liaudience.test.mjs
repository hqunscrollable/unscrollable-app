// 1.9.47 Audience: reading LinkedIn's big analytics export (the Export button on the Content analytics page).
// Its audience lists are for the whole account over the period, not per post. Home-made files with made-up numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { readAudienceFile, AUDIENCE_FILE_MAX, AUDIENCE_CATS } from '../../src/liaudience.js';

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
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sheetXml = (rows) => '<worksheet><sheetData>' + rows.map((r, i) => '<row r="' + (i + 1) + '">' + r.map((v, j) => '<c r="' + 'ABC'[j] + (i + 1) + '" t="inlineStr"><is><t>' + esc(v) + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>';
/** A workbook with the named sheets: [[name, rows], ...]. */
function book(sheets, opt = {}) {
  const wb = '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map(([n], i) => '<sheet name="' + esc(n) + '" r:id="rId' + (i + 3) + '" sheetId="' + (i + 1) + '"/>').join('') + '</sheets></workbook>';
  const rels = '<Relationships>' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 3) + '" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>';
  return zip([['xl/workbook.xml', wb, !!opt.deflate], ['xl/_rels/workbook.xml.rels', rels, !!opt.deflate], ...sheets.map(([, rows], i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(rows), !!opt.deflate])]);
}
const D = (rows) => [['Top Demographics', 'Value', 'Percentage'], ...rows];
const good = (extra = {}) => book([
  ['DISCOVERY', [['Overall Performance', extra.period ?? '7/1/2026 - 12/18/2026'], ['Impressions', '1000']]],
  ['ENGAGEMENT', [['Date', 'Impressions', 'Engagements'], ['7/1/2026', '0', '0']]],
  ['AUDIENCE DEMOGRAPHICS', extra.followers || D([['Location', 'Copenhagen Metropolitan Area', '10%'], ['Industry', 'IT Services and IT Consulting', '15%'], ['Seniority', 'Senior', '35%']])],
  ['CONTENT DEMOGRAPHICS', extra.viewers || D([['Location', 'Copenhagen Metropolitan Area', '8%'], ['Location', 'Amsterdam Area', '< 1%'], ['Company size', '10,001+ employees', '22%'], ['Job title', 'Software Engineer', '3%'], ['Company', 'Deloitte', '< 1%']])]
]);
const J = (x) => JSON.parse(JSON.stringify(x));

test('reads the period, the people who saw the content and the followers', async () => {
  const r = await readAudienceFile(good());
  assert.ok(r.v, JSON.stringify(r));
  assert.equal(r.v.from, '2026-07-01'); assert.equal(r.v.to, '2026-12-18');
  assert.deepEqual(J(r.v.viewers[0]), { cat: 'location', value: 'Copenhagen Metropolitan Area', pct: 8, small: false });
  assert.equal(r.v.viewers.length, 5);
  assert.deepEqual(J(r.v.followers.map((x) => x.cat)), ['location', 'industry', 'seniority']);
});

test('"< 1%" is kept as a small share, not as zero and not as a number we invented', async () => {
  const r = await readAudienceFile(good());
  const amsterdam = r.v.viewers.find((x) => x.value === 'Amsterdam Area');
  assert.equal(amsterdam.small, true); assert.equal(amsterdam.pct, 0.5);
});

test('works when the parts are packed (a real file is)', async () => {
  const r = await readAudienceFile(book([['DISCOVERY', [['Overall Performance', '7/1/2026 - 12/18/2026']]], ['CONTENT DEMOGRAPHICS', D([['Location', 'Lahore', '2%']])]], { deflate: true }));
  assert.equal(r.v.viewers[0].value, 'Lahore'); assert.equal(r.v.followers.length, 0);
});

test('only the audience categories we show are kept, the rest is dropped', async () => {
  const r = await readAudienceFile(good({ viewers: D([['Gender', 'Female', '50%'], ['Location', 'Lahore', '2%'], ['Email', 'a@b.c', '9%'], ['Seniority', 'Senior', '30%']]) }));
  assert.deepEqual(J(r.v.viewers.map((x) => x.cat)), ['location', 'seniority']);
  assert.ok(AUDIENCE_CATS.includes('industry'));
});

test('bad shares are skipped: letters, over 100, negative, empty', async () => {
  const r = await readAudienceFile(good({ viewers: D([['Location', 'A', 'abc'], ['Location', 'B', '150%'], ['Location', 'C', '-3%'], ['Location', 'D', ''], ['Location', 'E', '12.5%'], ['Location', 'F', '7%']]) }));
  assert.deepEqual(J(r.v.viewers.map((x) => x.value)), ['E', 'F']);
  assert.equal(r.v.viewers[0].pct, 12.5);
});

test('text is cut short, HTML is kept as plain text, and each category and each list has a limit', async () => {
  const many = []; for (let i = 0; i < 40; i++) many.push(['Location', 'Place ' + i, '1%']);
  for (let i = 0; i < 40; i++) many.push(['Industry', 'Ind ' + i, '1%']);
  many.push(['Job title', '<img src=x onerror=alert(1)>' + 'x'.repeat(500), '2%']);
  const r = await readAudienceFile(good({ viewers: D(many) }));
  assert.equal(r.v.viewers.filter((x) => x.cat === 'location').length, 12);
  assert.equal(r.v.viewers.filter((x) => x.cat === 'industry').length, 12);
  const t = r.v.viewers.find((x) => x.cat === 'job title');
  assert.ok(t.value.startsWith('<img src=x') && t.value.length <= 80);
});

test('a missing or wrong period gives no dates, not a made-up date', async () => {
  for (const p of ['', 'soon', '13/45/2026 - 2/30/2026', '12/18/2026 - 7/1/2026']) {
    const r = await readAudienceFile(good({ period: p }));
    assert.ok(r.v, p); assert.equal(r.v.from, null, p); assert.equal(r.v.to, null, p);
  }
});

test('sheet names are matched without caring about case or spaces', async () => {
  const r = await readAudienceFile(book([[' content demographics ', D([['Location', 'Lahore', '2%']])]]));
  assert.equal(r.v.viewers.length, 1);
});

test('a file with no audience sheet, or with empty lists, is refused with a plain message', async () => {
  const none = await readAudienceFile(book([['DISCOVERY', [['Overall Performance', '7/1/2026 - 12/18/2026']]]]));
  assert.match(none.err, /Export/i);
  const empty = await readAudienceFile(book([['CONTENT DEMOGRAPHICS', D([['Gender', 'Female', '50%']])], ['AUDIENCE DEMOGRAPHICS', D([])]]));
  assert.ok(empty.err);
});

test('the single post export is not this file and says so', async () => {
  const single = new Uint8Array(readFileSync(new URL('../fixtures/li-export-sample.xlsx', import.meta.url)));
  const r = await readAudienceFile(single);
  assert.match(r.err, /whole account|Content analytics|big/i);
});

test('attack files are refused, never crash: not a zip, broken zip, zip bomb, too big, wrong type', async () => {
  const ok = good();
  for (const bad of [null, undefined, 'x', new Uint8Array(0), new Uint8Array(100), ok.slice(0, 30), ok.slice(0, ok.length - 5), new Uint8Array(AUDIENCE_FILE_MAX + 1)]) {
    const r = await readAudienceFile(bad);
    assert.ok(r && r.err && !r.v, String(bad && bad.length));
  }
  const bomb = await readAudienceFile(zip([['xl/workbook.xml', new Uint8Array(5000000), true], ['xl/worksheets/sheet1.xml', 'x', false]]));
  assert.match(bomb.err, /too big|Export/i);
  const liar = await readAudienceFile(zip([['xl/workbook.xml', new Uint8Array(5000000), true, 100]]));
  assert.ok(liar.err);
});

test('a sheet that says it is a different one, or points outside the file, is ignored', async () => {
  const wb = '<workbook xmlns:r="x"><sheets><sheet name="CONTENT DEMOGRAPHICS" r:id="rId9"/></sheets></workbook>';
  const rels = '<Relationships><Relationship Id="rId9" Target="../../etc/passwd"/></Relationships>';
  const r = await readAudienceFile(zip([['xl/workbook.xml', wb, false], ['xl/_rels/workbook.xml.rels', rels, false]]));
  assert.ok(r.err);
});

test('the same file gives the same answer', async () => {
  const f = good();
  assert.deepEqual(J(await readAudienceFile(f)), J(await readAudienceFile(f)));
});

test('sheets we do not use are never unpacked: a huge junk sheet does not stop a good file, and 30 sheets are no cost', async () => {
  const junk = new Uint8Array(5000000);
  const sheets = [['DISCOVERY', [['Overall Performance', '7/1/2026 - 12/18/2026']]], ['CONTENT DEMOGRAPHICS', D([['Location', 'Lahore', '2%']])]];
  const wbParts = sheets.map(([n], i) => ['sheet' + i, n]);
  const base = good();
  assert.ok((await readAudienceFile(base)).v);
  const many = []; for (let i = 0; i < 30; i++) many.push(['JUNK ' + i, [['a', 'b']]]);
  const r = await readAudienceFile(book([...sheets, ...many]));
  assert.equal(r.v.viewers.length, 1);
  // a junk sheet that would be a zip bomb if it were read
  const wb = '<workbook xmlns:r="x"><sheets><sheet name="JUNK" r:id="rId3"/><sheet name="CONTENT DEMOGRAPHICS" r:id="rId4"/></sheets></workbook>';
  const rels = '<Relationships><Relationship Id="rId3" Target="worksheets/sheet1.xml"/><Relationship Id="rId4" Target="worksheets/sheet2.xml"/></Relationships>';
  const z = zip([['xl/workbook.xml', wb, false], ['xl/_rels/workbook.xml.rels', rels, false], ['xl/worksheets/sheet1.xml', junk, true], ['xl/worksheets/sheet2.xml', sheetXml(D([['Location', 'Lahore', '2%']])), true]]);
  const r2 = await readAudienceFile(z);
  assert.ok(r2.v, JSON.stringify(r2)); assert.equal(r2.v.viewers[0].value, 'Lahore');
  void wbParts;
});

test('the same sheet name listed again and again is read once (the first one counts)', async () => {
  const sheetN = 40, wb = '<workbook xmlns:r="x"><sheets>' + Array.from({ length: sheetN }, (_, i) => '<sheet name="CONTENT DEMOGRAPHICS" r:id="rId' + (i + 3) + '"/>').join('') + '</sheets></workbook>';
  const rels = '<Relationships>' + Array.from({ length: sheetN }, (_, i) => '<Relationship Id="rId' + (i + 3) + '" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>';
  const parts = [['xl/workbook.xml', wb, false], ['xl/_rels/workbook.xml.rels', rels, false]];
  for (let i = 0; i < sheetN; i++) parts.push(['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(D([['Location', i === 0 ? 'First' : 'Later' + i, '2%']])), true]);
  const r = await readAudienceFile(zip(parts));
  assert.equal(r.v.viewers.length, 1); assert.equal(r.v.viewers[0].value, 'First');
});
