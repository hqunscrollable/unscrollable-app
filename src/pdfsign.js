// UNS Sign (1.9.25): read an agreement PDF and add the signing certificate page to it.
// The page is added as a PDF "incremental update": new objects are written after the end of the original file and nothing before it changes.
// So the original document is always the first bytes of the signed file, and its SHA-256 can be checked again by anyone.
// Works with PDFs that keep a classic cross-reference table (Chrome's Save as PDF and our agreement builder make these).
// PDFs with cross-reference streams or encryption are refused at upload, with a plain message.
import { jpegSize } from './sign.js';
export { jpegSize };

const latin = (b, s = 0, e = b.length) => { let o = ''; for (let i = s; i < e; i += 8192) o += String.fromCharCode.apply(null, b.subarray(i, Math.min(e, i + 8192))); return o; };
const bytesOf = (s) => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 255; return o; };
class PdfError extends Error { constructor(why) { super('pdf: ' + why); this.why = why; } }

/** The index just after the >> that closes the dictionary starting at i. Skips strings, hex strings and comments. */
function dictEnd(s, i) {
  let depth = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '(') {
      let lvl = 1; i++;
      while (i < s.length && lvl) { if (s[i] === '\\') i += 2; else { if (s[i] === '(') lvl++; else if (s[i] === ')') lvl--; i++; } }
      continue;
    }
    if (c === '<' && s[i + 1] === '<') { depth++; i += 2; continue; }
    if (c === '<') { const j = s.indexOf('>', i); if (j < 0) return -1; i = j + 1; continue; }
    if (c === '>' && s[i + 1] === '>') { depth--; i += 2; if (depth === 0) return i; continue; }
    if (c === '%') { while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++; continue; }
    i++;
  }
  return -1;
}

function parse(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 20) throw new PdfError('notpdf');
  const head = latin(bytes, 0, Math.min(1024, bytes.length)), hp = head.indexOf('%PDF-');
  if (hp < 0) throw new PdfError('notpdf');
  const s = latin(bytes);
  const sx = s.lastIndexOf('startxref');
  if (sx < 0) throw new PdfError('broken');
  const ms = /startxref\s+(\d+)/.exec(s.slice(sx, sx + 40));
  if (!ms) throw new PdfError('broken');
  const startxref = +ms[1];
  const xref = new Map(), seen = new Set();
  let trailer = null, cur = startxref;
  while (cur != null) {
    if (seen.has(cur) || cur >= s.length || seen.size > 50) throw new PdfError('broken');
    seen.add(cur);
    const at = s.slice(cur, cur + 40);
    if (/^\s*\d+\s+\d+\s+obj/.test(at)) throw new PdfError(/\/XRef/.test(s.slice(cur, cur + 400)) ? 'xrefstream' : 'broken');
    const mx = /^\s*xref/.exec(at);
    if (!mx) throw new PdfError('broken');
    let p = cur + mx[0].length;
    const ws = /\s*/y, sub = /(\d+)\s+(\d+)/y, ent = /(\d{10})\s(\d{5})\s([nf])/y;
    for (;;) {
      ws.lastIndex = p; ws.exec(s); p = ws.lastIndex;
      if (s.startsWith('trailer', p)) break;
      sub.lastIndex = p; const h = sub.exec(s); if (!h) throw new PdfError('broken');
      p = sub.lastIndex;
      const start = +h[1], count = +h[2];
      if (count > 1e6) throw new PdfError('broken');
      for (let k = 0; k < count; k++) {
        ws.lastIndex = p; ws.exec(s); p = ws.lastIndex;
        ent.lastIndex = p; const e = ent.exec(s); if (!e) throw new PdfError('broken');
        p = ent.lastIndex;
        if (!xref.has(start + k)) xref.set(start + k, { off: +e[1], gen: +e[2], used: e[3] === 'n' });
      }
    }
    const t = s.indexOf('<<', p), te = t < 0 ? -1 : dictEnd(s, t);
    if (te < 0) throw new PdfError('broken');
    const dict = s.slice(t, te);
    if (/\/XRefStm\b/.test(dict)) throw new PdfError('xrefstream');
    if (!trailer) trailer = dict;
    const prev = /\/Prev\s+(\d+)/.exec(dict);
    cur = prev ? +prev[1] : null;
  }
  if (/\/Encrypt\b/.test(trailer)) throw new PdfError('encrypted');
  const root = /\/Root\s+(\d+)\s+(\d+)\s+R/.exec(trailer), size = /\/Size\s+(\d+)/.exec(trailer);
  if (!root || !size) throw new PdfError('broken');
  const objDict = (num) => {
    const e = xref.get(num);
    if (!e || !e.used) throw new PdfError('broken');
    const re = /\s*(\d+)\s+(\d+)\s+obj\s*/y; re.lastIndex = e.off;
    const m = re.exec(s);
    if (!m || +m[1] !== num) throw new PdfError('broken');
    if (!s.startsWith('<<', re.lastIndex)) throw new PdfError('broken');
    const end = dictEnd(s, re.lastIndex);
    if (end < 0) throw new PdfError('broken');
    return { dict: s.slice(re.lastIndex, end), gen: e.gen };
  };
  const cat = objDict(+root[1]).dict;
  const pr = /\/Pages\s+(\d+)\s+(\d+)\s+R/.exec(cat);
  if (!pr) throw new PdfError('broken');
  const pagesNum = +pr[1], pg = objDict(pagesNum);
  const count = /\/Count\s+(\d+)/.exec(pg.dict);
  if (!count || !/\/Kids\s*\[[^\]]*\]/.test(pg.dict)) throw new PdfError('broken');
  const info = /\/Info\s+\d+\s+\d+\s+R/.exec(trailer), idArr = /\/ID\s*\[[^\]]*\]/.exec(trailer);
  return {
    pages: +count[1], startxref, size: +size[1], root: root[1] + ' ' + root[2] + ' R',
    info: info ? info[0] : '', id: idArr ? idArr[0] : '', pagesNum, pagesGen: pg.gen, pagesDict: pg.dict
  };
}

