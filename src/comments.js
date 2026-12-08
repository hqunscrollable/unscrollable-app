// 1.9.5: Comments with set times. Pure rules, unit tested (test/unit/comments.test.mjs).
// LinkedIn does not let our app post or pin comments yet, so the app plans them and reminds the right person when each is due.
// Plan: PLAN_FULL_FUNCTIONAL.md, Phase 5c.

export const COMMENT_MAX = 5, TEXT_MAX = 1250, AFTER_MAX = 1440, NUDGE_MINUTES = 30;
const MIN = 60000;
const ms = (v) => (v ? Date.parse(v) : NaN);

/** Check a comment plan from the screen. Returns { v: [{ n, text, after_min, pin }] } or { err }. */
export function cleanPlan(list) {
  if (!Array.isArray(list)) return { err: 'Send a list of comments.' };
  if (list.length > COMMENT_MAX) return { err: 'Up to 5 comments per post.' };
  const v = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i] && typeof list[i] === 'object' && !Array.isArray(list[i]) ? list[i] : {}, n = i + 1;
    const text = typeof c.text === 'string' ? c.text.trim() : '';
    if (!text) return { err: 'Comment ' + n + ' is empty.' };
    if (text.length > TEXT_MAX) return { err: 'Comment ' + n + ' is longer than 1,250 characters.' };
    if (!Number.isInteger(c.after_min) || c.after_min < 0 || c.after_min > AFTER_MAX) return { err: 'Comment ' + n + ' needs minutes after live, from 0 to 1440.' };
    if (c.pin !== undefined && typeof c.pin !== 'boolean') return { err: 'Comment ' + n + ': pin must be yes or no.' };
    v.push({ n, text, after_min: c.after_min, pin: c.pin === true });
  }
  if (v.filter((c) => c.pin).length > 1) return { err: 'Only one comment can be pinned.' };
  return { v };
}

/** When a comment is due: live time plus its minutes. */
export function dueAt(publishedAt, afterMin) {
  const t = ms(publishedAt);
  return Number.isFinite(t) ? new Date(t + afterMin * MIN).toISOString() : null;
}

const open = (c) => !c.done_at || (!!c.pin && !c.pinned_at);

/** waiting (not live or not due yet), due, pin (done but still to pin), done. */
export function commentState(c, publishedAt, now) {
  const due = ms(dueAt(publishedAt, c.after_min));
  if (!Number.isFinite(due) || now < due) return 'waiting';
  if (!c.done_at) return 'due';
  return c.pin && !c.pinned_at ? 'pin' : 'done';
}

/** Which comments the 5-minute run should remind now, and which to nudge once because they are still open 30 minutes after. */
export function whatToSend(rows, now) {
  const remind = [], nudge = [];
  for (const c of rows || []) {
    const due = ms(dueAt(c.published_at, c.after_min));
    if (!Number.isFinite(due) || now < due || !open(c)) continue;
    if (!c.reminded_at) remind.push(c.id);
    else if (!c.nudged_at && now >= due + NUDGE_MINUTES * MIN) nudge.push(c.id);
  }
  return { remind, nudge };
}

// ---- 1.9.17: posting the comment ourselves (LinkedIn's Comments API), with the reminder as the fallback ----
// LinkedIn may or may not let our app create comments (it needs a permission our app may not have). The app tries once per due comment;
// if LinkedIn says no, it remembers that for a day and the usual reminder goes out instead, so nothing is ever lost.
export const BLOCKED_HOURS = 24;
const POST_URN = /^urn:li:(share|ugcPost):\d{1,30}$/;
/** The address and body for one comment on a live post, or null if anything is not a real post, member or text. */
export function commentRequest({ postUrn, memberId, text }) {
  if (typeof postUrn !== 'string' || !POST_URN.test(postUrn)) return null;
  if (typeof memberId !== 'string' || !/^[\w-]{1,100}$/.test(memberId)) return null;
  const t = typeof text === 'string' ? text.trim() : '';
  if (!t || t.length > TEXT_MAX) return null;
  return { path: '/socialActions/' + encodeURIComponent(postUrn) + '/comments', body: { actor: 'urn:li:person:' + memberId, object: postUrn, message: { text: t } } };
}
/** What LinkedIn's answer means: ok, blocked (no permission or the connection is gone), throttled, refused (this one comment), or down. */
export function commentVerdict(status) {
  const s = Number(status);
  if (s >= 200 && s < 300) return 'ok';
  if (s === 401 || s === 403) return 'blocked';
  if (s === 429) return 'throttled';
  if (s >= 400 && s < 500) return 'refused';
  return 'down';
}
/** LinkedIn's own words for a refusal, safe to keep: "403 ACCESS_DENIED: Not enough permissions...". No keys, no markup, one short line. */
export function refusalReason(status, body, secrets = []) {
  let j, words = '';
  try { j = JSON.parse(body); } catch { words = String(body || '').replace(/<[^>]*>/g, ' '); }
  if (j && typeof j === 'object') words = [j.code, j.message].filter((x) => typeof x === 'string' && x).join(': ');
  for (const s of secrets) if (typeof s === 'string' && s) words = words.split(s).join('[hidden]');
  words = words.replace(/Bearer\s+\S+/gi, '[hidden]').replace(/[\w-]{40,}/g, '[hidden]').replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  return Number(status) + (words ? ' ' + words : '');
}
/** After a "blocked" answer the app does not try again for a day. */
export function blockedRecently(lastAt, now = Date.now()) {
  const t = Date.parse(String(lastAt || ''));
  return Number.isFinite(t) && now - t < BLOCKED_HOURS * 3600000;
}
/** The approval rule for posting a comment by itself. Null when it may; otherwise why not. It must be switched on for this post, and a client post
    also needs her approval of exactly the current draft (the plan is frozen from review on, so what she approved is what goes out). */
export function autoCommentProblem(p) {
  if (!p || !p.auto_comments) return 'not_switched_on';
  if (p.client_id && (p.approved_version == null || p.approved_version !== p.version)) return 'client_not_approved';
  return null;
}
/** Why the connection cannot take a comment, in plain words, or null. */
export function commentConnProblem(conn, now = Date.now()) {
  if (!conn) return 'This LinkedIn is not connected.';
  if (!(ms(conn.expires_at) > now)) return 'This LinkedIn connection ran out.';
  if (!/(^|[\s,])w_member_social([\s,]|$)/.test(String(conn.scope || ''))) return 'This LinkedIn was linked for sign-in only.';
  if (typeof conn.member_id !== 'string' || !conn.member_id) return 'This LinkedIn has no member id.';
  return null;
}
