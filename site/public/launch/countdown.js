// site 1.0.0: the launch moment and the countdown maths. Shared by the page and the unit tests.
// 00:00 on 20 December 2026, Pakistan time (UTC+5). The same moment for every visitor.
export const LAUNCH_AT = Date.parse('2026-12-20T00:00:00+05:00');

const pad = (n) => String(n).padStart(2, '0');

// Time left as two digit strings, or null once the launch moment has come.
export function countdown(now, launch = LAUNCH_AT) {
  const left = launch - now;
  if (!(left > 0)) return null;
  const t = Math.floor(left / 1000);
  return { d: pad(Math.floor(t / 86400)), h: pad(Math.floor((t % 86400) / 3600)), m: pad(Math.floor((t % 3600) / 60)), s: pad(t % 60) };
}
