// site 1.0.0: pure rules for the launch list signup.
export const SIGNUP_LIMITS = { perAddress: 5, perAddressMinutes: 10, allPerHour: 300, maxBody: 2048 };
const BAD = 'Please enter a full email address, like you@company.com.';

// One plain email address, trimmed and lower case, or null.
// Kept strict on purpose: no quotes, spaces, commas, angle brackets or line breaks, a real dotted domain.
export function cleanEmail(v) {
  if (typeof v !== 'string') return null;
  const e = v.trim().toLowerCase();
  if (e.length < 6 || e.length > 254) return null;
  const at = e.indexOf('@');
  if (at < 1 || at !== e.lastIndexOf('@')) return null;
  const local = e.slice(0, at), domain = e.slice(at + 1);
  if (local.length > 64) return null;
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  const labels = domain.split('.');
  if (labels.length < 2) return null;
  if (!labels.every(l => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) return null;
  if (!/^[a-z]{2,}$/.test(labels[labels.length - 1]) && !/^xn--[a-z0-9-]+$/.test(labels[labels.length - 1])) return null;
  return e;
}

// The signup body: { email, website }. "website" is a hidden field only bots fill in.
export function cleanSignup(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { error: BAD };
  if (typeof b.website === 'string' && b.website.trim() !== '') return { bot: true };
  const email = cleanEmail(b.email);
  return email ? { email } : { error: BAD };
}
