// 1.9.35 The standard profile audit: one fixed set of sections, a UNS PDF made from it, and the short message that carries the link.
// Pure rules and a small PDF writer (built-in Helvetica, Latin-1 text), so they can be unit tested. Nothing here touches the database.
import { pdfText } from './pdfsign.js';
import { LOGO_JPEG_B64, LOGO_W, LOGO_H } from './auditlogo.js';

export const STD_SECTIONS = {
  headline: 'Headline', photo: 'Profile photo', banner: 'Banner', about: 'About',
  featured: 'Featured', services: 'Services', experience: 'Experience', content: 'Posts and content'
};
export const AUDIT_LIMITS = { name: 80, headline: 220, url: 200, bigTitle: 120, bigText: 1200, strengths: 6, remove: 8, next: 5, item: 300, now: 1500, fix: 2000, loom: 300, total: 40000 };

const CTRL_LINE = new RegExp('[\u0000-\u001f\u007f\u0085  ​-‏‪-‮⁦-⁩﻿]', 'g');
const CTRL_TEXT = new RegExp('[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u0085  ​-‏‪-‮⁦-⁩﻿]', 'g');   // keeps new lines
const oneLine = (v, n) => String(v == null ? '' : v).replace(CTRL_LINE, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const block = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(CTRL_TEXT, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').slice(0, n).trim();
const list = (v, max, n) => (Array.isArray(v) ? v : []).map((x) => oneLine(x, n)).filter(Boolean).slice(0, max);
const plain = (o) => o && typeof o === 'object' && !Array.isArray(o);
const linkedIn = (u) => /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[A-Za-z0-9_\-./%?=&~]*$/.test(u) ? u : '';
const httpsUrl = (u) => /^https:\/\/[A-Za-z0-9.\-]+\.[A-Za-z]{2,}(\/[A-Za-z0-9_\-./%?=&~#+:@,;]*)?$/.test(u) ? u : '';

/** A new or edited audit, checked and trimmed. { v } or { err }. Unknown sections and fields are dropped. */
export function cleanAuditDoc(d) {
  if (!plain(d)) return { err: 'The audit is missing.' };
  if (!plain(d.person)) return { err: 'Give the person a name.' };
  const name = oneLine(d.person.name, AUDIT_LIMITS.name);
  if (!name) return { err: 'Give the person a name.' };
  const sections = {};
  const src = plain(d.sections) ? d.sections : {};
  for (const k of Object.keys(STD_SECTIONS)) {
    const s = Object.prototype.hasOwnProperty.call(src, k) ? src[k] : null;
    if (!plain(s)) continue;
    const now = block(s.now, AUDIT_LIMITS.now), fix = block(s.fix, AUDIT_LIMITS.fix);
    if (now || fix) sections[k] = { now, fix };
  }
  const bp = plain(d.big_point) ? d.big_point : {};
  const v = {
    person: { name, url: linkedIn(oneLine(d.person.url, AUDIT_LIMITS.url)), headline: oneLine(d.person.headline, AUDIT_LIMITS.headline) },
    big_point: { title: oneLine(bp.title, AUDIT_LIMITS.bigTitle), text: block(bp.text, AUDIT_LIMITS.bigText) },
    strengths: list(d.strengths, AUDIT_LIMITS.strengths, AUDIT_LIMITS.item),
    sections,
    remove: list(d.remove, AUDIT_LIMITS.remove, AUDIT_LIMITS.item),
    next: list(d.next, AUDIT_LIMITS.next, AUDIT_LIMITS.item),
    loom: httpsUrl(oneLine(d.loom, AUDIT_LIMITS.loom))
  };
  if (JSON.stringify(v).length > AUDIT_LIMITS.total) return { err: 'This audit is too long. Shorten some of the sections.' };
  return { v };
}

export const isAuditToken = (t) => typeof t === 'string' && /^ad_[0-9a-f]{48}$/.test(t);

/** The short message for the DM: the video, the PDF link and the three first steps. Plain text, no long dashes. */
export function auditMessage({ doc, url }) {
  const first = String((doc && doc.person && doc.person.name) || '').trim().split(/\s+/)[0].replace(CTRL_LINE, '') || 'there';
  const lines = ['Hey ' + first + ', your audit is ready.', ''];
  if (doc && doc.loom) lines.push('Video: ' + doc.loom);
  lines.push('Written notes (PDF): ' + url);
  const steps = ((doc && doc.next) || []).slice(0, 3);
  if (steps.length) { lines.push('', 'The short version:'); steps.forEach((s, i) => lines.push((i + 1) + '. ' + s)); }
  lines.push('', 'Make the changes and message me, and I will tell you if it is good to go.');
  return lines.join('\n');
}

// ---------- the PDF ----------
// Helvetica and Helvetica Bold widths for the characters 32 to 126, in 1/1000 of the font size. Anything else is measured as an average letter.
const WR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const WB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975,
  722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333,
  556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const cw = (ch, bold) => { const c = ch.charCodeAt(0); return c >= 32 && c <= 126 ? (bold ? WB : WR)[c - 32] : bold ? 611 : 556; };
const tw = (s, size, bold) => { let w = 0; for (const ch of s) w += cw(ch, bold); return (w * size) / 1000; };

/** Wrap text to a width. New lines are kept. A word longer than the line is cut. Text is already Latin-1 (pdfText). */
function wrapText(text, size, bold, width) {
  const out = [];
  for (const para of pdfText(text).split('\n')) {
    if (!para.trim()) { out.push(''); continue; }
    let line = '';
    for (let w of para.split(/ +/)) {
      if (!w) continue;
      while (tw(w, size, bold) > width) {
        let k = 1; while (k < w.length && tw(w.slice(0, k + 1), size, bold) <= width) k++;
        if (line) { out.push(line); line = ''; }
        out.push(w.slice(0, k)); w = w.slice(k);
      }
      const t = line ? line + ' ' + w : w;
      if (tw(t, size, bold) > width) { out.push(line); line = w; } else line = t;
    }
    if (line) out.push(line);
  }
  return out;
}

const PW = 595.28, PH = 841.89, M = 48, HEAD = 70, FOOT = 40;
const BRAND = [0.290, 0.357, 0.839], TINT = [0.93, 0.94, 1], INK = [0.10, 0.11, 0.14], MUTED = [0.42, 0.44, 0.50], LINE = [0.85, 0.86, 0.9];
const f2 = (n) => (Math.round(n * 100) / 100).toString();
const esc = (s) => pdfText(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
const rgb = (c, op) => c.map(f2).join(' ') + ' ' + op;

const unb64 = (b) => { const s = atob(b), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; };
const bytesOf = (s) => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 255; return o; };

/**
 * The audit as a PDF (Uint8Array). doc comes from cleanAuditDoc. opts: { date: 'YYYY-MM-DD', by: 'Tabish' }.
 * Pages are A4. The text is Latin-1 in the built-in Helvetica; anything else (emoji) is swapped by pdfText.
 */
export function buildAuditPdf(doc, opts = {}) {
  const pages = []; let ops = [], y = 0, links = [];
  const W = PW - 2 * M;
  const newPage = (first) => { ops = []; links = []; pages.push({ ops, links }); y = PH - (first ? HEAD + 18 : M); };
  const ensure = (h) => { if (y - h < FOOT + 16) newPage(false); };
  const text = (x, yy, s, size, bold, color = INK) => ops.push(rgb(color, 'rg') + ' BT /' + (bold ? 'F2' : 'F1') + ' ' + f2(size) + ' Tf ' + f2(x) + ' ' + f2(yy) + ' Td (' + esc(s) + ') Tj ET');
  const rect = (x, yy, w, h, color) => ops.push(rgb(color, 'rg') + ' ' + f2(x) + ' ' + f2(yy) + ' ' + f2(w) + ' ' + f2(h) + ' re f');
  const rule = () => ops.push(rgb(LINE, 'RG') + ' 0.6 w ' + f2(M) + ' ' + f2(y) + ' m ' + f2(M + W) + ' ' + f2(y) + ' l S');
  // a paragraph of lines, with a line height; may run onto the next page between lines
  const para = (s, size, bold, color, x = M, width = W, gap = 3) => {
    const lh = size * 1.32;
    for (const l of wrapText(s, size, bold, width)) { ensure(lh); y -= lh; if (l) text(x, y, l, size, bold, color); }
    y -= gap;
  };
  // a box with a tint behind a paragraph, kept in one piece
  const boxed = (s, size, bold, fill, pad = 9) => {
    const lines = wrapText(s, size, bold, W - 2 * pad), lh = size * 1.32, h = lines.length * lh + 2 * pad;
    ensure(Math.min(h, PH - 2 * M - FOOT - HEAD));
    rect(M, y - h, W, h, fill); rect(M, y - h, 3, h, BRAND);
    let yy = y - pad;
    for (const l of lines) { yy -= lh; if (l) text(M + pad + 3, yy, l, size, bold, INK); }
    y -= h + 8;
  };
  const heading = (s, size = 13) => { ensure(size * 2.2 + 30); y -= 10; y -= size * 1.2; text(M, y, s, size, true, BRAND); y -= 6; };
  const label = (s) => { ensure(24); y -= 11; text(M, y, s.toUpperCase(), 7.5, true, MUTED); y -= 2; };

  newPage(true);
  // header band with the logo
  rect(0, PH - HEAD, PW, HEAD, BRAND);
  ops.push('q ' + f2(38) + ' 0 0 ' + f2(38) + ' ' + f2(M) + ' ' + f2(PH - HEAD + 16) + ' cm /Im1 Do Q');
  text(M + 50, PH - HEAD + 41, 'Unscrollable', 15, true, [1, 1, 1]);
  text(M + 50, PH - HEAD + 24, 'LinkedIn profile audit', 9.5, false, [0.86, 0.88, 1]);
  // title block
  y -= 6;
  para('Profile audit for ' + doc.person.name, 21, true, INK, M, W, 2);
  const meta = [opts.date ? 'Prepared ' + opts.date : '', opts.by ? 'by ' + opts.by : ''].filter(Boolean).join(' ');
  if (meta) para(meta, 9.5, false, MUTED, M, W, 2);
  if (doc.person.headline) para('Headline today: ' + doc.person.headline, 9.5, false, MUTED, M, W, 2);
  if (doc.person.url) para(doc.person.url, 9, false, BRAND, M, W, 2);
  y -= 4; rule(); y -= 4;

  if (doc.big_point.title || doc.big_point.text) {
    heading('The one big point');
    if (doc.big_point.title) para(doc.big_point.title, 12, true, INK, M, W, 2);
    if (doc.big_point.text) boxed(doc.big_point.text, 10.5, false, TINT);
  }
  if (doc.strengths.length) {
    heading('What is already working');
    for (const s of doc.strengths) {
      const ls = wrapText(s, 10.5, false, W - 16), lh = 10.5 * 1.32; ensure(ls.length * lh);
      ops.push(rgb(BRAND, 'rg') + ' ' + f2(M + 3) + ' ' + f2(y - lh + 3.2) + ' 3.2 3.2 re f');
      for (const l of ls) { y -= lh; text(M + 14, y, l, 10.5, false, INK); }
      y -= 3;
    }
  }
  let n = 0;
  for (const k of Object.keys(STD_SECTIONS)) {
    const s = doc.sections[k]; if (!s) continue;
    n++; heading(n + '. ' + STD_SECTIONS[k]);
    if (s.now) { label('What it says or shows now'); para(s.now, 10.5, false, INK, M, W, 4); }
    if (s.fix) { label('What to change'); boxed(s.fix, 10.5, false, TINT); }
  }
  if (doc.remove.length) {
    heading('Take these out');
    for (const s of doc.remove) {
      const ls = wrapText(s, 10.5, false, W - 16), lh = 10.5 * 1.32; ensure(ls.length * lh);
      ops.push(rgb(MUTED, 'rg') + ' ' + f2(M + 3) + ' ' + f2(y - lh + 3.2) + ' 3.2 3.2 re f');
      for (const l of ls) { y -= lh; text(M + 14, y, l, 10.5, false, INK); }
      y -= 3;
    }
  }
  if (doc.next.length) {
    heading('Do these in order');
    doc.next.forEach((s, i) => {
      const ls = wrapText(s, 10.5, false, W - 30), lh = 10.5 * 1.32; ensure(ls.length * lh + 4);
      ops.push(rgb(BRAND, 'RG') + ' 0.9 w ' + f2(M + 1) + ' ' + f2(y - lh - 1) + ' 11 11 re S');
      text(M + 3.4, y - lh + 1.2, String(i + 1), 8, true, BRAND);
      for (const l of ls) { y -= lh; text(M + 22, y, l, 10.5, false, INK); }
      y -= 5;
    });
  }
  if (doc.loom) {
    heading('The video');
    ensure(16); y -= 12;
    text(M, y, doc.loom, 10, false, BRAND);
    links.push({ x: M, y: y - 3, w: Math.min(W, tw(pdfText(doc.loom), 10, false)), h: 14, uri: doc.loom });
    y -= 6;
  }
  // footers
  pages.forEach((p, i) => {
    p.ops.push(rgb(LINE, 'RG') + ' 0.5 w ' + f2(M) + ' ' + f2(FOOT) + ' m ' + f2(M + W) + ' ' + f2(FOOT) + ' l S');
    p.ops.push(rgb(MUTED, 'rg') + ' BT /F1 8 Tf ' + f2(M) + ' ' + f2(FOOT - 13) + ' Td (' + esc('Prepared by Unscrollable. Private to ' + doc.person.name + '.') + ') Tj ET');
    const pg = 'Page ' + (i + 1) + ' of ' + pages.length;
    p.ops.push(rgb(MUTED, 'rg') + ' BT /F1 8 Tf ' + f2(M + W - tw(pg, 8, false)) + ' ' + f2(FOOT - 13) + ' Td (' + pg + ') Tj ET');
  });

  return assemblePdf(pages, 'Profile audit for ' + doc.person.name);
}

/** Pages of drawing operations to a PDF file. pages: [{ ops: [...], links: [{x,y,w,h,uri}] }]. Shared by the audit and the invoice. */
export function assemblePdf(pages, title) {
  // objects: 1 catalog, 2 pages, 3 F1, 4 F2, 5 logo, then per page: page, content, annotations
  const jpeg = unb64(LOGO_JPEG_B64);
  const chunks = []; const offsets = []; let pos = 0;
  const put = (b) => { const u = typeof b === 'string' ? bytesOf(b) : b; chunks.push(u); pos += u.length; };
  const obj = (id, body) => { offsets[id] = pos; put(id + ' 0 obj\n'); put(body); put('\nendobj\n'); };
  const nObj = 5 + pages.reduce((a, p) => a + 2 + p.links.length, 0);
  put('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  const kids = []; let id = 6;
  const pageIds = pages.map((p) => { const o = { page: id, content: id + 1, annots: p.links.map((_, i) => id + 2 + i) }; id += 2 + p.links.length; kids.push(o.page + ' 0 R'); return o; });
  obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pages.length + ' >>');
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  offsets[5] = pos; put('5 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + LOGO_W + ' /Height ' + LOGO_H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'); put(jpeg); put('\nendstream\nendobj\n');
  pages.forEach((p, i) => {
    const ids = pageIds[i], content = p.ops.join('\n');
    obj(ids.page, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f2(PW) + ' ' + f2(PH) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 5 0 R >> >> /Contents ' + ids.content + ' 0 R' + (ids.annots.length ? ' /Annots [' + ids.annots.map((a) => a + ' 0 R').join(' ') + ']' : '') + ' >>');
    obj(ids.content, '<< /Length ' + bytesOf(content).length + ' >>\nstream\n' + content + '\nendstream');
    p.links.forEach((l, k) => obj(ids.annots[k], '<< /Type /Annot /Subtype /Link /Rect [' + [l.x, l.y, l.x + l.w, l.y + l.h].map(f2).join(' ') + '] /Border [0 0 0] /A << /S /URI /URI (' + esc(l.uri) + ') >> >>'));
  });
  const xref = pos;
  let t = 'xref\n0 ' + (nObj + 1) + '\n0000000000 65535 f \n';
  for (let i = 1; i <= nObj; i++) t += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  t += 'trailer\n<< /Size ' + (nObj + 1) + ' /Root 1 0 R /Info << /Title (' + esc(title) + ') /Producer (Unscrollable) >> >>\nstartxref\n' + xref + '\n%%EOF\n';
  put(t);
  const out = new Uint8Array(pos); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/** The small drawing kit the PDFs share. */
export const PDFKIT = { PW, PH, M, HEAD, FOOT, BRAND, TINT, INK, MUTED, LINE, f2, esc, rgb, tw, wrapText };
