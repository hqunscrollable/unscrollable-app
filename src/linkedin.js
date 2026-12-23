// 1.9.3: LinkedIn connect and Sign in with LinkedIn. Pure functions, unit tested (test/unit/linkedin.test.mjs).
// The worker does the database and network work; every decision lives here.

export const SCOPES = { signin: 'openid profile email', connect: 'openid profile email w_member_social' };
export const STATE_MINUTES = 10, TICKET_MINUTES = 5, WARN_DAYS = 7, DEFAULT_TOKEN_DAYS = 60;
export const NOT_LINKED = 'This LinkedIn is not linked to an account here. Sign in with your password, then link it in My account.';

export const isRandomValue = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);

const DEFAULTS = {
  auth: 'https://www.linkedin.com/oauth/v2/authorization',
  token: 'https://www.linkedin.com/oauth/v2/accessToken',
  userinfo: 'https://api.linkedin.com/v2/userinfo',
  revoke: 'https://www.linkedin.com/oauth/v2/revoke',
  api: 'https://api.linkedin.com/rest'   // 1.9.4: posting (Posts, Images and Documents APIs)
};
const httpUrl = (v) => typeof v === 'string' && /^https?:\/\/[^\s]+$/.test(v);
/** LinkedIn's addresses. The LINKEDIN_*_URL settings exist only so npm test can point at a fake LinkedIn. */
export function endpoints(env) {
  const e = env || {};
  const pickUrl = (k, d) => (httpUrl(e[k]) ? e[k] : d);
  return {
    auth: pickUrl('LINKEDIN_AUTH_URL', DEFAULTS.auth),
    token: pickUrl('LINKEDIN_TOKEN_URL', DEFAULTS.token),
    userinfo: pickUrl('LINKEDIN_USERINFO_URL', DEFAULTS.userinfo),
    revoke: pickUrl('LINKEDIN_REVOKE_URL', DEFAULTS.revoke),
    api: pickUrl('LINKEDIN_API_URL', DEFAULTS.api)
  };
}

export function authorizeUrl(ep, { clientId, redirectUri, state, purpose }) {
  if (!SCOPES[purpose]) throw new Error('bad purpose');
  const u = new URL(ep.auth);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', SCOPES[purpose]);
  u.searchParams.set('state', state);
  return u.toString();
}

function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const ms = (v) => Date.parse(String(v || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(v || '')) ? '' : 'Z'));

/** A state value works once, for 10 minutes, in the browser that started it, for the purpose it was made for. */
export function stateProblem(row, { purpose, browserHash, now = Date.now() }) {
  if (!row) return 'missing';
  if (row.used_at) return 'used';
  if (!(ms(row.expires_at) > now)) return 'expired';
  if (!sameText(row.browser_hash, browserHash)) return 'browser';
  if (row.purpose !== purpose) return 'purpose';
  return null;
}

export function readTokenAnswer(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const t = j.access_token;
  if (typeof t !== 'string' || !t || t.length > 4000 || !/^[\x21-\x7e]+$/.test(t)) return null;
  const n = Number(j.expires_in);
  return { token: t, expiresIn: typeof j.expires_in === 'number' && Number.isFinite(n) ? n : null, scope: typeof j.scope === 'string' ? j.scope.slice(0, 200) : '' };
}

export function readUserinfo(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const sub = j.sub;
  if (typeof sub !== 'string' || !/^[\w-]{1,100}$/.test(sub)) return null;
  const s = (v) => (typeof v === 'string' ? v : '');
  let name = s(j.name) || [s(j.given_name), s(j.family_name)].filter(Boolean).join(' ');
  name = name.replace(/\s+/g, ' ').trim().slice(0, 120) || 'LinkedIn member';
  // 1.9.32: the profile photo link, kept only when it is a LinkedIn https photo (it is downloaded and stored, never linked)
  const pic = s(j.picture);
  let ok = false; try { const u = new URL(pic); ok = u.protocol === 'https:' && /(^|\.)licdn\.com$/i.test(u.hostname) && pic.length <= 2000; } catch { ok = false; }
  return ok ? { sub, name, picture: pic } : { sub, name };
}

/** When the connection runs out. LinkedIn member tokens last about 60 days. */
export function expiryOf(expiresIn, now = Date.now()) {
  let sec = typeof expiresIn === 'number' && Number.isFinite(expiresIn) ? expiresIn : DEFAULT_TOKEN_DAYS * 86400;
  sec = Math.min(Math.max(sec, 3600), 366 * 86400);
  return new Date(now + sec * 1000).toISOString();
}

/** What the screens may show about a connection. Never the token. */
export function connectionStatus(row, now = Date.now()) {
  if (!row) return { connected: false };
  const end = ms(row.expires_at);
  const left = Math.max(0, Math.floor((end - now) / 864e5));
  const state = !(end > now) ? 'expired' : end - now <= WARN_DAYS * 864e5 ? 'soon' : 'ok';
  return {
    connected: true, name: row.name || 'LinkedIn member', since: row.connected_at, expires_at: row.expires_at,
    warn_from: new Date(end - WARN_DAYS * 864e5).toISOString(), days_left: left, state, signin: !!row.signin
  };
}

/** Same rules as the password door. */
export function signinRefusal(u, now = Date.now()) {
  if (!u || !u.active) return 'inactive';
  if (u.locked_until && ms(u.locked_until) > now) return 'locked';
  if (u.must_reset) return 'must_reset';
  return null;
}

/** Only a person (never a client) who left sign-in switched on. */
export function findSigninLink(rows, sub) {
  if (typeof sub !== 'string' || !sub) return null;
  return (rows || []).find((r) => r.owner_kind === 'user' && r.signin && r.member_id === sub) || null;
}

export function ticketProblem(row, now = Date.now()) {
  if (!row) return 'missing';
  if (row.used_at) return 'used';
  if (!(ms(row.expires_at) > now)) return 'expired';
  return null;
}

/** Removes secrets from a message before it is logged. */
export function scrub(text, secrets) {
  let out = String(text == null ? '' : text);
  for (const s of secrets || []) if (typeof s === 'string' && s) out = out.split(s).join('[hidden]');
  return out.slice(0, 200);
}

/** 1.9.49: which connections to ask LinkedIn for a fresh photo. Founders and clients only, live ones only, 20 at most in one go. Pure. */
export function photoTargets(rows, nowMs, cap = 20) {
  const go = [], skipped = [];
  if (!Array.isArray(rows)) return { go, skipped };
  for (const r of rows) {
    if (!r || typeof r !== 'object' || (r.owner_kind !== 'user' && r.owner_kind !== 'client')) continue;
    const who = (typeof r.who === 'string' ? r.who.trim() : '').slice(0, 120) || 'Someone';
    const live = r.expires_at && Number.isFinite(Date.parse(r.expires_at)) && Date.parse(r.expires_at) > nowMs;
    if (!r.token_enc) skipped.push({ who, why: 'not connected' });
    else if (!live) skipped.push({ who, why: 'expired' });
    else if (go.length >= cap) skipped.push({ who, why: 'later' });
    else go.push({ ...r, who });
  }
  return { go, skipped };
}
