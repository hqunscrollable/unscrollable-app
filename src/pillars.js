// 1.9.30 Content pillars: the 3 to 5 things a person or a client posts about. Founders only, the client never sees them.
// Pure, unit tested (test/unit/pillars.test.mjs).

export const PILLAR_COLORS = ['#4A5BD6', '#0F9D8A', '#D9822B', '#C2417A', '#7A52C7', '#2F8F46', '#C4473A', '#2E7FA8'];
export const MAX_PILLARS = 5;
export const MIN_PILLARS = 3;
export const MIN_FOR_BEST = 3;   // live posts with numbers, before a pillar can be called best
const NAME_MAX = 40, COVERS_MAX = 140;

const oneLine = (s) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Reads name, covers and colour from a request body. partial: only what is sent is checked (a change). */
export function cleanPillar(b, { partial = false } = {}) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'Bad request.' };
  const v = {}, has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  if (!partial || has('name')) {
    if (typeof b.name !== 'string' || b.name.length > 500) return { err: 'Give the pillar a name.' };
    const n = oneLine(b.name);
    if (!n) return { err: 'Give the pillar a name.' };
    if (n.length > NAME_MAX) return { err: 'Keep the name under ' + NAME_MAX + ' letters.' };
    v.name = n;
  }
  if (!partial || has('covers')) {
    const c = b.covers === undefined || b.covers === null ? '' : b.covers;
    if (typeof c !== 'string' || c.length > 1000) return { err: 'Bad line.' };
    const line = oneLine(c);
    if (line.length > COVERS_MAX) return { err: 'Keep the line under ' + COVERS_MAX + ' letters.' };
    v.covers = line;
  }
  if (!partial || has('color')) {
    if (typeof b.color !== 'string' || !PILLAR_COLORS.includes(b.color)) return { err: 'Pick one of the colours.' };
    v.color = b.color;
  }
  if (!Object.keys(v).length) return { err: 'Nothing to change.' };
  return { v };
}

/** 'f:Ali' (one of us) or 'c:<client id>'. Anything else is null. */
export function parseWho(s, founders) {
  if (typeof s !== 'string' || s.length > 60) return null;
  if (s.startsWith('f:') && founders.includes(s.slice(2))) return { key: s, founder: s.slice(2), clientId: null };
  if (/^c:[A-Za-z0-9_]{1,50}$/.test(s)) return { key: s, founder: null, clientId: s.slice(2) };
  return null;
}
/** Whose post it is, in the same shape. */
export const ownerKeyOf = (p) => (p && p.client_id ? 'c:' + p.client_id : p && p.for_founder ? 'f:' + p.for_founder : null);

/** Reads b.pillar_id from a request body, like fldStage. */
export function fldPillar(b) {
  if (!b || typeof b !== 'object' || !Object.prototype.hasOwnProperty.call(b, 'pillar_id')) return { has: false };
  const v = b.pillar_id;
  if (v === null || v === '') return { has: true, v: null };
  if (typeof v !== 'string' || !/^pl_[A-Za-z0-9]{1,40}$/.test(v)) return { err: 'Bad pillar.' };
  return { has: true, v };
}

const iso = (d) => d.toISOString().slice(0, 10);
export function weekRange(date) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const from = iso(d);
  d.setUTCDate(d.getUTCDate() + 6);
  return { from, to: iso(d) };
}
export function monthRange(date) {
  const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7));
  return { from: date.slice(0, 7) + '-01', to: iso(new Date(Date.UTC(y, m, 0, 12))) };
}

/** How many posts sit in each pillar between two days. posts: [{ pillar_id, day }]. */
export function mixOf(posts, ids, from, to) {
  const counts = Object.fromEntries(ids.map((i) => [i, 0]));
  let total = 0, none = 0;
  for (const p of posts) {
    if (!p.day || p.day < from || p.day > to) continue;
    total++;
    if (ids.includes(p.pillar_id)) counts[p.pillar_id]++; else none++;
  }
  return { from, to, total, counts, none };
}

/**
 * One row per pillar: averages over its live posts that have numbers. Engagement is reactions, comments and reposts out
 * of impressions, the same sum Analytics uses. "Best" needs MIN_FOR_BEST posts and another pillar with as many to beat.
 */
export function performanceOf(posts, ids) {
  const rows = ids.map((id) => {
    const live = posts.filter((p) => p.pillar_id === id && p.status === 'published');
    const num = live.filter((p) => Number.isFinite(p.impressions));
    const sum = (k) => num.reduce((a, p) => a + (p[k] || 0), 0);
    const imp = sum('impressions'), n = num.length;
    return {
      id, live: live.length, with_numbers: n,
      avg_impressions: n ? Math.round(imp / n) : null,
      avg_comments: n ? Math.round((sum('comments') / n) * 10) / 10 : null,
      engagement_rate: n && imp > 0 ? Math.round(((sum('reactions') + sum('comments') + sum('reposts')) / imp) * 1000) / 10 : null,
      few: n < MIN_FOR_BEST, best: false
    };
  });
  rows.sort((a, b) => Number(a.few) - Number(b.few) || (b.engagement_rate ?? -1) - (a.engagement_rate ?? -1) || b.with_numbers - a.with_numbers);
  const ranked = rows.filter((r) => !r.few && r.engagement_rate !== null);
  if (ranked.length > 1 && ranked[0].engagement_rate > ranked[1].engagement_rate) ranked[0].best = true;
  return rows;
}
