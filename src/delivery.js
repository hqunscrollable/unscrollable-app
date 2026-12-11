// Delivery group rules (1.8.2): posts, templates, inbox, audits. Pure functions so they can be unit tested.

export const POST_STATUS = ['draft', 'review', 'feedback', 'approved', 'scheduled', 'published'];
const LABEL = { draft: 'Draft', review: 'Sent for approval', feedback: 'Changes asked', approved: 'Approved', scheduled: 'Scheduled', published: 'Published' };
export const statusLabel = (s) => (typeof s === 'string' && LABEL[s]) || s;

// Where a post may go from each status. Published is final. Until the client door exists (plan phase 5) a founder logs the client's answer by hand.
const MOVES = {
  draft: ['review'],
  review: ['approved', 'feedback', 'draft'],
  feedback: ['review', 'draft'],
  approved: ['scheduled', 'published', 'draft'],
  scheduled: ['published', 'approved'],
  published: []
};
// 1.9.6: our own posts (a founder's, not a client's) need nobody's yes, so they skip review and approval.
const OWN_MOVES = {
  draft: ['scheduled', 'published'],
  review: ['draft', 'scheduled', 'published'],
  feedback: ['draft', 'scheduled', 'published'],
  approved: ['draft', 'scheduled', 'published'],
  scheduled: ['published', 'draft'],
  published: []
};
export const canMove = (from, to, opt) => {
  const M = opt && opt.own === true ? OWN_MOVES : MOVES;
  return typeof from === 'string' && typeof to === 'string' && Object.prototype.hasOwnProperty.call(M, from) && M[from].includes(to);
};

/** What editing the text does. Published posts are locked. Changing text that was in review, approved or scheduled sends it back to draft. */
export function editEffect(status, bodyChanged, opt) {
  if (status === 'published') return { allowed: false, status };
  if (opt && opt.own === true) return { allowed: true, status };   // 1.9.6: nobody approved our own post, so an edit changes nothing
  if (bodyChanged && (status === 'review' || status === 'approved' || status === 'scheduled')) return { allowed: true, status: 'draft' };
  return { allowed: true, status };
}

// 1.9.32: auto-save writes into the open draft instead of making a new draft number on every pause in typing.
// Only while that draft is ours, by the same writer, recent, and has not gone to the client or been approved.
export const AUTOSAVE_MINUTES = 30;
export function keepDraft(post, last, me, now) {
  if (!post || !last || (post.status !== 'draft' && post.status !== 'feedback')) return false;
  if (post.sent_version === post.version || post.approved_version === post.version) return false;
  if (last.source !== 'us' || !me || last.by !== me) return false;
  const t = Date.parse(last.at);
  return Number.isFinite(t) && now - t <= AUTOSAVE_MINUTES * 60000 && now >= t - 60000;
}

export const isLinkedInUrl = (u) => typeof u === 'string' && u.length <= 300 && /^https:\/\/([a-z]+\.)?linkedin\.com\/[^\s/][^\s]*$/i.test(u);

export const TEMPLATE_KINDS = ['First reply', 'Welcome', 'Follow-up', 'Audit', 'Other'];
export const INBOX_KINDS = ['reply', 'feedback', 'approved', 'note'];

export function cleanFixes(v) {
  const a = Array.isArray(v) ? v : [];
  return [0, 1, 2].map((i) => (typeof a[i] === 'string' ? a[i].trim().slice(0, 300) : ''));
}

/** The audit one-pager. Blanks show as [add] so the founder sees what is missing. */
export function buildAudit({ name, company, fixes, angle }) {
  const f = cleanFixes(fixes), a = typeof angle === 'string' ? angle.trim() : '';
  return 'Profile audit for ' + name + (company ? ' (' + company + ')' : '') + '\n\nThree fixes\n1. ' + (f[0] || '[add]') + '\n2. ' + (f[1] || '[add]') + '\n3. ' + (f[2] || '[add]') + '\n\nOutbound angle\n' + (a || '[add]');
}

// ---- 1.8.3: client-first posts
// 1.9.8: the post types we compare in Analytics. A video post keeps a cover screenshot and its LinkedIn link, not the video file.
export const POST_TYPES = ['text', 'link', 'static', 'motion', 'gif', 'video', 'carousel'];
export const TYPE_LABEL = { text: 'Single text post', link: 'Single text post with link', static: 'Static visual', motion: 'Motion infographic', gif: 'GIF', video: 'Video', carousel: 'Carousel' };
const OLD_TYPE = { image: 'static', pdf: 'carousel' };
/** Any stored type, old or new, as one of the seven. */
export const newType = (t) => (POST_TYPES.includes(t) ? t : OLD_TYPE[t] || 'text');
// What a live post still takes: its type, title, text, who wrote it, (1.9.21) its funnel stage and (1.9.30) its pillar. Its link, day, time, owner and status stay as they went out.
const LIVE_OK = new Set(['post_type', 'title', 'body', 'owner', 'stage', 'pillar_id']);
export function liveEditProblem(b) {
  for (const k of Object.keys(b || {})) if (!LIVE_OK.has(k)) return 'A live post keeps its link, date, time and owner. You can still change its type, title, text, stage, pillar and visuals.';
  return null;
}
/** The number a post is known by everywhere, like PO-0042. */
export const refLabel = (n) => (Number.isInteger(n) && n > 0 ? 'PO-' + String(n).padStart(4, '0') : 'PO-????');
export function isValidTimeZone(z) {
  if (typeof z !== 'string' || !z || z.length > 60 || !/^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+){0,2}$/.test(z)) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; }
}
/** True only when the approval was given to the draft that is current now. Editing the text makes a new draft, so the approval no longer counts. */
export const approvedCurrent = (p) => !!p && (p.status === 'approved' || p.status === 'scheduled' || p.status === 'published') && Number.isInteger(p.approved_version) && p.approved_version === p.version;
