// Analytics (1.8.1). Pure functions: rows in, plain numbers out. No database, no Worker APIs, so it is unit tested.
// The Worker reads the live tables and hands the rows to computeAnalytics. Every figure is a count or a percent of real rows.
import { isRealDate, addDays, daysBetween } from './validate.js';
import { POST_STATUS, INBOX_KINDS } from './delivery.js';

export const FOUNDERS = ['Tabish', 'Ali', 'Mehak'];
const STAGE_KEYS = ['sent', 'accepted', 'comment', 'dm', 'guide', 'audit', 'booked'];     // 'pitched' is an old stage and counts as 'audit'
const KNOWN_STAGES = new Set([...STAGE_KEYS, 'pitched', 'away']);
const LEVEL = { comment: 0, dm: 1, guide: 2, audit: 3, pitched: 3, booked: 4 };           // how far along the funnel
const FUNNEL = [['comment', 'First comment'], ['dm', 'DM sent'], ['guide', 'Guide sent'], ['audit', 'Audit'], ['booked', 'Call booked']];
const CLIENT_STAGES = ['onboarding', 'pilot', 'active', 'review', 'ended'];
const AWAY_REASONS = ['no reply', 'not ICP', 'no budget', 'timing', 'other'];
const WEEKS = 8;

const rows = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object') : []);
export const pct = (n, d) => (d > 0 ? Math.round((n / d) * 100) : null);
const r1 = (x) => Math.round(x * 10) / 10;
const norm = (s) => (stageOf(s) === 'pitched' ? 'audit' : stageOf(s));
const stageOf = (s) => (typeof s === 'string' && KNOWN_STAGES.has(s) ? s : null);

function ms(s) {
  if (typeof s !== 'string' || !s) return null;
  const t = Date.parse(s.length === 10 ? s + 'T00:00:00Z' : /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z');
  return Number.isFinite(t) ? t : null;
}
const dayOf = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) && isRealDate(s.slice(0, 10)) ? s.slice(0, 10) : null);

