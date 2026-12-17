// The client door (1.9.0). Pure functions, unit tested.
// doorView turns the live rows into what one client may see. It filters by client again, so a wrong query upstream still cannot show another client's work.
import { isRealDate } from './validate.js';
import { STAT_KEYS, statTotals } from './stats.js';

export const isDoorToken = (t) => typeof t === 'string' && /^cd_[0-9a-f]{64}$/.test(t);

// 1.9.43: a link for ONE approval item, so a client who is not signed in on her phone can still open it. It is a door row with an item_id.
// It opens that item (read, comment, approve) and nothing else. It lasts 14 days. The secret sits after the # so it is never in a page address.
export const ITEM_LINK_DAYS = 14, ITEM_LINKS_LIVE = 10;
export const itemDoorUrl = (origin, token, itemId) => String(origin) + '/app/c/#' + token + '.' + itemId;
export function parseItemDoor(h) {
  const m = typeof h === 'string' ? /^(cd_[0-9a-f]{64})\.(ci_[0-9a-f]{12})$/.exec(h) : null;
  return m ? { token: m[1], item: m[2] } : null;
}
export const itemLinkExpiry = (nowMs) => new Date(nowMs + ITEM_LINK_DAYS * 864e5).toISOString();
/** Can an item link already made be shown again (so a message sent earlier keeps the same link)? Only with a sealed copy and more than a day left. */
export function itemLinkReusable({ door, nowMs }) {
  if (!door || !door.item_id || door.revoked || !door.token_enc) return false;
  const end = Date.parse(door.expires_at || '');
  return Number.isFinite(end) && end - nowMs > 864e5;
}
/** May this door row serve this request? itemId is set only by the three item pages (read, file, answer). */
export function itemDoorOpen({ door, itemId, nowMs }) {
  if (!door) return false;
  if (!door.item_id) return true;   // her whole-space link (and any row from before 1.9.43)
  if (door.revoked || !itemId || door.item_id !== itemId) return false;
  const end = Date.parse(door.expires_at || '');
  return Number.isFinite(end) && end > nowMs;
}

/** Link tokens must never reach a log line. */
export const redactPath = (p) => String(p == null ? '' : p).replace(/\b(pl|cd)_[0-9a-f]{64}\b/g, '$1_[hidden]');

export function postLabel(body) {
  const line = String(body == null ? '' : body).split('\n').map((s) => s.trim()).find((s) => s) || '';
  if (!line) return 'Untitled post';
  return line.length > 80 ? line.slice(0, 77) + '...' : line;
}
export const refOf = (n) => 'PO-' + String(Number.isInteger(n) ? n : 0).padStart(4, '0');

export function numbersOf(s) {
  if (!s) return null;
  const o = {};
  for (const k of STAT_KEYS) o[k] = Number.isFinite(s[k]) ? s[k] : null;
  return o;
}

export function doorView({ client, posts, stats, events, today }) {
  const mine = (Array.isArray(posts) ? posts : []).filter((p) => p && p.client_id === client.id);
  const ids = new Set(mine.map((p) => p.id));
  const st = new Map((Array.isArray(stats) ? stats : []).filter((s) => s && ids.has(s.post_id)).map((s) => [s.post_id, s]));
  const base = (p) => ({ id: p.id, ref: refOf(p.ref_no), label: postLabel(p.body) });
  const dated = (a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : 0;

  const waiting = mine.filter((p) => p.status === 'review').map((p) => ({ ...base(p), draft: p.version, date: p.scheduled_date || null }));
  const coming = mine.filter((p) => p.status === 'approved' || p.status === 'scheduled')
    .map((p) => ({ ...base(p), status: p.status, date: p.scheduled_date || null, time: p.post_time || null, tz: p.tz || null })).sort(dated);
  const live = mine.filter((p) => p.status === 'published')
    .sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')))
    .map((p) => ({ ...base(p), published_at: p.published_at || null, url: p.url || null, numbers: numbersOf(st.get(p.id)) }));

  // 1.9.13: a draft we are still writing never shows its words; her own idea (her Draft 1) shows as hers.
  // 1.9.14: the same rule now applies to the With us list, not only the calendar.
  const calLabel = (p) => p.status === 'draft' || p.status === 'feedback' ? (p.suggested && p.version === 1 ? 'Your idea, we are on it: ' + postLabel(p.body) : 'Being written') : postLabel(p.body);
  const with_us = mine.filter((p) => p.status === 'draft' || p.status === 'feedback').map((p) => ({ ...base(p), label: calLabel(p), status: p.status }));
  const cal = [];
  for (const p of mine) if (p.status !== 'published' && isRealDate(p.scheduled_date) && p.scheduled_date >= today) cal.push({ date: p.scheduled_date, time: p.post_time || null, kind: 'post', label: calLabel(p), id: p.id });
  for (const e of Array.isArray(events) ? events : []) if (e && e.client_id === client.id && e.visible_to_client && isRealDate(e.date) && e.date >= today) cal.push({ date: e.date, time: e.start_time || null, kind: e.kind === 'call' || e.kind === 'meeting' ? e.kind : 'event', label: String(e.title || '').slice(0, 160) });
  if (isRealDate(client.next_checkin) && client.next_checkin >= today) cal.push({ date: client.next_checkin, time: null, kind: 'checkin', label: 'Check-in with us' });
  if (isRealDate(client.pilot_end) && client.pilot_end >= today) cal.push({ date: client.pilot_end, time: null, kind: 'pilot_end', label: 'Pilot ends' });
  cal.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.time || '99').localeCompare(String(b.time || '99')));

  return {
    name: client.name, company: client.company || null, today,
    waiting, with_us, coming, live, calendar: cal.slice(0, 60),
    numbers: statTotals([...st.values()])
  };
}
