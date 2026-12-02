// site 1.1.0: the hook loader for the launch page. Pure timeline and physics, no page access, so it is unit tested
// (test/unit/hookline.test.mjs) on many screen sizes. launch.js draws what frame() returns.
// The move: the UNS lockup sits on a loading screen. A line is paid out from just above the screen, swinging like a pendulum,
// and its clip drops into the eye of the hook in the lockup. The word fades. The line lowers the hook past the bottom edge,
// brings it back up so the edge sits in the bend (stem in front, point behind), pulls taut and lifts the screen away.

export const AY = -24;                    // the line hangs from here, just above the screen
export const INTRO_AT = 8.4;              // the countdown page starts its own opening (seconds)
export const END = 9.9;                   // the loader is gone
const G = 2600, N = 30, CLIP_R = 3.2;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const EASE = {
  linear: (x) => x,
  sineIn: (x) => 1 - Math.cos((x * Math.PI) / 2),
  sineOut: (x) => Math.sin((x * Math.PI) / 2),
  sineInOut: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
  power1InOut: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
  power2In: (x) => x * x * x,
  power2Out: (x) => 1 - Math.pow(1 - x, 3)
};
// [value, start, duration, from, to, ease]. A duration of 0 is a step.
const PLAN = [
  ['show', 0.2, 0.9, 0, 1, 'sineInOut'],     // the lockup appears
  ['drop', 0.4, 2.6, 0, 1, 'power1InOut'],   // the line is paid out toward the hook in the logo
  ['clip', 3.05, 0.18, 0, 1, 'power2In'],    // the clip drops into the eye
  ['bob', 3.2, 0.12, 0, 1, 'power2Out'], ['bob', 3.32, 0.35, 1, 0, 'sineInOut'],   // the logo gives a tiny bob
  ['att', 3.23, 0, 0, 1, 'linear'],          // now the line holds the hook
  ['txt', 3.4, 0.55, 0, 1, 'sineIn'],        // the word goes away
  ['low', 4.0, 2.3, 0, 1, 'sineInOut'],      // lowered just past the bottom edge
  ['tuck', 6.32, 0, 0, 1, 'linear'],         // out of sight: the point goes behind the screen
  ['rise', 6.35, 0.7, 0, 1, 'sineOut'],      // back up: the edge settles in the bend
  ['taut', 6.6, 0.4, 0, 1, 'linear'],        // the line pulls taut, the swing stops
  ['tug', 7.05, 0.4, 0, 1, 'power2Out'],     // it takes the weight of the screen
  ['lift', 7.4, 2.4, 0, 1, 'power2In']       // reeled in: the screen goes up with it, slow then fast
];
const KEYS = [...new Set(PLAN.map((p) => p[0]))];

/** Every value of the move at time t (seconds). */
export function valuesAt(t) {
  const S = {};
  for (const k of KEYS) S[k] = 0;
  for (const [k, start, dur, from, to, ease] of PLAN) {
    if (t < start) continue;
    S[k] = dur === 0 ? to : from + (to - from) * EASE[ease](clamp01((t - start) / dur));
  }
  return S;
}

/** How big the lockup and hook are on this screen, relative to a 50 x 68 hook: about 38 px wide on a phone, up to 62 on a big monitor. */
export function lockupScale(W, H) {
  const m = Math.min(W, H);
  return Math.max(0.76, Math.min(1.25, 0.76 + (m - 400) * 0.00075));
}

/** A fresh swing: the line starts hanging still. */
export function makeSwing() { return { th: 0, w: 0, lastT: 0, L: 0, vL: 0, nudged: false, kicked: false }; }

