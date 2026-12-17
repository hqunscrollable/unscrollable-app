// 1.9.28 Approval items on the client door: things that are not posts, such as an About text, an email signature or an email sequence.
// An item has parts (a label, text, a file, or both). The client approves the whole item or asks for changes; they can comment on one part.
// Approved items are locked: any change is a new version, waiting on the client again. Pure rules so they can be unit tested.

export const ITEM_MAX_PARTS = 12;
export const ITEM_MAX_PER_CLIENT = 200;
export const ITEM_MAX_FILES = 30;
export const ITEM_MAX_BYTES = 10 * 1024 * 1024;
export const ITEM_TEXT_MAX = 10000;
export const ITEM_COMMENT_MAX = 1000;
// Tabish asked for every answer to reach him as well as the person who added the item (4 Dec 2026).
export const ALWAYS_TOLD = 'tabish';

const CTRL_LINE = new RegExp('[\u0000-\u001f\u007f  ]', 'g');
const CTRL_TEXT = new RegExp('[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]', 'g');   // keeps new lines and tabs
const oneLine = (s) => s.replace(CTRL_LINE, ' ').replace(/\s+/g, ' ').trim();
const FILE_ID = /^cf_[0-9a-f]{12}$/;

/** The item title: required, one line, up to 120 characters. HTML stays text and is escaped wherever it is shown. */
export function cleanItemTitle(v) {
  if (typeof v !== 'string') return { err: 'Give the item a title.' };
  const t = oneLine(v).slice(0, 120);
  return t ? { v: t } : { err: 'Give the item a title.' };
}

/** Text the client reads: new lines kept, control characters gone, cut to n. */
export function cleanText(v, n = ITEM_TEXT_MAX) {
  return String(v).replace(/\r\n?/g, '\n').replace(CTRL_TEXT, '').slice(0, n).replace(/\s+$/, '');
}

/** The parts: 1 to 12, each with a label (up to 60) and text, a file, or both. */
export function cleanParts(parts) {
  if (!Array.isArray(parts) || !parts.length) return { err: 'Add at least one part.' };
  if (parts.length > ITEM_MAX_PARTS) return { err: 'An item can have up to ' + ITEM_MAX_PARTS + ' parts.' };
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || typeof p !== 'object' || Array.isArray(p)) return { err: 'Bad part ' + (i + 1) + '.' };
    if (p.label != null && typeof p.label !== 'string') return { err: 'Bad label on part ' + (i + 1) + '.' };
    if (p.text != null && typeof p.text !== 'string') return { err: 'Bad text on part ' + (i + 1) + '.' };
    if (p.file_id != null && (typeof p.file_id !== 'string' || !FILE_ID.test(p.file_id))) return { err: 'Bad file on part ' + (i + 1) + '.' };
    const label = oneLine(p.label || '').slice(0, 60) || 'Part ' + (i + 1);
    const text = p.text ? cleanText(p.text) : '';
    const file_id = p.file_id || null;
    if (!text.trim() && !file_id) return { err: 'Part ' + (i + 1) + ' needs text or a file.' };
    out.push({ label, text, file_id });
  }
  return { v: out };
}

/** Parts as stored. A broken value reads as no parts, never an error. */
export function partsFromJson(s) {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((p) => p && typeof p === 'object').map((p) => ({ label: String(p.label || ''), text: String(p.text || ''), file_id: p.file_id || null })) : [];
  } catch { return []; }
}

/** The file ids a set of parts uses, once each. */
export function filesInParts(parts) {
  return [...new Set((parts || []).map((p) => p && p.file_id).filter(Boolean))];
}

/** After the team saves a change: a draft changes in place; anything the client has seen becomes a new version, waiting on them. */
export function afterEdit(status, version) {
  if (status === 'draft') return { status: 'draft', version, snapshot: false };
  return { status: 'pending', version: version + 1, snapshot: true };
}

/** Why the client cannot approve or ask for changes now, or null when they can. The whole item only. */
export function canAnswer(item, version) {
  if (!Number.isInteger(version)) return 'Missing version.';
  if (item.status === 'approved') return 'This is already approved.';
  if (item.status !== 'pending') return 'This is not waiting for you.';
  if (version !== item.version) return 'We changed this since you opened it. Reload to see the new version.';
  return null;
}

/** Comments are open once the item is sent, also after approval (a note for next time). */
export const canComment = (item) => item.status !== 'draft';

/** The part a comment is about: a part number, or null for the whole item. */
export function cleanPart(v, count) {
  if (v == null) return { v: null };
  if (!Number.isInteger(v) || v < 0 || v >= count) return { err: 'That part does not exist.' };
  return { v };
}

/** Who gets the email when the client answers: the person who added the item, and Tabish. Once each, only with an email. */
export function alertTo(creatorId, users) {
  const list = Array.isArray(users) ? users : [];
  const pick = list.filter((u) => u && u.email && (u.id === creatorId || u.login_id === ALWAYS_TOLD));
  return [...new Set(pick.sort((a, b) => (a.login_id === ALWAYS_TOLD) - (b.login_id === ALWAYS_TOLD)).map((u) => u.email))];
}

const ORDER = { pending: 0, changes: 1, approved: 2 };
/** The door list: sent items only, theirs only, waiting first then newest first. No author, no parts, no keys. */
export function itemsForDoor(rows, clientId) {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && r.client_id === clientId && r.status !== 'draft' && r.status in ORDER)
    .sort((a, b) => (ORDER[a.status] - ORDER[b.status]) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
    .map((r) => ({ id: r.id, title: r.title, status: r.status, version: r.version, updated_at: r.updated_at, parts: partsFromJson(r.parts).length }));
}

/** One item on the door: its parts with their files (id, type, name, size only). */
export function itemForDoor(row, files) {
  const byId = {}; (files || []).forEach((f) => { byId[f.id] = f; });
  return {
    id: row.id, title: row.title, status: row.status, version: row.version, updated_at: row.updated_at, can_answer: row.status === 'pending',
    approved: row.status === 'approved' && row.approved_at ? { at: row.approved_at, version: row.approved_version } : null,
    parts: partsFromJson(row.parts).map((p) => {
      const f = p.file_id && byId[p.file_id];
      return { label: p.label, text: p.text, file: f ? { id: f.id, mime: f.mime, name: f.name, size: f.size } : null };
    })
  };
}

/** 1.9.33: the words that tell a client an item is ready, for WhatsApp, a copy, or the email. Plain text, never a long dash. */
export function itemMessage({ client, title, url }) {
  const first = String(client || '').trim().split(/\s+/)[0].replace(CTRL_LINE, '') || 'there';
  const t = oneLine(String(title || 'your item')).slice(0, 120) || 'your item';
  return 'Hi ' + first + ', "' + t + '" is ready for your yes.\n'
    + 'Open it here, no sign-in needed. Read it, comment on any part, or approve it: ' + String(url || '');
}
/** The email subject: one line, short. */
export const itemMailSubject = (title) => ('Ready for your yes: ' + oneLine(String(title || 'your item'))).slice(0, 100);
