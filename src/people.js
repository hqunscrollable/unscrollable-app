// 1.9.32: the LinkedIn headline shown under a name in the post preview. Founders set their own, founders set a client's.
// Kept as plain text exactly as typed (the page shows it as text, never as HTML). One line, at most 220 characters.
export const HEADLINE_MAX = 220;
// control characters, line breaks and the direction-flipping marks that can disguise text
const BAD = /[\u0000-\u001F\u007F-\u009F‎‏‪-‮⁦-⁩]/;
export function headlineOk(v) {
  if (v === null || v === undefined) return { ok: true, value: null };
  if (typeof v !== 'string') return { ok: false, error: 'The headline must be text.' };
  if (BAD.test(v)) return { ok: false, error: 'Keep the headline on one line, with no hidden characters.' };
  const s = v.replace(/\s+/g, ' ').trim();
  if (!s) return { ok: true, value: null };
  if ([...s].length > HEADLINE_MAX) return { ok: false, error: 'Keep the headline under ' + HEADLINE_MAX + ' characters, like on LinkedIn.' };
  return { ok: true, value: s };
}
