// Post numbers and team numbers (1.9.0). Pure functions, unit tested. Numbers are typed in by a founder from LinkedIn, never scraped.
import { isRealDate, addDays } from './validate.js';

export const STAT_KEYS = ['impressions', 'reactions', 'comments', 'reposts', 'saves', 'profile_views', 'dms'];   // 1.9.7: saves
const LABEL = { impressions: 'impressions', reactions: 'reactions', comments: 'comments', reposts: 'reposts', saves: 'saves', profile_views: 'profile views', dms: 'DMs' };
const MAX = 1e9;

/** One number: absent, null or blank -> null; a whole number from 0 to a billion (or the same written in digits) -> that number; anything else -> error. */
function one(v) {
  if (v === undefined || v === null || v === '') return { v: null };
  if (typeof v === 'string') {
    const s = v.trim();
    if (s === '') return { v: null };
    if (!/^\d{1,10}$/.test(s)) return { err: true };
    v = Number(s);
  }
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX) return { err: true };
  return { v };
}

export function cleanStats(b) {
  const out = {};
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'Enter at least one number.' };
  for (const k of STAT_KEYS) {
    const r = one(Object.prototype.hasOwnProperty.call(b, k) ? b[k] : undefined);
    if (r.err) return { err: 'Bad ' + LABEL[k] + '. Use a whole number.' };
    out[k] = r.v;
  }
  if (STAT_KEYS.every((k) => out[k] === null)) return { err: 'Enter at least one number.' };
  return { v: out };
}

export function statTotals(list) {
  const t = { posts: 0 };
  for (const k of STAT_KEYS) t[k] = 0;
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || typeof r !== 'object') continue;
    let any = false;
    for (const k of STAT_KEYS) if (Number.isFinite(r[k])) { t[k] += r[k]; any = true; }
    if (any) t.posts++;
  }
  const eng = t.reactions + t.comments + t.reposts;
  t.engagement_rate = t.impressions > 0 ? Math.round((eng / t.impressions) * 1000) / 10 : null;
  return t;
}

/** Watchlist comments per founder: today, and the 7 days ending today. */
export function teamToday({ comments, owners, today, target }) {
  const from = addDays(today, -6);
  const by = {};
  for (const o of owners) by[o] = { today: 0, last7: 0 };
  let today_total = 0;
  for (const c of Array.isArray(comments) ? comments : []) {
    if (!c || !Object.prototype.hasOwnProperty.call(by, c.by) || !isRealDate(c.day)) continue;
    if (c.day > today || c.day < from) continue;
    by[c.by].last7++;
    if (c.day === today) { by[c.by].today++; today_total++; }
  }
  return { target, by, today_total };
}

// ---------- 1.9.8: the takeaway after the numbers, and what worked by post type ----------
import { TYPE_LABEL, newType, POST_TYPES } from './delivery.js';
export const VERDICTS = ['hit', 'ok', 'miss'];
/** { verdict, note } from the poster: Hit, OK or Miss, and what to do next. Absent or empty clears it. */
export function cleanTakeaway(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'Nothing to save.' };
  const v = b.verdict === undefined || b.verdict === null || b.verdict === '' ? null : b.verdict;
  if (v !== null && !VERDICTS.includes(v)) return { err: 'Pick Hit, OK or Miss.' };
  const n = b.note === undefined || b.note === null ? '' : b.note;
  if (typeof n !== 'string') return { err: 'The note must be text.' };
  const note = n.trim();
  if (note.length > 500) return { err: 'Keep the note to 500 characters.' };
  return { v: { verdict: v, note: note || null } };
}
const avg = (sum, n) => (n ? Math.round(sum / n) : null);
/** One row per post type that has posts: averages over the posts that have numbers, best engagement first. */
export function typeResults(posts) {
  const by = new Map();
  for (const p of Array.isArray(posts) ? posts : []) {
    if (!p || typeof p !== 'object') continue;
    const k = newType(p.post_type);
    if (!by.has(k)) by.set(k, { type: k, label: TYPE_LABEL[k], posts: 0, with_numbers: 0, hits: 0, oks: 0, misses: 0, s: { impressions: 0, reactions: 0, comments: 0, reposts: 0, saves: 0 } });
    const r = by.get(k); r.posts++;
    if (p.verdict === 'hit') r.hits++; else if (p.verdict === 'ok') r.oks++; else if (p.verdict === 'miss') r.misses++;
    if (!Number.isFinite(p.impressions)) continue;
    r.with_numbers++;
    for (const f of Object.keys(r.s)) if (Number.isFinite(p[f])) r.s[f] += p[f];
  }
  const out = [...by.values()].map((r) => {
    const n = r.with_numbers, s = r.s;
    return { type: r.type, label: r.label, posts: r.posts, with_numbers: n, hits: r.hits, oks: r.oks, misses: r.misses,
      avg_impressions: avg(s.impressions, n), avg_reactions: avg(s.reactions, n), avg_comments: avg(s.comments, n), avg_saves: avg(s.saves, n),
      engagement_rate: n && s.impressions > 0 ? Math.round(((s.reactions + s.comments + s.reposts) / s.impressions) * 1000) / 10 : null };
  });
  out.sort((a, b) => (b.engagement_rate ?? -1) - (a.engagement_rate ?? -1) || (b.avg_impressions ?? -1) - (a.avg_impressions ?? -1) || POST_TYPES.indexOf(a.type) - POST_TYPES.indexOf(b.type));
  return out;
}
