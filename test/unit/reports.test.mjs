// 1.9.25 Reports on the client door. Pure checks: PDF only (by its first bytes), clean titles, what the client sees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REPORT_MAX_BYTES, REPORT_MAX_PER_CLIENT, isPdf, cleanTitle, cleanPeriod, reportsForDoor, reportFileName, reportDisposition, readMeta } from '../../src/reports.js';

const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PDF = new Uint8Array(asc('%PDF-1.7\n%made up test file\n%%EOF\n'));

test('limits: 15 MB a report, 100 reports a client', () => {
  assert.equal(REPORT_MAX_BYTES, 15 * 1024 * 1024);
  assert.equal(REPORT_MAX_PER_CLIENT, 100);
});

test('isPdf: only files that start with %PDF- pass, whatever the name says', () => {
  assert.equal(isPdf(PDF), true);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  for (const b of [png, new Uint8Array(asc('<html><script>alert(1)</script>')), new Uint8Array(asc(' %PDF-1.7')), new Uint8Array(asc('%PDF')), new Uint8Array(asc('%pdf-1.7 lower')), new Uint8Array(0), null, 'PDF', asc('%PDF-1.7')]) {
    assert.equal(isPdf(b), false, String(b && b.length));
  }
});

test('cleanTitle: required, 1 to 120 characters, no control characters or line breaks', () => {
  assert.deepEqual(cleanTitle('  LinkedIn report  '), { v: 'LinkedIn report' });
  assert.deepEqual(cleanTitle('a\nb\tc\u0000d'), { v: 'a b c d' });
  assert.equal(cleanTitle('x'.repeat(500)).v.length, 120);
  for (const bad of ['', '   ', '\n\u0000', null, undefined, 5, ['a'], { a: 1 }]) assert.ok(cleanTitle(bad).err, JSON.stringify(bad));
  // HTML is kept as text: it is escaped where it is shown, never removed silently or run
  assert.deepEqual(cleanTitle('<img src=x onerror=alert(1)>'), { v: '<img src=x onerror=alert(1)>' });
});

test('cleanPeriod: optional, up to 60 characters', () => {
  assert.deepEqual(cleanPeriod('5 Sep to 3 Dec 2026'), { v: '5 Sep to 3 Dec 2026' });
  assert.deepEqual(cleanPeriod(''), { v: null });
  assert.deepEqual(cleanPeriod(null), { v: null });
  assert.deepEqual(cleanPeriod(undefined), { v: null });
  assert.equal(cleanPeriod('y'.repeat(200)).v.length, 60);
  assert.ok(cleanPeriod(12).err);
});

test('readMeta: title and period come URI encoded in headers; broken encoding is kept as sent', () => {
  const h = new Headers({ 'x-report-title': encodeURIComponent('Ł report <b>'), 'x-report-period': encodeURIComponent('5 Sep to 3 Dec 2026'), 'x-file-name': encodeURIComponent('C:\\x\\r.pdf'), 'x-report-new': '1' });
  assert.deepEqual(readMeta(h), { title: 'Ł report <b>', period: '5 Sep to 3 Dec 2026', name: 'C:\\x\\r.pdf', isNew: true });
  const h2 = new Headers({ 'x-report-title': '%E0%A4%A' });
  assert.deepEqual(readMeta(h2), { title: '%E0%A4%A', period: undefined, name: '', isNew: false });
});

test('reportsForDoor: only this client, newest first, only the fields the client may see', () => {
  const rows = [
    { id: 'rp_1', client_id: 'c_a', title: 'Old', period: 'Jun', name: 'old.pdf', size: 10, r2_key: 'reports/c_a/x', is_new: 0, file_at: '2026-06-01T10:00:00Z', created_by: 'Tabish', opened: 3 },
    { id: 'rp_2', client_id: 'c_a', title: 'New', period: null, name: 'new.pdf', size: 20, r2_key: 'reports/c_a/y', is_new: 1, file_at: '2026-12-04T10:00:00Z', created_by: 'Ali', opened: 0 },
    { id: 'rp_3', client_id: 'c_b', title: 'Other client', period: null, name: 'o.pdf', size: 5, r2_key: 'reports/c_b/z', is_new: 1, file_at: '2026-12-05T10:00:00Z' },
    null, 'junk'
  ];
  const out = reportsForDoor(rows, 'c_a');
  assert.deepEqual(out, [
    { id: 'rp_2', title: 'New', period: null, date: '2026-12-04T10:00:00Z', size: 20, is_new: true },
    { id: 'rp_1', title: 'Old', period: 'Jun', date: '2026-06-01T10:00:00Z', size: 10, is_new: false }
  ]);
  assert.ok(!JSON.stringify(out).includes('r2_key') && !JSON.stringify(out).includes('Tabish') && !JSON.stringify(out).includes('reports/'));
  assert.deepEqual(reportsForDoor(null, 'c_a'), []);
});

test('reportFileName: from the title, safe, always ends in .pdf', () => {
  assert.equal(reportFileName('LinkedIn report', '5 Sep to 3 Dec 2026'), 'LinkedIn report, 5 Sep to 3 Dec 2026.pdf');
  assert.equal(reportFileName('Report.pdf', null), 'Report.pdf');
  assert.equal(reportFileName('a/b\\c "d" <e>;', null), 'c d e.pdf');
  assert.equal(reportFileName('', null), 'report.pdf');
});

test('reportDisposition: always a download with an encoded name, so it can never break the header', () => {
  const d = reportDisposition('Bad "name"\r\nSet-Cookie: x=1', null);
  assert.ok(d.startsWith("attachment; filename*=UTF-8''"));
  assert.ok(!/[\r\n"]/.test(d));
});

test('the door page shows reports with textContent only (no innerHTML anywhere in door.js)', () => {
  const src = readFileSync(new URL('../../public/app/door.js', import.meta.url), 'utf8');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(src));
  assert.ok(/\/reports\//.test(src), 'door.js loads reports');
});
test('the founders Clients screen escapes report titles and periods', () => {
  const src = readFileSync(new URL('../../public/app/js/clients.js', import.meta.url), 'utf8');
  const card = src.slice(src.indexOf('function reportsCard'), src.indexOf('function reportsCard') + 4000);
  assert.ok(card.length > 100, 'reportsCard exists');
  assert.ok(!/\+ *r\.title|\+ *r\.period|\+ *r\.name/.test(card), 'titles go through esc()');
});
test('no visible text in the new code has an em dash', () => {
  for (const p of ['src/reports.js', 'public/app/door.js', 'public/app/js/clients.js']) assert.ok(!readFileSync(new URL('../../' + p, import.meta.url), 'utf8').includes('\u2014'), p);
});
