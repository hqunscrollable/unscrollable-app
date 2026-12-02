// 1.9.21 Funnel stages: Attract, Nurture, Close. One stage per post, founders only. Pure, unit tested (test/unit/stages.test.mjs).
export const STAGES = ['attract', 'nurture', 'close'];

/** Reads b.stage from a request body. { has: false } when it is not sent, { has: true, v } when it is, { err } when it is bad. */
export function fldStage(b) {
  if (!b || typeof b !== 'object' || !Object.prototype.hasOwnProperty.call(b, 'stage')) return { has: false };
  const s = b.stage;
  if (s === null || s === '') return { has: true, v: null };
  if (typeof s !== 'string' || !STAGES.includes(s)) return { err: 'Bad funnel stage. Use Attract, Nurture or Close.' };
  return { has: true, v: s };
}
