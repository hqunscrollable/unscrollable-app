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
