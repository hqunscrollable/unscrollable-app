// 1.9.31: the client's change notes on the post itself.
// A change request is written once, into the Inbox (inbox_items, kind 'feedback'). These pure helpers read it back,
// so older requests show on their post too, with no copy in a second table. Unit tested (test/unit/feedback.test.mjs).

const ASKED = /": ([^"\n]{1,120}?) asked for changes on draft (\d{1,6})( on the client door)?: ([\s\S]*)$/;
const LOGGED = /": changes asked, draft (\d{1,6}) \(logged by ([^)\n]{1,120})\)$/;

/** One Inbox row to { id, who, draft, note, via, at }, or null when it is not a change request. */
export function parseFeedback(row) {
  if (!row || row.kind !== 'feedback' || typeof row.text !== 'string') return null;
  let m = ASKED.exec(row.text);
  if (m) return { id: row.id, who: m[1], draft: +m[2], note: m[4].trim(), via: m[3] ? 'client door' : 'approval link', at: row.created_at };
  m = LOGGED.exec(row.text);
  if (m) return { id: row.id, who: m[2], draft: +m[1], note: '', via: 'logged', at: row.created_at };
  return null;
}

/** Inbox rows to { post_id: [notes, newest first] }. */
export function feedbackOf(rows) {
  const out = {};
  for (const r of Array.isArray(rows) ? rows : []) {
    const f = r && r.post_id ? parseFeedback(r) : null;
    if (f) (out[r.post_id] = out[r.post_id] || []).push(f);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return out;
}

/** The note to show loud on a post: the newest one, only while the post is marked Changes asked. */
export function openNote(post, list) {
  return post && post.status === 'feedback' && Array.isArray(list) && list.length ? list[0] : null;
}

/** One colour per status for the screens. Must match UNSEditor.tone in public/app/js/editorview.js. */
export function statusTone(p, today) {
  const s = p && p.status;
  if (s === 'published') return 'live';
  if (today && p.scheduled_date && p.scheduled_date < today) return 'late';
  return s === 'feedback' ? 'changes' : s === 'review' ? 'waiting' : s === 'approved' || s === 'scheduled' ? 'ready' : 'draft';
}