/** Can this PDF be signed? { ok: true, pages } or { ok: false, why } with why one of notpdf, broken, encrypted, xrefstream. */
export function pdfInfo(bytes) {
  try { const p = parse(bytes); return { ok: true, pages: p.pages }; }
  catch (e) { return { ok: false, why: e instanceof PdfError ? e.why : 'broken' }; }
}

/** Text for the built-in PDF fonts (Latin-1): accents kept where Latin-1 has them, others lose the mark, anything else becomes ?. */
const SWAP = { '\u2013': '-', '\u2014': '-', '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2026': '...', '\u0142': 'l', '\u0141': 'L', '\u0111': 'd', '\u0110': 'D', '\u2022': '-' };
export function pdfText(v) {
  let o = '';
  for (const ch of String(v == null ? '' : v)) {
    const c = ch.codePointAt(0);
    if (c < 0x20 || (c >= 0x7f && c < 0xa0)) { o += ' '; continue; }
    if (c <= 0xff) { o += ch; continue; }
    if (SWAP[ch]) { o += SWAP[ch]; continue; }
    const base = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    o += base && [...base].every((x) => x.codePointAt(0) >= 0x20 && x.codePointAt(0) <= 0xff) ? base : '?';
  }
  return o;
}
const esc = (s) => pdfText(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
export const fmtUtc = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 19).replace('T', ' ') + ' UTC' : '-'; };
function wrap(text, size, width, maxLines = 99) {
  const per = Math.max(10, Math.floor(width / (size * 0.53))), words = pdfText(text).split(' '), lines = [];
  let line = '';
  for (let w of words) {
    while (w.length > per) { if (line) { lines.push(line); line = ''; } lines.push(w.slice(0, per)); w = w.slice(per); }
    if ((line ? line.length + 1 : 0) + w.length > per) { lines.push(line); line = w; } else line = line ? line + ' ' + w : w;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].slice(0, per - 3) + '...'; }
  return lines;
}

const PW = 595.28, PH = 841.89, M = 56;
/**
 * The certificate as pages of drawing steps: { t: 'text', x, y, size, font: F1|F2|F3, s, gray } , { t: 'img', i, x, y, w, h }, { t: 'rule', x, y, w }, { t: 'box', x, y, w, h }.
 * cert: { title, file_name, doc_id, sha256, pages, completed_at, signers: [{ name, typed, email, signed_at, viewed_at, ip, ua, code, sig }] }
 */
