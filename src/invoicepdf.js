// 1.9.36 The invoice as a UNS PDF (A4, built-in Helvetica, Latin-1 text). Drawn with the same kit as the audit PDF.
// Nothing here touches the database or the network. The text is plain: nothing in a name or a line can run or link anywhere.
import { assemblePdf, PDFKIT } from './auditdoc.js';
import { fmtMoney } from './billing.js';
import { pdfText } from './pdfsign.js';

export const COMPANY = { name: 'Unscrollable LLC', note: 'Wyoming limited liability company', address: '1309 Coffeen Avenue STE 1200, Sheridan, WY 82801, USA' };
const { PW, PH, M, HEAD, FOOT, BRAND, TINT, INK, MUTED, LINE, f2, esc, rgb, tw, wrapText } = PDFKIT;
const W = PW - 2 * M;
const CLEAN = new RegExp('[\\u0000-\\u001f\\u007f\\u0085\\u2028\\u2029\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff]', 'g');
const one = (v) => String(v == null ? '' : v).replace(CLEAN, ' ').replace(/\s+/g, ' ').trim();
const LABEL = { draft: 'DRAFT', sent: 'DUE', part: 'PART PAID', paid: 'PAID', overdue: 'OVERDUE', void: 'VOID' };
const COLOR = { draft: MUTED, sent: BRAND, part: BRAND, paid: [0.13, 0.55, 0.30], overdue: [0.80, 0.20, 0.20], void: MUTED };

/**
 * inv: { number, status (draft, sent, part, paid, overdue, void), issued, due, currency, items: [{desc, qty, unit_cents}], total_cents, paid_cents, note,
 *        client: { name, company }, payments: [{ date, amount_cents, method }] }.
 * opts: { ein } printed only when it looks like a real EIN (12-3456789).
 */
