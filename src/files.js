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

/** Can a file of this kind join the files already on the draft? null means yes, otherwise the reason. */
export function canAdd(kinds, kind) {
  if (kind !== 'image' && kind !== 'pdf') return 'That file type is not allowed. Use JPG, PNG, GIF, WebP or PDF.';
  if (kind === 'pdf' && kinds.includes('pdf')) return 'A post can have one PDF. Remove the other one first.';
  if (kind === 'pdf' && kinds.length) return 'A PDF cannot go with images. Remove the images first.';
  if (kind === 'image' && kinds.includes('pdf')) return 'Images cannot go with a PDF. Remove the PDF first.';
  if (kind === 'image' && kinds.length >= MAX_IMAGES) return 'A post can have up to 20 images.';
  return null;
}
