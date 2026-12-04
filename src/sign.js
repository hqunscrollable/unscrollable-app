// UNS Sign (1.9.25): the rules for signing links. Pure functions, so they can be unit tested. The Worker does the database work around them.
import { emailOk } from './mail.js';

export const SIGN_LINK_DAYS = 7;          // a signing link works for 7 days
export const DOWNLOAD_DAYS = 30;          // after everyone signed, the signer's link can download the signed copy for 30 days
export const MAX_SIGNERS = 6;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const CODE_MINUTES = 10, CODE_TRIES = 5, CODE_SENDS_PER_HOUR = 3;
export const MAX_SIG_BYTES = 80000;       // the drawn signature, as a JPEG

/** A signing token is sg_ followed by 64 lowercase hex characters (256 random bits). Anything else is refused before the database is touched. */
export const isSignToken = (t) => typeof t === 'string' && /^sg_[0-9a-f]{64}$/.test(t);
export const signLinkExpiry = (nowMs) => new Date(nowMs + SIGN_LINK_DAYS * 864e5).toISOString();

/**
 * What a signer's link means right now.
 * invalid, void (the agreement was withdrawn), revoked (this link was switched off), expired, open (can sign),
 * signed (this person signed, waiting for the others), completed (everyone signed, the signed copy can be downloaded).
 */
export function signerState({ doc, signer, nowMs }) {
  if (!doc || !signer) return 'invalid';
  if (doc.status === 'void') return 'void';
  if (signer.revoked) return 'revoked';
  if (doc.status === 'completed') {
    const c = Date.parse(doc.completed_at);
    return Number.isFinite(c) && nowMs - c <= DOWNLOAD_DAYS * 864e5 ? 'completed' : 'expired';
  }
  if (signer.signed_at) return 'signed';
  const exp = Date.parse(signer.expires_at);
  if (!Number.isFinite(exp) || exp <= nowMs) return 'expired';
  return 'open';
}

/** One signer's status on the owner screen. */
export function signerStatus(s, nowMs) {
  if (s.signed_at) return 'signed';
  if (!s.token_hash) return 'not sent';
  if (s.revoked) return 'link off';
  const exp = Date.parse(s.expires_at);
  if (!Number.isFinite(exp) || exp <= nowMs) return 'link expired';
  return s.opened ? 'viewed' : 'sent';
}

/** A person's name: plain text, single spaces, 2 to 100 characters, at least one letter. Null when it is not one. */
export function cleanSignerName(v) {
  if (typeof v !== 'string' || v.length > 100) return null;
  const n = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (n.length < 2 || !/\p{L}/u.test(n)) return null;
  return n;
}
export function cleanSignerEmail(v) {
  if (typeof v !== 'string') return null;
  const e = v.trim().toLowerCase();
  return emailOk(e) ? e : null;
}
export function maskEmail(e) {
  if (typeof e !== 'string' || !e.includes('@')) return '';
  const [u, d] = e.split('@');
  return u.slice(0, 1) + '***@' + d;
}
export const isCode = (v) => typeof v === 'string' && /^[0-9]{6}$/.test(v);

/** Sending a code: 3 per signer in any hour. Gives the new counters, or ok false. */
export function codeSendCheck(st, nowMs) {
  const start = Date.parse(st && st.window);
  if (!Number.isFinite(start) || nowMs - start >= 3600e3) return { ok: true, sends: 1, window: new Date(nowMs).toISOString() };
  if ((st.sends || 0) >= CODE_SENDS_PER_HOUR) return { ok: false, sends: st.sends, window: st.window };
  return { ok: true, sends: (st.sends || 0) + 1, window: st.window };
}

/** Width and height of a JPEG, from its frame header. Null when it is not a JPEG. */
export function jpegSize(b) {
  if (!b || b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xd9 || m === 0xda) return null;
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const h = (b[i + 5] << 8) | b[i + 6], w = (b[i + 7] << 8) | b[i + 8];
      return w && h ? { w, h } : null;
    }
    i += 2 + len;
  }
  return null;
}

function fromB64(s) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return null;
  try { const bin = atob(s), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; } catch { return null; }
}
/** The drawn signature: a JPEG data address from the signing page's canvas. Gives { bytes, w, h } or { err }. */
export function readSignature(v) {
  const P = 'data:image/jpeg;base64,';
  if (typeof v !== 'string' || !v.startsWith(P)) return { err: 'Draw your signature first.' };
  if (v.length > P.length + Math.ceil(MAX_SIG_BYTES / 3) * 4 + 4) return { err: 'The signature is too large. Clear it and draw it again.' };
  const bytes = fromB64(v.slice(P.length));
  if (!bytes || bytes.length > MAX_SIG_BYTES) return { err: 'The signature could not be read. Clear it and draw it again.' };
  const d = jpegSize(bytes);
  if (!d || d.w < 100 || d.w > 2000 || d.h < 30 || d.h > 1000) return { err: 'The signature could not be read. Clear it and draw it again.' };
  return { bytes, w: d.w, h: d.h };
}
