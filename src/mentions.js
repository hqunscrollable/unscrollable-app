// 1.9.48: mentions in the post editor. Pure functions, unit tested (test/unit/mentions.test.mjs).
// The post text keeps a plain "@Name". The team keeps a short list of names with their LinkedIn id. When a post is sent through
// LinkedIn's Posts API, every "@Name" on that list that has an id becomes a real tag, written in LinkedIn's "little text" format:
//   @[Name](urn:li:organization:123)   or   @[Name](urn:li:person:abc)
// LinkedIn only turns the tag into a link when the name matches the person or page, case and all; otherwise it shows plain text.

export const NAME_MAX = 100;
const PERSON_URN = /^urn:li:person:[A-Za-z0-9_-]{1,64}$/;
const ORG_URN = /^urn:li:organization:\d{1,15}$/;

/** person, organization or null. */
export const kindOfUrn = (u) => (typeof u !== 'string' ? null : PERSON_URN.test(u) ? 'person' : ORG_URN.test(u) ? 'organization' : null);

// Characters LinkedIn treats as markup. They are kept out of names, so a name can never write markup of its own.
const BAD_NAME = /[\[\]()<>|{}@#*_~\\]/;
/** A name to save: one line, up to 100 characters, no markup characters. */
export function cleanName(v) {
  if (typeof v !== 'string') return { err: 'Write the name.' };
  const s = v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return { err: 'Write the name.' };
  if (s.length > NAME_MAX) return { err: 'The name can be up to ' + NAME_MAX + ' characters.' };
  if (BAD_NAME.test(s)) return { err: 'Leave out these characters in a name: [ ] ( ) < > | { } @ # * _ ~ \\' };
  return { v: s };
}

const SLUG = /^[\p{L}\p{N}%._-]{1,100}$/u;
/**
 * What a founder pasted: a LinkedIn id (urn:li:person:..., urn:li:organization:...), or a LinkedIn address.
 * Gives { kind, urn, url }. urn is set only when the text holds a real id; with only a name in the address (linkedin.com/in/anna,
 * linkedin.com/company/acme) there is no id, so the mention stays plain text and the address is kept for tagging by hand.
 */
export function readTarget(v) {
  if (typeof v !== 'string') return { err: 'Paste a LinkedIn link or id.' };
  const s = v.trim();
  if (!s || s.length > 1000) return { err: 'Paste a LinkedIn link or id.' };
  const u = /^urn:li:(person|organization|company):(.+)$/.exec(s);
  if (u) {
    const urn = u[1] === 'person' ? s : 'urn:li:organization:' + u[2];
    const kind = kindOfUrn(urn);
    return kind ? { kind, urn, url: null } : { err: 'That LinkedIn id is not valid.' };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https:\/\//i.test(s)) return { err: 'Paste a LinkedIn link starting with https://' };
  let url;
  try { url = new URL(/^https:\/\//i.test(s) ? s : 'https://' + s); } catch { return { err: 'That is not a LinkedIn link.' }; }
  const host = url.hostname.toLowerCase();
  if (url.username || url.password || !(host === 'linkedin.com' || host.endsWith('.linkedin.com'))) return { err: 'That is not a LinkedIn link.' };
  // "See all employees" opens a people search whose address holds the company number: currentCompany=["123"]
  const cc = url.searchParams.get('currentCompany');
  const ccm = cc && /^\s*\[\s*"?(\d{1,15})"?/.exec(cc);
  if (ccm) return { kind: 'organization', urn: 'urn:li:organization:' + ccm[1], url: null };
  const m = /^\/(company|school|showcase|in)\/([^/]+)/.exec(url.pathname);
  if (!m) return { err: 'That LinkedIn link is not a person or a company page.' };
  let seg = m[2];
  try { seg = decodeURIComponent(seg); } catch { return { err: 'That LinkedIn link is not valid.' }; }
  if (m[1] !== 'in' && /^\d{1,15}$/.test(seg)) return { kind: 'organization', urn: 'urn:li:organization:' + seg, url: null };
  if (!SLUG.test(seg)) return { err: 'That LinkedIn link is not valid.' };
  return { kind: m[1] === 'in' ? 'person' : 'organization', urn: null, url: 'https://www.linkedin.com/' + m[1] + '/' + encodeURIComponent(seg) + '/' };
}

// Reserved characters: LinkedIn wants a backslash in front of each one it should show as plain text.
const esc = (s) => s.replace(/[\\|{}@[\]()<>#*_~]/g, '\\$&');
/** One tag, in LinkedIn's little text. */
export const mentionToken = (name, urn) => '@[' + esc(name) + '](' + esc(urn) + ')';

const WORD = /[\p{L}\p{N}_]/u;
const usable = (book) => (Array.isArray(book) ? book : [])
  .filter((b) => b && typeof b === 'object' && typeof b.name === 'string' && b.name && b.name.length <= NAME_MAX && !BAD_NAME.test(b.name))
  .map((b) => ({ name: b.name, urn: kindOfUrn(b.urn) ? b.urn : null }))
  .sort((a, b) => b.name.length - a.name.length);

/**
 * The text cut into pieces: { s } is plain text, { name, urn } is a saved name with an id that becomes a tag.
 * A name counts after an @ that starts a word, written exactly as saved, and ending where a word ends.
 */
export function splitMentions(text, book) {
  const t = String(text == null ? '' : text), list = usable(book).filter((b) => b.urn);
  const out = [];
  let plain = 0, i = 0;
  const flush = (to) => { if (to > plain) out.push({ s: t.slice(plain, to) }); };
  while (list.length && (i = t.indexOf('@', i)) !== -1) {
    const prev = i > 0 ? t[i - 1] : '';
    let hit = null;
    if (!(prev && (WORD.test(prev) || prev === '.'))) {
      for (const b of list) {
        if (!t.startsWith(b.name, i + 1)) continue;
        const next = t[i + 1 + b.name.length];
        if (next && WORD.test(next)) continue;
        hit = b; break;
      }
    }
    if (hit) { flush(i); out.push({ name: hit.name, urn: hit.urn }); i += 1 + hit.name.length; plain = i; } else i += 1;
  }
  flush(t.length);
  return out;
}

/** Every saved name used in the text (each once, in order), with or without an id. For the Copy hint and the preview. */
export function findMentions(text, book) {
  const t = String(text == null ? '' : text), list = usable(book), found = [], seen = new Set();
  let i = 0;
  while (list.length && (i = t.indexOf('@', i)) !== -1) {
    const prev = i > 0 ? t[i - 1] : '';
    let hit = null;
    if (!(prev && (WORD.test(prev) || prev === '.'))) {
      for (const b of list) { if (!t.startsWith(b.name, i + 1)) continue; const next = t[i + 1 + b.name.length]; if (next && WORD.test(next)) continue; hit = b; break; }
    }
    if (hit) { if (!seen.has(hit.name)) { seen.add(hit.name); found.push({ name: hit.name, urn: hit.urn }); } i += 1 + hit.name.length; } else i += 1;
  }
  return found;
}