export function certificatePages(cert) {
  const pages = []; let ops = [], y = 0;
  const T = (x, s, size = 9.5, font = 'F1', gray = 0) => ops.push({ t: 'text', x, y, size, font, s, gray });
  const newPage = () => { ops = []; pages.push(ops); y = PH - M; };
  newPage();
  y -= 20; T(M, 'Signing certificate', 20, 'F2');
  y -= 16; T(M, 'Added by UNS Sign (Unscrollable) when the last person signed.', 9.5, 'F1', 0.4);
  y -= 22; ops.push({ t: 'rule', x: M, y, w: PW - 2 * M });
  const row = (label, value, font = 'F1', size = 9.5) => { y -= 15; T(M, label, 9.5, 'F2'); T(M + 150, value, size, font); };
  y -= 6;
  for (const l of wrap(cert.title, 9.5, PW - 2 * M - 150, 2)) { row('Document', l); break; }
  row('File', (cert.file_name || 'agreement.pdf') + (cert.pages ? ', ' + cert.pages + ' page' + (cert.pages === 1 ? '' : 's') : ''));
  row('Document id', cert.doc_id || '-');
  row('SHA-256 of the PDF', cert.sha256 || '-', 'F3', 8.2);
  row('All signed', fmtUtc(cert.completed_at));
  y -= 8;
  for (const l of wrap('The original document is unchanged. This page was added after it as a PDF update, so the original file is the first part of this one. Its SHA-256 above was taken from the exact file each signer saw, and the signing page checked it before each signature. Times are in UTC.', 8.5, PW - 2 * M)) { y -= 12; T(M, l, 8.5, 'F1', 0.35); }
  y -= 14;
  const BOX_W = 180, BOX_H = 60, textW = PW - 2 * M - BOX_W - 16;
  (cert.signers || []).forEach((sg, i) => {
    const ua = wrap('Device: ' + (sg.ua || '-'), 8, textW, 2);
    const need = 22 + 7 * 13 + ua.length * 11 + 18;
    if (y - need < M + 30) newPage();
    y -= 6; ops.push({ t: 'rule', x: M, y, w: PW - 2 * M });
    y -= 18; T(M, 'Signer ' + (i + 1) + ': ' + sg.name, 12, 'F2');
    const top = y;
    const line = (label, value) => { y -= 13; T(M, label, 9, 'F2'); T(M + 112, value, 9); };
    line('Typed name', sg.typed || '-');
    line('Email', sg.email || '-');
    line('Email code', sg.code ? 'Email code checked' : 'No email code asked');
    line('Agreed to sign', 'Ticked "I agree to sign this electronically"');
    line('Opened', fmtUtc(sg.viewed_at));
    line('Signed', fmtUtc(sg.signed_at));
    line('IP address', sg.ip || '-');
    for (const l of ua) { y -= 11; T(M, l, 8, 'F1', 0.35); }
    const bx = PW - M - BOX_W, by = top - 8 - BOX_H;
    ops.push({ t: 'box', x: bx, y: by, w: BOX_W, h: BOX_H });
    if (sg.sig) ops.push({ t: 'img', i, x: bx + 2, y: by + 2, w: BOX_W - 4, h: BOX_H - 4 });
    y = Math.min(y, by) - 12;
  });
  pages.forEach((p, k) => p.push({ t: 'text', x: M, y: M - 24, size: 8, font: 'F1', gray: 0.45, s: 'UNS Sign certificate for ' + (cert.doc_id || '') + '. Page ' + (k + 1) + ' of ' + pages.length + '.' }));
  return pages;
}

function jpegComps(b) {
  let i = 2;
  while (i + 9 < b.length) {
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return b[i + 9];
    i += 2 + len;
  }
  return 0;
}
const fit = (iw, ih, w, h) => { const k = Math.min(w / iw, h / ih); return { w: iw * k, h: ih * k }; };
const n2 = (v) => (Math.round(v * 100) / 100).toString();

