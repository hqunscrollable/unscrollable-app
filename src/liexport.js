// 1.9.7: read LinkedIn's "single post analytics" export (an XLSX file) into our post numbers.
// Pure functions, unit tested. An XLSX is a zip of XML files: we read only the shared text and the first sheet.
// Nothing in the file is trusted: every number is checked, text is cut short, and a file that is too big or not an export is refused.
import { isLinkedInUrl } from './delivery.js';

export const FILE_MAX = 60000;            // a real export is about 5 KB
const PART_MAX = 2000000;                 // what one unpacked part may grow to (stops zip bombs)
const NUM_MAX = 1e9;
const NOT_EXPORT = 'This is not a LinkedIn post analytics file. Download it from the post: View analytics, then Export.';

const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

/** The parts of a zip, by name: { name: { method, size, start, len } }. Throws on a broken zip. */
function zipIndex(b) {
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('no zip');
  const count = u16(b, e + 10); let p = u32(b, e + 16);
  const out = {};
  for (let n = 0; n < count && n < 200; n++) {
    if (p + 46 > b.length || u32(b, p) !== 0x02014b50) throw new Error('bad zip');
    const method = u16(b, p + 10), len = u32(b, p + 20), size = u32(b, p + 24), nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), lo = u32(b, p + 42);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
    if (lo + 30 > b.length || u32(b, lo) !== 0x04034b50) throw new Error('bad zip');
    const start = lo + 30 + u16(b, lo + 26) + u16(b, lo + 28);
    if (start + len > b.length) throw new Error('bad zip');
    out[name] = { method, size, start, len };
    p += 46 + nl + xl + cl;
  }
  return out;
}

async function unpack(b, part) {
  const raw = b.subarray(part.start, part.start + part.len);
  if (part.size > PART_MAX) throw new Error('too big');
  if (part.method === 0) return new TextDecoder().decode(raw);
  if (part.method !== 8) throw new Error('unknown packing');
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > PART_MAX) { try { await reader.cancel(); } catch { /* gone */ } throw new Error('too big'); }
    chunks.push(value);
  }
  const all = new Uint8Array(got); let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  return new TextDecoder().decode(all);
}

const unxml = (s) => s.replace(/&(lt|gt|quot|apos|amp|#(\d{1,7})|#x([0-9a-f]{1,6}));/gi, (m, n, d, h) => {
  if (d || h) { const c = d ? +d : parseInt(h, 16); return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : ''; }
  return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[n.toLowerCase()];
});
const textOf = (xml) => unxml((xml.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) || []).map((t) => t.replace(/^<t(?:\s[^>]*)?>|<\/t>$/g, '')).join(''));
const colIndex = (ref) => { let n = 0; for (const ch of ref) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

/** The cells of one sheet's XML as rows of text, columns in place. shared is the list of shared strings. */
function sheetRows(sheet, shared) {
  const rows = [];
  for (const row of sheet.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || []) {
    if (rows.length >= 500) break;
    const cells = [];
    for (const m of row.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]{1,3})\d+"/.exec(m[1]); if (!ref) continue;
      const col = colIndex(ref[1]); if (col > 20) continue;
      const type = (/\bt="(\w+)"/.exec(m[1]) || [])[1], body = m[2] || '';
      const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
      let val = '';
      if (type === 's') { const s = shared[+v]; val = s ? textOf(s) : ''; }
      else if (type === 'inlineStr') val = textOf(body);
      else if (v !== undefined) val = unxml(v);
      cells[col] = val.trim();
    }
    rows.push(Array.from(cells, (c) => (c === undefined ? '' : c)));
  }
  return rows;
}

/** The rows of the first sheet as lists of text, columns in place. */
export async function readXlsxRows(bytes) {
  const idx = zipIndex(bytes);
  const sheetName = Object.keys(idx).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new Error('no sheet');
  const shared = idx['xl/sharedStrings.xml'] ? (await unpack(bytes, idx['xl/sharedStrings.xml'])).match(/<si>[\s\S]*?<\/si>/g) || [] : [];
  return sheetRows(await unpack(bytes, idx[sheetName]), shared);
}

