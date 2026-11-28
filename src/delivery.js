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
export const POST_TYPES = ['text', 'image', 'pdf', 'carousel', 'link'];
/** The number a post is known by everywhere, like PO-0042. */
export const refLabel = (n) => (Number.isInteger(n) && n > 0 ? 'PO-' + String(n).padStart(4, '0') : 'PO-????');
export function isValidTimeZone(z) {
  if (typeof z !== 'string' || !z || z.length > 60 || !/^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+){0,2}$/.test(z)) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; }
}
/** True only when the approval was given to the draft that is current now. Editing the text makes a new draft, so the approval no longer counts. */
export const approvedCurrent = (p) => !!p && (p.status === 'approved' || p.status === 'scheduled' || p.status === 'published') && Number.isInteger(p.approved_version) && p.approved_version === p.version;