/** The signed PDF: the original bytes, then the certificate pages as an update. Throws when the PDF cannot be read. */
export function appendCertificate(bytes, cert) {
  const p = parse(bytes);
  const pages = certificatePages(cert);
  const imgs = (cert.signers || []).map((sg) => {
    if (!sg.sig) return null;
    const d = jpegSize(sg.sig), comps = d ? jpegComps(sg.sig) : 0;
    return d && (comps === 1 || comps === 3) ? { bytes: sg.sig, w: d.w, h: d.h, cs: comps === 1 ? '/DeviceGray' : '/DeviceRGB' } : null;
  });
  const chunks = [], offs = new Map();
  let pos = bytes.length;
  const put = (x) => { const b = typeof x === 'string' ? bytesOf(x) : x; chunks.push(b); pos += b.length; };
  if (bytes[bytes.length - 1] !== 0x0a && bytes[bytes.length - 1] !== 0x0d) put('\n');
  let next = p.size;
  const F = { F1: next++, F2: next++, F3: next++ };
  const imgNum = imgs.map((im) => (im ? next++ : null));
  const pageNums = pages.map(() => ({ content: next++, page: next++ }));
  const obj = (num, gen, body) => { offs.set(num, { off: pos, gen }); put(num + ' ' + gen + ' obj\n'); for (const b of [].concat(body)) put(b); put('\nendobj\n'); };
  obj(F.F1, 0, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(F.F2, 0, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  obj(F.F3, 0, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  imgs.forEach((im, k) => { if (im) obj(imgNum[k], 0, ['<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace ' + im.cs + ' /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n', im.bytes, '\nendstream']); });
  const xo = imgs.map((im, k) => (im ? '/Im' + k + ' ' + imgNum[k] + ' 0 R' : '')).filter(Boolean).join(' ');
  const res = '<< /Font << /F1 ' + F.F1 + ' 0 R /F2 ' + F.F2 + ' 0 R /F3 ' + F.F3 + ' 0 R >>' + (xo ? ' /XObject << ' + xo + ' >>' : '') + ' >>';
  pages.forEach((ops, k) => {
    const cs = ops.map((o) => {
      if (o.t === 'text') return 'BT ' + n2(o.gray || 0) + ' g /' + o.font + ' ' + n2(o.size) + ' Tf ' + n2(o.x) + ' ' + n2(o.y) + ' Td (' + esc(o.s) + ') Tj ET';
      if (o.t === 'rule') return '0.82 g ' + n2(o.x) + ' ' + n2(o.y) + ' ' + n2(o.w) + ' 0.6 re f 0 g';
      if (o.t === 'box') return '0.75 G 0.6 w ' + n2(o.x) + ' ' + n2(o.y) + ' ' + n2(o.w) + ' ' + n2(o.h) + ' re S 0 G';
      if (o.t === 'img' && imgs[o.i]) { const f = fit(imgs[o.i].w, imgs[o.i].h, o.w, o.h); return 'q ' + n2(f.w) + ' 0 0 ' + n2(f.h) + ' ' + n2(o.x + (o.w - f.w) / 2) + ' ' + n2(o.y + (o.h - f.h) / 2) + ' cm /Im' + o.i + ' Do Q'; }
      return '';
    }).filter(Boolean).join('\n');
    obj(pageNums[k].content, 0, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
    obj(pageNums[k].page, 0, '<< /Type /Page /Parent ' + p.pagesNum + ' ' + p.pagesGen + ' R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources ' + res + ' /Contents ' + pageNums[k].content + ' 0 R >>');
  });
  const kids = pageNums.map((x) => x.page + ' 0 R').join(' ');
  const pagesDict = p.pagesDict.replace(/\/Kids\s*\[([^\]]*)\]/, (m, a) => '/Kids [' + a.trim() + ' ' + kids + ']').replace(/\/Count\s+\d+/, '/Count ' + (p.pages + pages.length));
  obj(p.pagesNum, p.pagesGen, pagesDict);
  const xrefPos = pos, nums = [...offs.keys()].sort((a, b) => a - b);
  let x = 'xref\n';
  for (let i = 0; i < nums.length;) {
    let j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    x += nums[i] + ' ' + (j - i + 1) + '\n';
    for (let k = i; k <= j; k++) { const e = offs.get(nums[k]); x += String(e.off).padStart(10, '0') + ' ' + String(e.gen).padStart(5, '0') + ' n\r\n'; }
    i = j + 1;
  }
  x += 'trailer\n<< /Size ' + next + ' /Root ' + p.root + (p.info ? ' ' + p.info : '') + (p.id ? ' ' + p.id : '') + ' /Prev ' + p.startxref + ' >>\nstartxref\n' + xrefPos + '\n%%EOF\n';
  put(x);
  const out = new Uint8Array(pos);
  out.set(bytes, 0);
  let at = bytes.length;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
