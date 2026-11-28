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