export function mondayOf(d) {
  const dow = (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;   // Monday = 0
  return addDays(d, -dow);
}

/** "dm to guide" or "accepted to away (no reply)" -> ['dm', 'guide']. Anything else -> null. */
function parseMove(detail) {
  const m = /^(\w+) to (\w+)/.exec(typeof detail === 'string' ? detail : '');
  if (!m) return null;
  const a = stageOf(m[1]), b = stageOf(m[2]);
  return a && b ? [a, b] : null;
}
function moves(lead, events) {
  const out = [];
  for (const e of events) {
    if (!e || e.lead_id !== lead.id || e.kind !== 'stage') continue;
    const mv = parseMove(e.detail), t = ms(e.at);
    if (mv && t != null) out.push({ from: mv[0], to: mv[1], t });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Whole days a lead spent in each stage it has left, plus the stretch it is in now. */
export function stageDurations(lead, events, today) {
  const t0 = ms(lead.created_at);
  if (t0 == null) return { closed: [], open: null };
  const mv = moves(lead, events);
  let stage = mv.length ? mv[0].from : stageOf(lead.stage), since = t0;
  const closed = [];
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  for (const m of mv) {
    if (stage) closed.push({ stage, days: Math.max(0, daysBetween(iso(m.t), iso(since))) });
    stage = m.to; since = m.t;
  }
  const cur = stageOf(lead.stage);
  const open = cur && cur !== 'away' ? { stage: cur, days: Math.max(0, daysBetween(today, iso(since))) } : null;
  return { closed, open };
}

function reachedLevel(lead, events) {
  let lv = LEVEL[lead.stage] ?? -1;
  for (const m of moves(lead, events)) lv = Math.max(lv, LEVEL[m.from] ?? -1, LEVEL[m.to] ?? -1);
  return lv;
}
function everAccepted(lead, events) {
  if (lead.accepted_at) return true;
  if (lead.stage && lead.stage !== 'sent' && lead.stage !== 'away' && stageOf(lead.stage)) return true;
  return moves(lead, events).some((m) => m.to === 'accepted' || m.from === 'accepted' || (LEVEL[m.to] ?? -1) >= 0);
}

export function computeAnalytics(input = {}) {
  const today = isRealDate(input.today) ? input.today : new Date().toISOString().slice(0, 10);
  const owner = FOUNDERS.includes(input.owner) ? input.owner : 'All';
  const mine = (o) => owner === 'All' || o === owner;
  const mineShared = (o) => owner === 'All' || o === owner || o === 'Everyone' || o == null;

  const leads = rows(input.leads).filter((l) => mine(l.owner));
  const ids = new Set(leads.map((l) => l.id));
  const lev = rows(input.leadEvents).filter((e) => ids.has(e.lead_id));
  const tasks = rows(input.tasks).filter((t) => owner === 'All' || t.owner === owner || t.owner === 'Everyone');
  const clients = rows(input.clients).filter((c) => mine(c.owner));
  const events = rows(input.events).filter((e) => mineShared(e.owner));
  const posts = rows(input.posts).filter((p) => mine(p.owner));
  const inbox = rows(input.inbox).filter((i) => mine(i.created_by));
  const audits = rows(input.audits).filter((a) => mine(a.created_by));
  const templates = rows(input.templates).filter((t) => owner === 'All' || t.owner === owner || t.owner === 'Both');
  const stageOfLead = new Map(rows(input.leads).map((l) => [l.id, l.stage]));   // every lead, whoever owns it

  // ----- leads
  const isOpen = (l) => l.stage !== 'away' && l.stage !== 'booked';
  const by_stage = Object.fromEntries([...STAGE_KEYS, 'away'].map((k) => [k, 0]));
  const away_reasons = {};
  const reached = FUNNEL.map(() => 0);
  const sums = Object.fromEntries(STAGE_KEYS.map((k) => [k, { n: 0, d: 0 }]));
  let sent_total = 0, accepted_total = 0;
  for (const l of leads) {
    const st = norm(l.stage);
    if (st) by_stage[st]++;
    if (l.stage === 'away') { const r = AWAY_REASONS.includes(l.away_reason) ? l.away_reason : 'other'; away_reasons[r] = (away_reasons[r] || 0) + 1; }
    const lv = reachedLevel(l, lev);
    for (let i = 0; i < FUNNEL.length; i++) if (lv >= i) reached[i]++;
    if (l.sent_at) { sent_total++; if (everAccepted(l, lev)) accepted_total++; }
    const d = stageDurations(l, lev, today);
    for (const c of d.closed) { const k = c.stage === 'pitched' ? 'audit' : c.stage; if (sums[k]) { sums[k].n++; sums[k].d += c.days; } }
  }
  const funnel = [{ stage: 'added', label: 'Added', reached: leads.length, pct_of_prev: null }];
  FUNNEL.forEach(([k, label], i) => funnel.push({ stage: k, label, reached: reached[i], pct_of_prev: pct(reached[i], i === 0 ? leads.length : reached[i - 1]) }));
  const booked = by_stage.booked;
  const open = leads.filter(isOpen).length;

  // ----- tasks
  const tBy = Object.fromEntries(FOUNDERS.map((o) => [o, { open: 0, done: 0, late: 0 }]));
  const t = { open: 0, done: 0, late: 0, blocked: 0, done_7d: 0, done_30d: 0 };
  let withDue = 0, onTime = 0;
  const d7 = addDays(today, -7), d30 = addDays(today, -30);
  for (const k of tasks) {
    const done = k.status === 'done', due = isRealDate(k.due) ? k.due : null;
    const late = !done && due && due < today;
    if (done) {
      t.done++;
      const dd = dayOf(k.done_at);
      if (dd && dd >= d7) t.done_7d++;
      if (dd && dd >= d30) t.done_30d++;
      if (due && dd) { withDue++; if (dd <= due) onTime++; }
    } else { t.open++; if (k.status === 'blocked') t.blocked++; if (late) t.late++; }
    if (typeof k.owner === 'string' && (FOUNDERS.includes(k.owner) || k.owner === 'Everyone')) {
      const b = tBy[k.owner] || (tBy[k.owner] = { open: 0, done: 0, late: 0 });
      if (done) b.done++; else { b.open++; if (late) b.late++; }
    }
  }

  // ----- follow-ups (open leads by next date)
  const fBy = Object.fromEntries(FOUNDERS.map((o) => [o, { overdue: 0, due_today: 0, next_7: 0 }]));
  const f = { overdue: 0, due_today: 0, next_7: 0, no_date: 0 };
  const in7 = addDays(today, 7);
  for (const l of leads) {
    if (!isOpen(l)) continue;
    const dd = isRealDate(l.next_due) ? l.next_due : null;
    const key = !dd ? 'no_date' : dd < today ? 'overdue' : dd === today ? 'due_today' : dd <= in7 ? 'next_7' : null;
    if (!key) continue;
    f[key]++;
    if (key !== 'no_date' && fBy[l.owner]) fBy[l.owner][key]++;
  }

  // ----- calendar load: the next eight weeks, every kind of date counted once
  const start = mondayOf(today), end = addDays(start, WEEKS * 7);
  const weeks = Array.from({ length: WEEKS }, (_, i) => ({ start: addDays(start, i * 7), count: 0 }));
  const bump = (d) => { if (isRealDate(d) && d >= start && d < end) weeks[Math.floor(daysBetween(d, start) / 7)].count++; };
  events.forEach((e) => bump(e.date));
  leads.filter(isOpen).forEach((l) => bump(l.next_due));
  tasks.filter((k) => k.status !== 'done').forEach((k) => bump(k.due));
  clients.filter((c) => c.stage !== 'ended').forEach((c) => { bump(c.next_checkin); bump(c.pilot_end); });
  posts.filter((p) => p.status !== 'published').forEach((p) => bump(p.scheduled_date));

  // ----- clients
  const cStage = Object.fromEntries(CLIENT_STAGES.map((k) => [k, 0]));
  clients.forEach((c) => { if (c.stage in cStage) cStage[c.stage]++; });

  // ----- delivery: posts, inbox, audits, templates
  const pBy = Object.fromEntries(POST_STATUS.map((k) => [k, 0]));
  const p = { total: posts.length, late: 0, due_7d: 0, published_30d: 0, unscheduled: 0 };
  for (const x of posts) {
    if (x.status in pBy) pBy[x.status]++;
    const pub = x.status === 'published', dd = isRealDate(x.scheduled_date) ? x.scheduled_date : null;
    if (pub) { const pd = dayOf(x.published_at); if (pd && pd >= d30) p.published_30d++; continue; }
    if (!dd) p.unscheduled++; else if (dd < today) p.late++; else if (dd <= in7) p.due_7d++;
  }
  const iBy = Object.fromEntries(INBOX_KINDS.map((k) => [k, 0]));
  const i = { total: inbox.length, unread: 0, last_7d: 0 };
  for (const x of inbox) {
    if (x.kind in iBy) iBy[x.kind]++;
    if (!x.read) i.unread++;
    const id = dayOf(x.created_at); if (id && id >= d7) i.last_7d++;
  }
  const au = { total: audits.length, logged: 0, last_30d: 0, booked_after: 0 };
  for (const x of audits) {
    if (x.logged) au.logged++;
    const ad = dayOf(x.created_at); if (ad && ad >= d30) au.last_30d++;
    if (stageOfLead.get(x.lead_id) === 'booked') au.booked_after++;
  }
  const in14 = addDays(today, 14);
  const live = clients.filter((c) => c.stage !== 'ended');

  return {
    owner, today,
    empty: leads.length + tasks.length + events.length + clients.length + posts.length + inbox.length + audits.length + templates.length === 0,
    leads: {
      total: leads.length, open, booked, away: by_stage.away, by_stage, away_reasons, funnel,
      sent_total, accepted_total, accept_rate: pct(accepted_total, sent_total), booked_rate: pct(booked, leads.length),
      days_in_stage: Object.fromEntries(STAGE_KEYS.map((k) => [k, sums[k].n ? r1(sums[k].d / sums[k].n) : null]))
    },
    tasks: { ...t, on_time_rate: pct(onTime, withDue), by_owner: tBy },
    followups: { ...f, by_owner: fBy },
    calendar: { weeks },
    clients: {
      total: clients.length, active: live.length, by_stage: cStage,
      overdue_checkin: live.filter((c) => isRealDate(c.next_checkin) && c.next_checkin < today).length,
      pilot_ending_14d: live.filter((c) => isRealDate(c.pilot_end) && c.pilot_end >= today && c.pilot_end <= in14).length
    },
    posts: { ...p, by_status: pBy },
    inbox: { ...i, by_kind: iBy },
    audits: { ...au, booked_rate: pct(au.booked_after, au.total) },
    templates: { total: templates.length, approved: templates.filter((t) => t.status === 'approved').length, draft: templates.filter((t) => t.status !== 'approved').length }
  };
}

// ---------- 1.9.45: the same numbers by time ----------
// For each of 7, 30 and 90 days: this time, the same length of time straight before it, how many events are behind it,
// and a small chart. Every figure is counted from the date the thing happened. Rows in, plain numbers out, no database.
export const PERIOD_RANGES = [7, 30, 90];
export const PERIOD_BUCKETS = { 7: 7, 30: 10, 90: 12 };
const KINDS = { sent: 'count', acc: 'rate', dm: 'count', call: 'count', imp: 'sum', eng: 'rate', pub: 'count', best: 'max', ont: 'rate', cm: 'count' };
const nn = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** The first day a lead moved up to this funnel level or beyond, from its stage moves. */
function firstDay(lead, events, test) {
  for (const m of moves(lead, events)) if (test(m)) return new Date(m.t).toISOString().slice(0, 10);
  return null;
}

function agg(evs, kind, from, to) {
  let a = 0, b = 0, n = 0, mx = null;
  for (const e of evs) {
    if (e.day < from || e.day > to) continue;
    a += e.a; b += e.b || 0; n += e.w || 1;
    if (mx == null || e.a > mx) mx = e.a;
  }
  if (kind === 'rate') return { v: b > 0 ? r1((a / b) * 100) : null, n };
  if (kind === 'max') return { v: mx, n };
  return { v: a, n };
}

function metricsFor(ev, today, days, withSeries) {
  const from = addDays(today, -(days - 1)), pto = addDays(today, -days), pfrom = addDays(today, -(2 * days - 1)), nb = PERIOD_BUCKETS[days];
  const out = {};
  for (const k of Object.keys(KINDS)) {
    const kind = KINDS[k], cur = agg(ev[k], kind, from, today), prev = agg(ev[k], kind, pfrom, pto);
    const m = { v: cur.v, p: prev.v, n: cur.n + prev.n };
    if (withSeries) {
      const buckets = Array.from({ length: nb }, () => []);
      for (const e of ev[k]) if (e.day >= from && e.day <= today) buckets[Math.min(nb - 1, Math.floor((daysBetween(e.day, from) * nb) / days))].push(e);
      m.s = buckets.map((bs) => agg(bs, kind, '0000-00-00', '9999-99-99').v);
    }
    out[k] = m;
  }
  return out;
}

/** input: { today, owner, leads, leadEvents, tasks, posts: [{ okey, published_at, has_numbers, impressions, reactions, comments, reposts }], comments: [{ day, by, n? }] } */
export function computePeriods(input) {
  const inp = input && typeof input === 'object' ? input : {};
  const today = isRealDate(inp.today) ? inp.today : new Date().toISOString().slice(0, 10);
  const owner = FOUNDERS.includes(inp.owner) ? inp.owner : 'All';
  const build = (who) => {
    const mine = (o) => who === 'All' || o === who;
    const leads = rows(inp.leads).filter((l) => mine(l.owner));
    const ids = new Set(leads.map((l) => l.id));
    const lev = rows(inp.leadEvents).filter((e) => ids.has(e.lead_id));
    const ev = Object.fromEntries(Object.keys(KINDS).map((k) => [k, []]));
    for (const l of leads) {
      const sd = dayOf(l.sent_at);
      if (sd) { ev.sent.push({ day: sd, a: 1 }); ev.acc.push({ day: sd, a: everAccepted(l, lev) ? 1 : 0, b: 1 }); }
      const dm = firstDay(l, lev, (m) => (LEVEL[m.to] ?? -1) >= 1), bk = firstDay(l, lev, (m) => m.to === 'booked');
      if (dm) ev.dm.push({ day: dm, a: 1 });
      if (bk) ev.call.push({ day: bk, a: 1 });
    }
    for (const x of rows(inp.posts)) {
      if (!mine(x.okey)) continue;
      const d = dayOf(x.published_at); if (!d) continue;
      ev.pub.push({ day: d, a: 1 });
      const imp = nn(x.impressions);
      if (x.has_numbers && imp != null) {
        ev.imp.push({ day: d, a: imp }); ev.best.push({ day: d, a: imp });
        ev.eng.push({ day: d, a: (nn(x.reactions) || 0) + (nn(x.comments) || 0) + (nn(x.reposts) || 0), b: imp });
      }
    }
    for (const k of rows(inp.tasks)) {
      if (!(who === 'All' || k.owner === who || k.owner === 'Everyone') || k.status !== 'done') continue;
      const dd = dayOf(k.done_at), due = isRealDate(k.due) ? k.due : null;
      if (dd && due) ev.ont.push({ day: dd, a: dd <= due ? 1 : 0, b: 1 });
    }
    for (const c of rows(inp.comments)) {   // one row per comment, or one row per day and person with a count n (1.9.46, much smaller)
      const d = isRealDate(c.day) ? c.day : null, w = Number.isInteger(c.n) && c.n >= 1 && c.n <= 100000 ? c.n : 1;
      if (d && mine(c.by)) ev.cm.push({ day: d, a: w, w });
    }
    return ev;
  };
  const ranges = (who, series) => { const ev = build(who); return Object.fromEntries(PERIOD_RANGES.map((d) => [String(d), metricsFor(ev, today, d, series)])); };
  const out = { owner, today, ranges: ranges(owner, true) };
  if (owner === 'All') out.by = Object.fromEntries(FOUNDERS.map((o) => [o, ranges(o, false)]));
  return out;
}
