// 1.9.36 The invoice as a UNS PDF. Every name here is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildInvoicePdf, COMPANY } from '../../src/invoicepdf.js';

const latin = (b) => { let o = ''; for (let i = 0; i < b.length; i += 8192) o += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return o; };
function checkPdf(bytes) {
  const s = latin(bytes);
  assert.ok(s.startsWith('%PDF-1.'), 'header');
  assert.ok(s.trimEnd().endsWith('%%EOF'), 'end');
  const sx = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(s); assert.ok(sx, 'startxref');
  const at = +sx[1]; assert.ok(s.slice(at).startsWith('xref'), 'xref where startxref says');
  const m = /xref\s+0 (\d+)\s([\s\S]*?)trailer/.exec(s.slice(at)); assert.ok(m, 'xref table');
  const n = +m[1], rows = m[2].trim().split(/\r?\n/);
  assert.equal(rows.length, n, 'one row per object');
  for (let i = 1; i < n; i++) { const off = +rows[i].slice(0, 10); assert.ok(new RegExp('^' + i + ' 0 obj').test(s.slice(off, off + 20)), 'object ' + i + ' is where the table says'); }
  return s;
}
const inv = (o = {}) => ({
  number: 'UNS-0007', status: 'sent', issued: '2026-12-01', due: '2026-12-15', currency: 'USD', total_cents: 165050, paid_cents: 0,
  note: 'Thank you for your business.', client: { name: 'Sam <b>Example</b>', company: 'Example & Sons (Pty)' },
  items: [{ desc: 'LinkedIn management, December', qty: 1, unit_cents: 150000 }, { desc: 'Extra banner', qty: 2, unit_cents: 7525 }], payments: [], ...o
});

test('the invoice is a valid PDF with the number, the client, the lines and the total as plain text', () => {
  const s = checkPdf(buildInvoicePdf(inv(), {}));
  for (const bit of ['UNS-0007', 'Sam <b>Example</b>', 'LinkedIn management, December', 'Extra banner', 'USD 1,500.00', 'USD 150.50', 'USD 1,650.50', '2026-12-15', 'Thank you for your business.', 'Unscrollable LLC']) assert.ok(s.includes(bit), bit);
  assert.ok(s.includes('/DCTDecode'), 'the logo is in');
  assert.ok(/\/Count 1\b/.test(s), 'one page');
  assert.ok(s.includes('Example & Sons'), 'the ampersand is kept as text');
});

test('the company details are on it, and the EIN only when one is given', () => {
  assert.ok(COMPANY.name === 'Unscrollable LLC' && /Sheridan/.test(COMPANY.address));
  let s = latin(buildInvoicePdf(inv(), {})); assert.ok(!/EIN/.test(s), 'no EIN until there is one');
  s = latin(buildInvoicePdf(inv(), { ein: '12-3456789' })); assert.ok(s.includes('EIN 12-3456789'));
  s = latin(buildInvoicePdf(inv(), { ein: '<script>' })); assert.ok(!/EIN/.test(s), 'a value that is not an EIN is not printed');
});

test('what was paid and what is left show, and a paid invoice says PAID', () => {
  let s = checkPdf(buildInvoicePdf(inv({ status: 'part', paid_cents: 100000, payments: [{ date: '2026-12-10', amount_cents: 100000, method: 'wise' }] }), {}));
  assert.ok(s.includes('USD 1,000.00') && s.includes('USD 650.50') && s.includes('2026-12-10') && s.includes('wise'));
  s = latin(buildInvoicePdf(inv({ status: 'paid', paid_cents: 165050, payments: [{ date: '2026-12-10', amount_cents: 165050, method: 'bank' }] }), {}));
  assert.ok(/PAID/.test(s) && s.includes('USD 0.00'));
  s = latin(buildInvoicePdf(inv({ status: 'void' }), {})); assert.ok(/VOID/.test(s));
  s = latin(buildInvoicePdf(inv({ status: 'overdue' }), {})); assert.ok(/OVERDUE/.test(s));
  s = latin(buildInvoicePdf(inv({ status: 'draft' }), {})); assert.ok(/DRAFT/.test(s));
});

test('a long invoice runs onto more pages and stays valid, with page numbers', () => {
  const items = Array.from({ length: 20 }, (_, i) => ({ desc: 'Line ' + (i + 1) + ' ' + 'long text '.repeat(25), qty: 1, unit_cents: 1000 }));
  const s = checkPdf(buildInvoicePdf(inv({ items, total_cents: 20000, note: 'x '.repeat(400) }), {}));
  const n = +/\/Count (\d+)/.exec(s)[1]; assert.ok(n >= 2, 'more than one page: ' + n);
  assert.ok(s.includes('Page 1 of ' + n) && s.includes('Page ' + n + ' of ' + n));
});

test('brackets, backslashes and non-Latin text cannot break the file', () => {
  const s = checkPdf(buildInvoicePdf(inv({ client: { name: 'A) (B \\ C', company: '' }, items: [{ desc: 'Emoji \u{1F600} and 中文 and (parens) \\', qty: 1, unit_cents: 100 }], total_cents: 100 }), {}));
  assert.ok(/\/Count 1\b/.test(s));
  const bad = checkPdf(buildInvoicePdf(inv({ client: { name: '\u0000‮\n\n', company: null }, note: '' }), {}));
  assert.ok(bad.length > 500);
});

test('no link or token is printed in the PDF', () => {
  const s = latin(buildInvoicePdf(inv(), {}));
  assert.ok(!/iv_[0-9a-f]{8}/.test(s) && !/\/URI/.test(s));
});