/** 1.9.47: every sheet of a workbook by its name (trimmed, one space, capitals): { 'CONTENT DEMOGRAPHICS': rows }. Up to 20 sheets.
 *  A sheet is read only when the workbook points at a real sheet part of the file, and when only (a list of names) is given, only those are unpacked. */
export async function readXlsxBook(bytes, only) {
  const idx = zipIndex(bytes);
  if (!idx['xl/workbook.xml'] || !idx['xl/_rels/workbook.xml.rels']) throw new Error('no book');
  const wb = await unpack(bytes, idx['xl/workbook.xml']), rels = await unpack(bytes, idx['xl/_rels/workbook.xml.rels']);
  const target = {};
  for (const m of rels.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1]), tg = /\bTarget="([^"]+)"/.exec(m[1]);
    if (id && tg) target[id[1]] = tg[1];
  }
  const shared = idx['xl/sharedStrings.xml'] ? (await unpack(bytes, idx['xl/sharedStrings.xml'])).match(/<si>[\s\S]*?<\/si>/g) || [] : [];
  const out = {};
  for (const m of wb.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    const name = /\bname="([^"]*)"/.exec(m[1]), rid = /\br:id="([^"]+)"/.exec(m[1]);
    const key = name && unxml(name[1]).trim().replace(/\s+/g, ' ').toUpperCase();
    if (Array.isArray(only) && !only.includes(key)) continue;
    if (Object.prototype.hasOwnProperty.call(out, key) || Object.keys(out).length >= 20) continue;   // the first sheet of a name counts
    const tg = rid && Object.prototype.hasOwnProperty.call(target, rid[1]) ? target[rid[1]] : null;
    const part = tg && (/^\/?(?:xl\/)?worksheets\/sheet\d+\.xml$/.exec(tg)) ? 'xl/' + tg.replace(/^\/?(?:xl\/)?/, '') : null;
    if (!name || !part || !idx[part]) continue;
    out[key] = sheetRows(await unpack(bytes, idx[part]), shared);
  }
  return out;
}

const FIELDS = {
  'impressions': 'impressions', 'members reached': 'members_reached', 'reactions': 'reactions', 'comments': 'comments', 'reposts': 'reposts',
  'saves': 'saves', 'sends on linkedin': 'sends', 'video views': 'video_views', 'profile viewers from this post': 'profile_views',
  'followers gained from this post': 'followers_gained', 'link engagements': 'link_clicks'
};
export const EXPORT_KEYS = ['impressions', 'members_reached', 'reactions', 'comments', 'reposts', 'saves', 'sends', 'video_views', 'watch_seconds', 'profile_views', 'followers_gained', 'link_clicks'];
const VIEWER_CATS = new Set(['location', 'seniority', 'company', 'industry', 'company size', 'job title', 'function']);

function wholeNumber(s) {
  const t = String(s || '').replace(/,/g, '').trim();
  if (!/^\d{1,10}$/.test(t)) return null;
  const n = Number(t); return n <= NUM_MAX ? n : null;
}
function seconds(s) {
  const t = String(s || '').trim().toLowerCase();
  const m = /^(?:(\d{1,6})h)?\s*(?:(\d{1,6})m)?\s*(?:(\d{1,6})s)?$/.exec(t);
  if (!t || !m || !(m[1] || m[2] || m[3])) return null;
  const n = (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0));
  return n <= NUM_MAX ? n : null;
}
function usDate(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim()); if (!m) return null;
  const d = m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
  const t = new Date(d + 'T12:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === d ? d : null;
}
function clock(s) {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(String(s || '').trim()); if (!m) return null;
  let h = +m[1]; const mi = +m[2], ap = (m[3] || '').toUpperCase();
  if (mi > 59 || (ap && (h < 1 || h > 12)) || (!ap && h > 23)) return null;
  if (ap === 'PM' && h < 12) h += 12; if (ap === 'AM' && h === 12) h = 0;
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
}

