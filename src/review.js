// Approval link rules (1.8.4). Pure functions so they can be unit tested. The Worker does the database work around them.
export const LINK_HOURS = 24;
export const MAX_COMMENTS = 50;   // per post, so a link cannot be used to flood the database

/** A link token is pl_ followed by 64 lowercase hex characters (256 random bits). Anything else is refused before the database is touched. */
export const isLinkToken = (t) => typeof t === 'string' && /^pl_[0-9a-f]{64}$/.test(t);

export const linkExpiry = (nowMs) => new Date(nowMs + LINK_HOURS * 3600 * 1000).toISOString();

/**
 * What a link means right now, for the client page and for the checks before approving.
 * invalid (no such link or post), revoked, expired, stale (the draft changed after it was sent), approved, changes (asked for), open.
 */
export function linkState({ link, post, nowMs }) {
  if (!link || !post) return 'invalid';
  if (link.revoked) return 'revoked';
  const exp = Date.parse(link.expires_at);
  if (!Number.isFinite(exp) || exp <= nowMs) return 'expired';
  if (post.version !== link.version) return 'stale';
  if ((post.status === 'approved' || post.status === 'scheduled' || post.status === 'published') && post.approved_version === link.version) return 'approved';
  if (post.status === 'feedback') return 'changes';
  if (post.status === 'review') return 'open';
  return 'stale';
}

/** The highlighted words a comment is about. Kept only if they are really in the post text. */
export function cleanQuote(quote, body) {
  if (typeof quote !== 'string' || typeof body !== 'string') return null;
  const q = quote.trim();
  if (!q || q.length > 300 || !body.includes(q)) return null;
  return q;
}

/** A name typed on the client page. Plain text only, no control characters. */
export function cleanName(v) {
  if (typeof v !== 'string') return 'Client';
  const n = v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  return n || 'Client';
}
