// 1.9.13: a client's own space (sign-in, suggested posts, posts that go out by themselves, approval messages). Pure, unit tested.
import { isRealDate, isTimeOfDay } from './validate.js';
import { zonedToUtc } from './liexport.js';

const DAY = 864e5;
export const SUGGEST_PER_DAY = 20;
export const AUTO_LATE_HOURS = 24;
export const AUTO_MAX_TRIES = 3;
const DEFAULT_TZ = 'Asia/Karachi';
const CLAIM_MS = 10 * 60000;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** When a session ends after this visit. Founders and contractors: 30 more days, never past 90 days from sign-in.
    A client: 90 more days every time she opens her space, with no limit, so she stays signed in on her phone. */
export function sessionEnd({ role, createdMs, nowMs }) {
  if (role === 'client') return nowMs + 90 * DAY;
  return Math.min(nowMs + 30 * DAY, createdMs + 90 * DAY);
}

/** A post the client suggests on a day of her calendar: { date, text, time } or { err }. */
export function cleanSuggestion(b, today) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'Write your idea first.' };
  if (typeof b.text !== 'string' || !b.text.trim()) return { err: 'Write your idea first.' };
  const text = b.text.replace(/\r\n/g, '\n').trim();
  if (text.length > 3000) return { err: 'LinkedIn takes up to 3,000 characters.' };
  if (!isRealDate(b.date)) return { err: 'Pick a day on the calendar.' };
  if (b.date < today) return { err: 'That day is in the past. Pick today or a later day.' };
  const max = new Date(Date.parse(today + 'T12:00:00Z') + 365 * DAY).toISOString().slice(0, 10);
  if (b.date > max) return { err: 'Pick a day within the next year.' };
  const time = b.time === undefined || b.time === null || b.time === '' ? null : b.time;
  if (time !== null && !isTimeOfDay(time)) return { err: 'That time does not look right.' };
  return { v: { date: b.date, text, time } };
}

/** What we call her idea in Posts: its first line. */
export function suggestTitle(text, date) {
  const first = (String(text || '').split('\n').find((l) => l.trim()) || '').trim();
  if (first) return first.slice(0, 80);
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(date || '');
  return 'Idea for ' + (m ? (+m[2]) + ' ' + MON[+m[1] - 1] : 'a day');
}

/** Should this scheduled post go out to LinkedIn by itself now?
    A client post: only one she approved in exactly this draft. One of our own posts (Tabish, Ali, Mehak, 1.9.16): no approval, but only if it was
    set up before its time (if it was scheduled or edited after its time, a person decides). Both: it needs a time, its time must have come, not more than
    a day late, not going out right now, and not after three failed tries. */
const stamp = (v) => Date.parse(String(v).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(v)) ? '' : 'Z'));
export function dueToPublish(p, nowMs) {
  const no = (why) => ({ due: false, why });
  const own = !!p && !p.client_id && !!p.for_founder;
  if (!p || p.status !== 'scheduled' || (!p.client_id && !own)) return no('not_a_scheduled_post');
  if (!own && (p.approved_version == null || p.approved_version !== p.version)) return no('not_approved');
  if (!p.post_time) return no('no_time');
  if (p.li_unsure) return no('unsure');
  if ((p.auto_tries || 0) >= AUTO_MAX_TRIES) return no('tries');
  if (p.li_started_at && Date.parse(p.li_started_at) > nowMs - CLAIM_MS) return no('sending');
  const at = zonedToUtc(p.scheduled_date, p.post_time, p.tz || DEFAULT_TZ);
  if (!at) return no('bad_time');
  const t = Date.parse(at);
  if (nowMs < t) return no('not_yet');
  if (nowMs - t > AUTO_LATE_HOURS * 3600000) return no('too_late');
  if (own && p.updated_at) { const u = stamp(p.updated_at); if (Number.isFinite(u) && u > t) return no('scheduled_after_time'); }
  return { due: true, at };
}

/** The message that carries an approval link, for WhatsApp or email. Plain text. */
export function approvalMessage({ client, url, title }) {
  const first = String(client || '').trim().split(/\s+/)[0] || 'there';
  return 'Hi ' + first + ', a post is ready for your yes: "' + String(title || 'your post').slice(0, 120) + '".\n'
    + 'Read it, comment on any line, or approve it here (the link works for 24 hours): ' + url;
}
export const whatsappLink = (text) => 'https://wa.me/?text=' + encodeURIComponent(String(text || ''));