/** The rows of an export into { url, date, time, numbers, viewers }, or { err }. */
export function readLiExport(rows) {
  if (!Array.isArray(rows)) return { err: NOT_EXPORT };
  const numbers = Object.fromEntries(EXPORT_KEYS.map((k) => [k, null]));
  let url = null, date = null, time = null, sawUrl = false, sawNumber = false, inViewers = false;
  const viewers = [];
  for (const r of rows) {
    const a = String((r && r[0]) || '').trim(), key = a.toLowerCase(), b = r && r[1], c = r && r[2];
    if (key === 'post url') { sawUrl = true; url = isLinkedInUrl(String(b || '').trim()) ? String(b).trim() : null; continue; }
    if (key === 'post date') { date = usDate(b); continue; }
    if (key === 'post publish time') { time = clock(b); continue; }
    if (key === 'category') { inViewers = true; continue; }
    if (inViewers) {
      if (VIEWER_CATS.has(key) && viewers.length < 40) {
        const pct = /^(\d{1,3})%$/.exec(String(c || '').trim());
        if (pct && +pct[1] <= 100) viewers.push({ cat: a.slice(0, 40), value: String(b || '').slice(0, 80), pct: +pct[1] });
      }
      continue;
    }
    if (key === 'watch time') { numbers.watch_seconds = seconds(b); sawNumber = true; continue; }
    if (Object.prototype.hasOwnProperty.call(FIELDS, key)) { numbers[FIELDS[key]] = wholeNumber(b); sawNumber = true; }
  }
  if (!sawUrl) return { err: NOT_EXPORT };
  if (!url || !postIdsOf(url).length) return { err: 'The post link in this file is not a LinkedIn post link.' };
  if (!sawNumber) return { err: 'This file has no numbers in it.' };
  return { url, date, time, numbers, viewers };
}

/** Bytes of an uploaded file into { v } or { err }. */
export async function parseLiFile(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 22) return { err: NOT_EXPORT };
  if (bytes.length > FILE_MAX) return { err: 'This file is too big for a post analytics export.' };
  let rows;
  try { rows = await readXlsxRows(bytes); } catch (e) { return { err: String(e && e.message) === 'too big' ? 'This file is too big for a post analytics export.' : NOT_EXPORT }; }
  const x = readLiExport(rows);
  return x.err ? { err: x.err } : { v: x };
}

/** The long numbers that name a LinkedIn post (share, ugcPost or activity id). */
export function postIdsOf(u) {
  if (typeof u !== 'string') return [];
  return [...new Set((u.match(/(?:urn:li:(?:share|ugcPost|activity):|[-_](?:ugcPost|activity|share)-|activity-)(\d{15,22})/gi) || []).map((m) => m.match(/\d{15,22}$/)[0]))];
}
/** Does the file's post link name the same post as any of the links we have for it? */
export function sameLinkedInPost(ours, theirs) {
  const want = new Set(postIdsOf(theirs));
  if (!want.size) return false;
  return (Array.isArray(ours) ? ours : []).some((u) => postIdsOf(u).some((x) => want.has(x)));
}

/** "2026-11-27" and "20:15" in a time zone into an ISO moment. No time means noon there. Bad input gives null. */
export function zonedToUtc(date, time, tz) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || '')); if (!d) return null;
  const t = time == null || time === '' ? ['12', '00'] : (/^(\d{2}):(\d{2})$/.exec(String(time)) || []).slice(1);
  if (t.length !== 2 || +t[0] > 23 || +t[1] > 59) return null;
  const guess = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[0], +t[1]);
  if (new Date(guess).toISOString().slice(0, 10) !== date) return null;
  const offset = (at) => {
    let p; try { p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz || 'UTC', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(at)).map((x) => [x.type, x.value])); } catch { return null; }
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - at;
  };
  const o1 = offset(guess); if (o1 === null) return null;
  const o2 = offset(guess - o1);
  return new Date(guess - o2).toISOString();
}
