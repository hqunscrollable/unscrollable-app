// 1.9.47 Audience: who sees a client's content, from LinkedIn's big analytics export (Content analytics, Export).
// Pure functions, unit tested. The lists in that file are for the whole account over the period, never for one post.
// Nothing in the file is trusted: every share is checked, text is cut short, categories are limited, and a file that is too big or not this export is refused.
import { readXlsxBook } from './liexport.js';

export const AUDIENCE_FILE_MAX = 70000;   // a real file is about 20 KB
export const AUDIENCE_CATS = ['location', 'industry', 'seniority', 'company size', 'job title', 'company'];
const PER_CAT = 12;
const SHEETS = ['DISCOVERY', 'CONTENT DEMOGRAPHICS', 'AUDIENCE DEMOGRAPHICS'];   // the only sheets that are unpacked
const NOT_BIG = 'This is not LinkedIn\u2019s big analytics file. On the Content analytics page press Export, pick a long period, and use that file.';
const TOO_BIG = 'This file is too big for the LinkedIn analytics export.';

function usDate(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim()); if (!m) return null;
  const d = m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
  const t = new Date(d + 'T12:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === d ? d : null;
}
/** "7/1/2026 - 12/18/2026" into { from, to }, or nulls when it is missing, not real dates, or the wrong way round. */
function periodOf(rows) {
  const r = (rows || []).find((x) => x && String(x[0] || '').trim().toLowerCase() === 'overall performance');
  const m = r && /^\s*(\S+)\s+-\s+(\S+)\s*$/.exec(String(r[1] || ''));
  const from = m ? usDate(m[1]) : null, to = m ? usDate(m[2]) : null;
  return from && to && from <= to ? { from, to } : { from: null, to: null };
}
/** One list: [{ cat, value, pct, small }] in the order of the categories. "< 1%" is a small share (pct 0.5), not zero. */
function listOf(rows) {
  const by = Object.fromEntries(AUDIENCE_CATS.map((c) => [c, []]));
  for (const r of rows || []) {
    const cat = String((r && r[0]) || '').trim().toLowerCase();
    if (!AUDIENCE_CATS.includes(cat) || by[cat].length >= PER_CAT) continue;
    const value = String((r && r[1]) || '').trim().slice(0, 80);
    const p = /^(<\s*)?(\d{1,3}(?:\.\d{1,2})?)\s*%$/.exec(String((r && r[2]) || '').trim());
    if (!value || !p) continue;
    const n = Number(p[2]); if (!(n <= 100)) continue;
    by[cat].push({ cat, value, pct: p[1] ? n / 2 : n, small: !!p[1] });
  }
  return AUDIENCE_CATS.flatMap((c) => by[c]);
}

/** Bytes of an uploaded file into { v: { from, to, viewers, followers } } or { err }. */
export async function readAudienceFile(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 22) return { err: NOT_BIG };
  if (bytes.length > AUDIENCE_FILE_MAX) return { err: TOO_BIG };
  let book;
  try { book = await readXlsxBook(bytes, SHEETS); } catch (e) { return { err: String(e && e.message) === 'too big' ? TOO_BIG : NOT_BIG }; }
  const viewers = listOf(book['CONTENT DEMOGRAPHICS']), followers = listOf(book['AUDIENCE DEMOGRAPHICS']);
  if (!viewers.length && !followers.length) return { err: NOT_BIG };
  return { v: { ...periodOf(book.DISCOVERY), viewers, followers } };
}
