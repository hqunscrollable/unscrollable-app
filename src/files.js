// Post files (1.8.5): images and PDFs. Pure checks so they can be unit tested; the Worker does storage (R2) and the database.
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGES = 20;   // LinkedIn allows up to 20 images in one post

const starts = (b, sig, at = 0) => sig.every((v, i) => b[at + i] === v);
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));

/** The real type of a file from its first bytes. The name and the type the browser claims are never trusted. SVG and anything else is refused. */
export function sniffType(b) {
  if (!(b instanceof Uint8Array) || b.length < 4) return null;
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts(b, ascii('GIF87a')) || starts(b, ascii('GIF89a'))) return 'image/gif';
  if (b.length >= 12 && starts(b, ascii('RIFF')) && starts(b, ascii('WEBP'), 8)) return 'image/webp';
  if (starts(b, ascii('%PDF-'))) return 'application/pdf';
  return null;
}
export const kindOf = (mime) => (mime === 'application/pdf' ? 'pdf' : mime && mime.startsWith('image/') ? 'image' : null);

/** A file name that is only ever shown, never used as a path: no folders, no control characters, no quotes. */
export function cleanFileName(v) {
  if (typeof v !== 'string') return 'file';
  let n = v.split(/[\\/]/).pop();
  n = n.replace(/[\u0000-\u001f\u007f"';:<>|*?]/g, '').replace(/\s+/g, ' ').trim();
  if (!n || /^\.+$/.test(n)) return 'file';
  return n.slice(0, 120);
}

/** Width or height sent by the browser, only used to lay out the preview. */
export function dimHint(v) {
  const s = typeof v === 'number' ? String(v) : v;
  if (typeof s !== 'string' || !/^\d{1,5}$/.test(s)) return null;
  const n = +s;
  return n >= 1 && n <= 20000 ? n : null;
}

/** The real width and height from the file's own header (GIF, PNG, JPG, WebP), so the preview never has to trust the browser.
    null when the header cannot be read or the size is outside 1 to 20000. Reads only a few bytes and never throws. */
export function imageSize(b) {
  if (!(b instanceof Uint8Array) || b.length < 10) return null;
  const ok = (w, h) => (w >= 1 && w <= 20000 && h >= 1 && h <= 20000 ? { w, h } : null);
  const le16 = (i) => b[i] | (b[i + 1] << 8), be16 = (i) => (b[i] << 8) | b[i + 1];
  const be32 = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const mime = sniffType(b);
  if (mime === 'image/gif') return ok(le16(6), le16(8));
  if (mime === 'image/png') return b.length >= 24 && starts(b, ascii('IHDR'), 12) ? ok(be32(16), be32(20)) : null;
  if (mime === 'image/jpeg') {
    let i = 2;
    for (let guard = 0; guard < 500 && i + 3 < b.length; guard++) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }                         // fill byte
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }   // markers without a length
      if (m === 0xd9 || m === 0xda) return null;                  // end of image or picture data before a frame header
      const len = be16(i + 2);
      if (len < 2) return null;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return i + 8 < b.length ? ok(be16(i + 7), be16(i + 5)) : null;
      i += 2 + len;
    }
    return null;
  }
  if (mime === 'image/webp' && b.length >= 25) {
    if (b.length >= 30 && starts(b, ascii('VP8X'), 12)) return ok(1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16)));
    if (b.length >= 30 && starts(b, ascii('VP8 '), 12) && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return ok(le16(26) & 0x3fff, le16(28) & 0x3fff);
    if (starts(b, ascii('VP8L'), 12) && b[20] === 0x2f) { const v = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0; return ok((v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1); }
  }
  return null;
}

/** Can a file of this kind join the files already on the draft? null means yes, otherwise the reason. */
export function canAdd(kinds, kind) {
  if (kind !== 'image' && kind !== 'pdf') return 'That file type is not allowed. Use JPG, PNG, GIF, WebP or PDF.';
  if (kind === 'pdf' && kinds.includes('pdf')) return 'A post can have one PDF. Remove the other one first.';
  if (kind === 'pdf' && kinds.length) return 'A PDF cannot go with images. Remove the images first.';
  if (kind === 'image' && kinds.includes('pdf')) return 'Images cannot go with a PDF. Remove the PDF first.';
  if (kind === 'image' && kinds.length >= MAX_IMAGES) return 'A post can have up to 20 images.';
  return null;
}

// ---------- 1.9.20: Download the creative ----------
const ENDINGS = { 'image/png': ['png'], 'image/jpeg': ['jpg', 'jpeg'], 'image/gif': ['gif'], 'image/webp': ['webp'], 'application/pdf': ['pdf'] };
/** The name a downloaded creative is saved under: the cleaned name, always ending in its real type, "creative" when nothing is left. */
export function downloadName(name, mime) {
  let n = cleanFileName(name);
  if (n === 'file' && !(typeof name === 'string' && name.trim().toLowerCase() === 'file')) n = 'creative';
  const ends = ENDINGS[mime];
  if (ends && !ends.some((e) => n.toLowerCase().endsWith('.' + e))) n += '.' + ends[0];
  return n;
}
/** Content-Disposition for a post file: PDFs and asked-for downloads save, images otherwise show in the page. The name is encoded. */
export function contentDisposition(row, download) {
  return (download || row.kind === 'pdf' ? 'attachment' : 'inline') + "; filename*=UTF-8''" + encodeURIComponent(downloadName(row.name, row.mime));
}
