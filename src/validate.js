// Small input checks shared by the Worker and the unit tests. Pure functions, no Worker APIs.
// Everything here is strict about type: an array or object that happens to print like a date is refused.

export const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A real calendar day written YYYY-MM-DD (so 2026-02-31 and 2026-13-01 are refused). */
export function isRealDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const y = +v.slice(0, 4), m = +v.slice(5, 7), d = +v.slice(8, 10);
  if (y < 1 || m < 1 || m > 12 || d < 1) return false;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= dim;
}

/** HH:MM, 24 hour clock. */
export const isTimeOfDay = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export function addDays(d, n) {
  const x = new Date(d + 'T12:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
/** Whole days from b to a (a minus b). */
export const daysBetween = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