export function buildInvoicePdf(inv, opts = {}) {
  const cur = inv.currency, pages = []; let ops = [], y = 0;
  const newPage = (first) => { ops = []; pages.push({ ops, links: [] }); y = PH - (first ? HEAD + 22 : M); };
  const ensure = (h) => { if (y - h < FOOT + 16) newPage(false); };
  const text = (x, yy, s, size, bold, color = INK) => ops.push(rgb(color, 'rg') + ' BT /' + (bold ? 'F2' : 'F1') + ' ' + f2(size) + ' Tf ' + f2(x) + ' ' + f2(yy) + ' Td (' + esc(s) + ') Tj ET');
  const right = (xr, yy, s, size, bold, color = INK) => text(xr - tw(pdfText(s), size, bold), yy, s, size, bold, color);
  const rect = (x, yy, w, h, color) => ops.push(rgb(color, 'rg') + ' ' + f2(x) + ' ' + f2(yy) + ' ' + f2(w) + ' ' + f2(h) + ' re f');
  const hline = (yy, color = LINE, w = 0.6) => ops.push(rgb(color, 'RG') + ' ' + w + ' w ' + f2(M) + ' ' + f2(yy) + ' m ' + f2(M + W) + ' ' + f2(yy) + ' l S');
  const para = (s, size, bold, color, x, width) => { const lh = size * 1.32; for (const l of wrapText(s, size, bold, width)) { ensure(lh); y -= lh; if (l) text(x, y, l, size, bold, color); } };

  newPage(true);
  rect(0, PH - HEAD, PW, HEAD, BRAND);
  ops.push('q 38 0 0 38 ' + f2(M) + ' ' + f2(PH - HEAD + 16) + ' cm /Im1 Do Q');
  text(M + 50, PH - HEAD + 41, 'Unscrollable', 15, true, [1, 1, 1]);
  text(M + 50, PH - HEAD + 24, 'Invoice', 9.5, false, [0.86, 0.88, 1]);

  // title and status
  const status = LABEL[inv.status] ? inv.status : 'sent';
  y -= 4; y -= 21 * 1.2; text(M, y, 'Invoice ' + one(inv.number), 21, true, INK);
  right(M + W, y + 1, LABEL[status], 11, true, COLOR[status]);
  y -= 16;

  // from and bill to, side by side
  const colB = M + 270, top = y;
  text(M, y, 'FROM', 7.5, true, MUTED); text(colB, y, 'BILL TO', 7.5, true, MUTED);
  let yl = y - 4, yr = y - 4;
  for (const [s, b] of [[COMPANY.name, true], [COMPANY.note, false], [COMPANY.address, false], [/^\d{2}-\d{7}$/.test(String(opts.ein || '')) ? 'EIN ' + opts.ein : '', false]]) {
    if (!s) continue; for (const l of wrapText(s, 9.5, b, 240)) { yl -= 12.5; text(M, yl, l, 9.5, b, b ? INK : MUTED); }
  }
  const cname = one(inv.client && inv.client.name) || 'Client', ccomp = one(inv.client && inv.client.company);
  for (const [s, b] of [[cname, true], [ccomp, false]]) {
    if (!s) continue; for (const l of wrapText(s, 9.5, b, W - 270)) { yr -= 12.5; text(colB, yr, l, 9.5, b, b ? INK : MUTED); }
  }
  y = Math.min(yl, yr) - 14; void top;
  // dates
  text(M, y, 'INVOICE DATE', 7.5, true, MUTED); text(M + 130, y, 'DUE DATE', 7.5, true, MUTED); text(M + 260, y, 'CURRENCY', 7.5, true, MUTED);
  y -= 13; text(M, y, one(inv.issued), 10.5, false, INK); text(M + 130, y, one(inv.due), 10.5, true, INK); text(M + 260, y, one(cur), 10.5, false, INK);
  y -= 16;

  // lines table
  const cQty = M + 330, cUnit = M + 420, cAmt = M + W;
  ensure(40); rect(M, y - 18, W, 20, TINT);
  text(M + 8, y - 12, 'DESCRIPTION', 7.5, true, MUTED); right(cQty, y - 12, 'QTY', 7.5, true, MUTED); right(cUnit, y - 12, 'PRICE', 7.5, true, MUTED); right(cAmt - 8, y - 12, 'AMOUNT', 7.5, true, MUTED);
  y -= 20;
  for (const it of inv.items || []) {
    const ls = wrapText(one(it.desc), 10, false, 300), lh = 13, h = ls.length * lh + 9;
    ensure(h); let yy = y - 4;
    for (const l of ls) { yy -= lh; if (l) text(M + 8, yy, l, 10, false, INK); }
    const mid = y - 4 - lh;
    right(cQty, mid, String(it.qty), 10, false, INK);
    right(cUnit, mid, fmtMoney(it.unit_cents, cur), 10, false, INK);
    right(cAmt - 8, mid, fmtMoney(Math.round(it.qty * it.unit_cents), cur), 10, true, INK);
    y -= h; hline(y);
  }

  // totals
  const paid = inv.paid_cents || 0, left = Math.max(0, inv.total_cents - paid);
  ensure(90); y -= 8;
  const tot = (label, val, bold, size, color = INK) => { y -= size * 1.5; text(cQty - 60, y, label, size, bold, MUTED); right(cAmt - 8, y, val, size, bold, color); };
  tot('Total', fmtMoney(inv.total_cents, cur), false, 10.5);
  tot('Paid', fmtMoney(paid, cur), false, 10.5);
  y -= 3; hline(y, BRAND, 1); y -= 2;
  tot('Balance due', fmtMoney(left, cur), true, 13, left === 0 ? COLOR.paid : INK);
  y -= 6;

  const pays = inv.payments || [];
  if (pays.length) {
    ensure(40); y -= 10; text(M, y, 'PAYMENTS RECEIVED', 7.5, true, MUTED); y -= 3;
    for (const p of pays) { ensure(14); y -= 13; text(M, y, one(p.date) + '   ' + one(p.method), 10, false, INK); right(M + W, y, fmtMoney(p.amount_cents, cur), 10, false, INK); }
    y -= 6;
  }
  if (inv.note) {
    ensure(40); y -= 10; text(M, y, 'NOTE', 7.5, true, MUTED); y -= 3;
    para(String(inv.note), 10, false, INK, M, W);
  }

  pages.forEach((p, i) => {
    p.ops.push(rgb(LINE, 'RG') + ' 0.5 w ' + f2(M) + ' ' + f2(FOOT) + ' m ' + f2(M + W) + ' ' + f2(FOOT) + ' l S');
    p.ops.push(rgb(MUTED, 'rg') + ' BT /F1 8 Tf ' + f2(M) + ' ' + f2(FOOT - 13) + ' Td (' + esc(COMPANY.name + '. Invoice ' + one(inv.number) + '.') + ') Tj ET');
    const pg = 'Page ' + (i + 1) + ' of ' + pages.length;
    p.ops.push(rgb(MUTED, 'rg') + ' BT /F1 8 Tf ' + f2(M + W - tw(pg, 8, false)) + ' ' + f2(FOOT - 13) + ' Td (' + pg + ') Tj ET');
  });
  return assemblePdf(pages, 'Invoice ' + one(inv.number));
}
