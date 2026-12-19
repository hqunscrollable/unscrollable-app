// 1.9.4: Publish now. Pure decisions and the LinkedIn post body, unit tested (test/unit/publish.test.mjs).
// The worker does the database and network work. Plan: PLAN_FULL_FUNCTIONAL.md, Phase 5b, step 3.
import { splitMentions, mentionToken } from './mentions.js';

// LinkedIn's REST APIs need a month version. A version works for about a year; move it forward then.
export const LI_VERSION = '202609';
// A press holds the post this long, so a second press cannot send it twice. A stuck press frees itself after that.
export const CLAIM_MINUTES = 10;
export const MAX_TEXT = 3000, MAX_IMAGES = 20;

const ms = (v) => Date.parse(String(v || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(v || '')) ? '' : 'Z'));

// LinkedIn reads post text as "little text": these characters are markup and must be escaped, or the text is cut or misread.
const esc = (s) => s.replace(/[\\|{}@[\]()<>#*_~]/g, '\\$&');
const TAG = /(^|[^\p{L}\p{N}_&])#([\p{L}\p{N}_]+)/gu;
/** Post text for LinkedIn: everything escaped, #words kept as real hashtags, and (1.9.48) saved @Names that have a LinkedIn id turned into real tags. */
export function littleText(text, book) {
  let out = '';
  for (const part of splitMentions(text, book)) {
    if (part.name) { out += mentionToken(part.name, part.urn); continue; }
    const s = part.s; let last = 0;
    for (const m of s.matchAll(TAG)) {
      out += esc(s.slice(last, m.index)) + esc(m[1]) + '{hashtag|\\#|' + esc(m[2]) + '}';
      last = m.index + m[0].length;
    }
    out += esc(s.slice(last));
  }
  return out;
}

/** Whose LinkedIn a post goes to: the client's, or the founder the post is for. */
export function publishTarget(post) {
  if (post.client_id) return { kind: 'client', id: post.client_id };
  return { kind: 'founder', name: post.for_founder || post.owner };
}

/** Why this post cannot go out now, in plain words, or null when it can. */
export function publishProblem({ post, conn, images = [], pdfs = [], now = Date.now(), retryUnsure = false }) {
  if (post.status === 'published') return 'This post is already live.';
  if (post.client_id || !post.for_founder) {   // 1.9.6: only client posts need the client's yes
    if (post.status !== 'approved' && post.status !== 'scheduled') return 'Only an approved post can go out.';
    if (post.approved_version == null || post.approved_version !== post.version) return 'This draft has not been approved yet.';
  }
  if (post.li_started_at && ms(post.li_started_at) > now - CLAIM_MINUTES * 60000) return 'This post is already going out. Wait a minute.';
  if (post.li_unsure && retryUnsure !== true) return 'We could not tell if the last try went out. Check LinkedIn first.';
  if (!conn) return 'This LinkedIn is not connected.';
  if (!(ms(conn.expires_at) > now)) return 'This LinkedIn connection ran out. Connect again.';
  if (!/(^|[\s,])w_member_social([\s,]|$)/.test(String(conn.scope || ''))) return 'This LinkedIn was linked for sign-in only. Press Connect again to allow posting.';
  const body = String(post.body || '');
  if (!body.trim() && !images.length && !pdfs.length) return 'There is nothing to post.';
  if (body.length > MAX_TEXT) return 'LinkedIn takes up to 3,000 characters.';
  if (images.length && pdfs.length) return 'A post can have images or one PDF, not both.';
  if (pdfs.length > 1) return 'A post can have one PDF.';
  if (images.length > MAX_IMAGES) return 'LinkedIn takes up to 20 images in one post.';
  return null;
}

/** The body for LinkedIn's Posts API. images: [{ urn, alt }], doc: { urn, title }. */
export function postBody({ author, text, images = [], doc = null, book = [] }) {
  const b = {
    author, commentary: littleText(text, book), visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false
  };
  if (doc) b.content = { media: { id: doc.urn, title: doc.title } };
  else if (images.length === 1) b.content = { media: { id: images[0].urn, altText: images[0].alt || '' } };
  else if (images.length > 1) b.content = { multiImage: { images: images.map((i) => ({ id: i.urn, altText: i.alt || '' })) } };
  return b;
}

const POST_URN = /^urn:li:(share|ugcPost):\d{1,30}$/;
/** The public link of a LinkedIn post, only for a real post id. */
export const postLink = (urn) => (typeof urn === 'string' && POST_URN.test(urn) ? 'https://www.linkedin.com/feed/update/' + urn + '/' : null);

/** The new post id from LinkedIn's answer headers. */
export function readPostId(headers) {
  let v = (headers && (headers.get('x-restli-id') || headers.get('x-linkedin-id'))) || '';
  try { v = decodeURIComponent(v); } catch { return null; }
  return POST_URN.test(v) ? v : null;
}

/** LinkedIn's answer to "I want to upload a file": where to send it and its id. The address must be LinkedIn's own. */
export function readUpload(j, apiBase) {
  const v = j && typeof j === 'object' && j.value;
  if (!v || typeof v !== 'object') return null;
  const urn = v.image || v.document;
  if (typeof urn !== 'string' || !/^urn:li:(image|document):[A-Za-z0-9_-]{1,200}$/.test(urn)) return null;
  if (typeof v.uploadUrl !== 'string' || v.uploadUrl.length > 4000) return null;
  let u; try { u = new URL(v.uploadUrl); } catch { return null; }
  const linkedin = u.protocol === 'https:' && (u.hostname === 'linkedin.com' || u.hostname.endsWith('.linkedin.com'));
  let sameAsApi = false; try { sameAsApi = u.origin === new URL(apiBase).origin; } catch { sameAsApi = false; }
  if (!linkedin && !sameAsApi) return null;
  return { uploadUrl: v.uploadUrl, urn };
}