function swing(P, L, S, t) {
  const dt = t - P.lastT;
  if (dt <= 0 || dt > 0.25) { P.lastT = t; P.L = L; return; }   // no time passed, or a jump: nothing to integrate
  if (S.drop > 0.3 && !P.nudged) { P.w += 0.28; P.nudged = true; }   // a breath of air while it is paid out
  if (S.low > 0.01 && !P.kicked) { P.w += 0.12; P.kicked = true; }   // let go from the logo: its own weight swings it a little
  P.vL += ((L - P.L) / dt - P.vL) * Math.min(1, dt * 6);
  const e = clamp01((S.drop - 0.72) / 0.28), home = S.att ? 0 : e * e * (3 - 2 * e);   // the clip settles over the eye
  const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps, dL = (L - P.L) / steps;
  for (let i = 0; i < steps; i++) {
    const Lk = Math.max(20, P.L + dL * (i + 1)), Ld = dL / h;
    const damp = 1.1 + 9 * S.taut + 10 * home;                     // air drag; a taut line stops swinging, even a long one
    const a = -(G / Lk) * Math.sin(P.th) - 2 * (Ld / Lk) * P.w - damp * P.w - (40 * S.taut + 25 * home) * P.th;
    P.w += a * h; P.th += P.w * h;
  }
  P.lastT = t; P.L = L;
}

/** What to draw at time t. S: valuesAt(t). P: the swing (makeSwing), stepped in order. E: { W, H, MX, MY, MS } where MX, MY is the eye of the hook in the lockup. */
export function frame(S, P, E, t) {
  const { H, MX, MY, MS } = E;
  const px = (u) => u * (68 / 82) * MS;                  // hook drawing units to screen pixels
  const eyeR = 11 * MS * 50 / 60;
  const Lclip = (MY - eyeR - CLIP_R) - AY, Leye = MY - AY;
  const ballDeep = H + px(8), ballCatch = H - px(68 - 16);
  let L, sheetY = 0, ball = null;
  if (!S.att) L = Lclip * S.drop + (Leye - Lclip) * S.clip;
  else {
    ball = MY + (ballDeep - MY) * S.low;
    ball += (ballCatch - ballDeep) * S.rise;
    ball -= 6 * S.tug;
    ball -= (H + px(90) + 120) * S.lift;
    L = Math.max(0, ball - AY);
    if (S.rise > 0) sheetY = Math.min(0, ball - ballCatch);
  }
  swing(P, L, S, t);
  let ex = MX + L * Math.sin(P.th), ey = AY + L * Math.cos(P.th);
  if (ball !== null && ball < AY) ey = ball;              // past the hanging point the hook keeps going up, out of sight
  const gone = ball !== null && ball < -px(90) - 10;
  // the line: bowed a little behind the swing, with small waves that start where it is fed and fade toward the weighted end
  const bow = Math.max(-14, Math.min(14, -0.09 * L * P.w * 0.35));
  const A = Math.min(9, Math.abs(P.vL) * 0.034) * (1 - S.taut) * (L > 30 ? 1 : L / 30);
  const points = [];
  // site 1.1.1: a point about every 5 px (at least N), so the waves stay round instead of a zig-zag
  const n = Math.max(N, Math.min(240, Math.ceil(L / 5)));
  if (!gone && L > 0) for (let i = 0; i <= n; i++) {
    const s = i / n, wig = A * Math.pow(Math.sin(Math.PI * s), 1.2) * (1 - 0.45 * s) * Math.sin(2 * Math.PI * (s * L) / 92 - t * 9);
    points.push([MX + (ex - MX) * s + (bow * Math.sin(Math.PI * s) + wig) * Math.cos(P.th), AY + (ey - AY) * s]);
  }
  return {
    t, L, ex, ey, sheetY, gone, points, txt: S.txt, show: S.show, bob: S.bob,
    clip: { show: !S.att && S.drop > 0.02, x: ex, y: ey + CLIP_R * (1 - S.clip) },
    hook: { show: !!S.att && !gone, tucked: !!S.tuck, x: ex, y: ey, rot: -P.th * 180 / Math.PI * 0.92, scale: MS }
  };
}
