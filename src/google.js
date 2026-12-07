// 1.9.15: Sign in with Google for founders and team. 1.9.15.1: and for clients who were given a sign-in. Pure functions, unit tested (test/unit/google.test.mjs).
// The worker does the database and network work; every decision lives here.
// Google never creates an account. It only proves which email is yours. The email must already be on a founder, team or client sign-in.

export const GOOGLE_SCOPE = 'openid email profile';
export const GOOGLE_MESSAGES = {
  nolink: 'This Google account is not set up here. Ask Tabish to add your email, or sign in with your password or private link.',
  locked: 'Too many tries. Wait and try again.',
  expired: 'That Google sign-in ran out or was already used. Press Sign in with Google again.',
  cancel: 'Google sign-in was cancelled.',
  failed: 'Google did not answer as expected. Try again, or sign in with your password.'
};
const DEFAULTS = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token' };
const httpUrl = (v) => typeof v === 'string' && /^https?:\/\/[^\s]+$/.test(v);
/** Google's addresses. The GOOGLE_*_URL settings exist only so npm test can point at a fake Google. */
export function googleEndpoints(env) {
  const e = env || {};
  return { auth: httpUrl(e.GOOGLE_AUTH_URL) ? e.GOOGLE_AUTH_URL : DEFAULTS.auth, token: httpUrl(e.GOOGLE_TOKEN_URL) ? e.GOOGLE_TOKEN_URL : DEFAULTS.token };
}
export function googleAuthorizeUrl(ep, { clientId, redirectUri, state, nonce }) {
  const u = new URL(ep.auth);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', GOOGLE_SCOPE);
  u.searchParams.set('state', state);
  u.searchParams.set('nonce', nonce);
  u.searchParams.set('prompt', 'select_account');
  return u.toString();
}

function payloadOf(jwt) {
  if (typeof jwt !== 'string' || jwt.length > 8000) return null;
  const p = jwt.split('.');
  if (p.length !== 3 || !/^[\w-]+$/.test(p[1])) return null;
  try {
    const s = atob(p[1].replace(/-/g, '+').replace(/_/g, '/'));
    const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0))));
    return j && typeof j === 'object' && !Array.isArray(j) ? j : null;
  } catch { return null; }
}
/**
 * The id token comes straight from Google's token address over TLS, in answer to our own code, so its signature is not re-checked.
 * Everything else is: who issued it, that it is for us, that it is fresh, that it is for this sign-in (nonce) and that Google verified the email.
 */
export function readIdToken(answer, { clientId, nonce, now = Date.now() }) {
  if (!answer || typeof answer !== 'object') return null;
  const c = payloadOf(answer.id_token);
  if (!c) return null;
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') return null;
  if (typeof c.aud !== 'string' || !clientId || c.aud !== clientId) return null;
  if (typeof c.exp !== 'number' || !(c.exp * 1000 > now)) return null;
  if (typeof c.nonce !== 'string' || !nonce || c.nonce !== nonce) return null;
  if (c.email_verified !== true && c.email_verified !== 'true') return null;
  if (typeof c.sub !== 'string' || !/^[\w-]{1,100}$/.test(c.sub)) return null;
  const email = typeof c.email === 'string' ? c.email.trim().toLowerCase() : '';
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const name = (typeof c.name === 'string' ? c.name : '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Google user';
  return { sub: c.sub, email, name };
}

const ms = (v) => Date.parse(String(v || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(v || '')) ? '' : 'Z'));
const TEAM = ['founder', 'contractor', 'client'];
// A client sign-in is tied to one client. Without that tie it is not a real client sign-in.
const roleOk = (u) => TEAM.includes(u.role) && (u.role !== 'client' || !!u.client_id);
/**
 * Who this Google account is. bySub: the user already pinned to this Google id. byEmail: users whose email matches.
 * First time: the email finds the user and the Google id is pinned to them, so a later email swap cannot hand the account over.
 */
export function chooseUser(claims, { bySub, byEmail }, now = Date.now()) {
  let user = null, pin = false, second = false;
  if (bySub) { user = bySub; second = bySub.google_sub !== claims.sub && bySub.google_sub2 === claims.sub; }
  else {
    const list = (byEmail || []).filter((x) => x && x.active && roleOk(x));
    if (list.length !== 1) return { refusal: 'nolink' };
    user = list[0];
    const is = (e) => String(e || '').toLowerCase() === claims.email;
    second = !is(user.email) && is(user.email2);
    const pinned = second ? user.google_sub2 : user.google_sub;
    if (pinned && pinned !== claims.sub) return { refusal: 'nolink' };
    pin = !pinned;
  }
  if (!user.active || !roleOk(user)) return { refusal: 'nolink' };
  if (second && user.role !== 'founder') return { refusal: 'nolink' };   // the second address is for founders only
  if (user.locked_until && ms(user.locked_until) > now) return { refusal: 'locked' };
  return second ? { user, pin, slot: 2 } : { user, pin };
}
