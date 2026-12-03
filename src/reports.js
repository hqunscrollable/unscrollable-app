// 1.9.25 Reports on the client door. A founder uploads a PDF report for one client; the client opens or downloads it on their door.
// Pure checks so they can be unit tested; the Worker does storage (R2) and the database.
import { cleanFileName } from './files.js';

export const REPORT_MAX_BYTES = 15 * 1024 * 1024;
export const REPORT_MAX_PER_CLIENT = 100;

/** PDF only, by the file's own first bytes. The name and the type the browser claims are never trusted. */
export function isPdf(b) {
  if (!(b instanceof Uint8Array) || b.length < 5) return false;
  return [0x25, 0x50, 0x44, 0x46, 0x2d].every((v, i) => b[i] === v);   // %PDF-
}

const CTRL = new RegExp('[\u0000-\u001f\u007f\u2028\u2029]', 'g');
const oneLine = (s) => s.replace(CTRL, ' ').replace(/\s+/g, ' ').trim();

/** The report title: required, one line, up to 120 characters. HTML stays as text and is escaped wherever it is shown. */
export function cleanTitle(v) {
  if (typeof v !== 'string') return { err: 'Give the report a title.' };
  const t = oneLine(v).slice(0, 120);
  return t ? { v: t } : { err: 'Give the report a title.' };
}
/** The period it covers, such as "5 Sep to 3 Dec 2026": optional, one line, up to 60 characters. */
export function cleanPeriod(v) {
  if (v == null) return { v: null };
  if (typeof v !== 'string') return { err: 'Bad period.' };
  const t = oneLine(v).slice(0, 60);
  return { v: t || null };
}

const dec = (s) => { if (s == null) return s; try { return decodeURIComponent(s); } catch { return s; } };
/** Title, period, file name and the "new" mark sent with an upload, in headers (the body is the PDF itself). */
export function readMeta(h) {
  const p = h.get('x-report-period');
  return { title: dec(h.get('x-report-title')), period: p == null ? undefined : dec(p), name: dec(h.get('x-file-name') || ''), isNew: h.get('x-report-new') === '1' };
}

/** What the client sees on the door: their own reports only, newest first, never the storage key or who uploaded it. */
export function reportsForDoor(rows, clientId) {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === 'object' && r.client_id === clientId)
    .sort((a, b) => String(b.file_at || '').localeCompare(String(a.file_at || '')))
    .map((r) => ({ id: r.id, title: r.title, period: r.period || null, date: r.file_at, size: r.size, is_new: !!r.is_new }));
}

/** The name a report downloads under: its title and period, cleaned, ending in .pdf. */
export function reportFileName(title, period) {
  let n = cleanFileName(String(title || '') + (period ? ', ' + period : ''));
  if (n === 'file' && String(title || '').trim().toLowerCase() !== 'file') n = 'report';
  if (!/\.pdf$/i.test(n)) n += '.pdf';
  return n;
}
/** Always a download, with the name encoded, so a title can never break the header. */
export const reportDisposition = (title, period) => "attachment; filename*=UTF-8''" + encodeURIComponent(reportFileName(title, period));
