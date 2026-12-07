// 1.9.10: Save to UNS, the Chrome button on LinkedIn posts. Pure functions, unit tested.
// The button sends the post link, its text and who wrote it; images follow one by one. The server checks everything again.
import { isLinkedInUrl } from './delivery.js';
import { profileSlug } from './linumbers.js';
import { postIdsOf } from './liexport.js';

export const isSaveKey = (v) => typeof v === 'string' && /^uk_[0-9a-f]{64}$/.test(v);

/** LinkedIn post ids carry their own time: the top bits are milliseconds since 1970. Only a sane moment is trusted. */
export function timeFromId(v) {
  const m = /(\d{18,20})/.exec(String(v == null ? '' : v));
  if (!m) return null;
  let ms; try { ms = Number(BigInt(m[1]) >> 22n); } catch { return null; }
  if (!(ms > Date.UTC(2015, 0, 1)) || ms > Date.now() + 86400000) return null;
  return new Date(ms).toISOString();
}

/** { url, text, author } from the button into clean values, with the moment the post went out. */
export function cleanSave(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'Nothing was sent.' };
  const url = typeof b.url === 'string' ? b.url.trim() : '';
  if (!isLinkedInUrl(url)) return { err: 'That is not a LinkedIn link.' };
  const ids = postIdsOf(url);
  if (!ids.length) return { err: 'That LinkedIn link is not a post.' };
  if (b.text !== undefined && b.text !== null && typeof b.text !== 'string') return { err: 'The post text must be text.' };
  if (b.author !== undefined && b.author !== null && typeof b.author !== 'string') return { err: 'The author must be text.' };
  const text = (b.text || '').replace(/\r\n/g, '\n').trim().slice(0, 3000);
  const author = (b.author || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return { v: { url, text, author, at: timeFromId(ids[0]) } };
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
/** Whose post, from the name on it: a connected LinkedIn first, then a founder's or client's full name. A first name alone is not enough. */
// 1.9.27: with the author's profile link, a client whose LinkedIn profile is saved on them is found first.
export function guessWhose(author, { founders = [], clients = [], linked = [] } = {}, authorUrl = null) {
  const slug = profileSlug(authorUrl);
  if (slug) for (const c of clients) if (c.linkedin_slug && c.linkedin_slug === slug) return { client_id: c.id };
  const a = norm(author);
  if (!a || a.split(' ').length < 2) return null;
  for (const l of linked) if (norm(l.name) === a) return l.owner_kind === 'client' ? { client_id: l.owner_id } : l.short ? { for_founder: l.short } : null;
  for (const f of founders) if (norm(f.full) === a) return { for_founder: f.short };
  for (const c of clients) if (norm(c.name) === a) return { client_id: c.id };
  return null;
}

// 1.9.12.1: LinkedIn gives one post two ids: the share id Publish now gets back, and the activity id the feed shows.
// They are created seconds apart, so two links whose post ids are within TWIN_MS of each other name the same post.
export const TWIN_MS = 120000;
/** The moments in the post ids of these links, each once. */
export function idTimes(urls) {
  const out = [];
  for (const u of Array.isArray(urls) ? urls : []) for (const id of postIdsOf(u)) { const t = timeFromId(id); if (t) { const ms = Date.parse(t); if (!out.includes(ms)) out.push(ms); } }
  return out;
}
/** Do these two sets of links name the same post (same id, or ids created within two minutes)? */
export function isTwin(a, b, max = TWIN_MS) {
  const ta = idTimes(a), tb = idTimes(b);
  return ta.some((x) => tb.some((y) => Math.abs(x - y) <= max));
}

/** 1.9.28.1: should the text from the post replace what is saved? Yes when nothing is saved, or when the saved words are
    the start of the new ones. LinkedIn's analytics page gives a short start (300 at most) without the blank lines, and
    sometimes without a flag or emoji, so that case is compared on letters and numbers only. */
const SNIPPET_MAX = 300;
const words = (s) => String(s)
  .replace(/(…|\.\.\.)\s*(see\s+)?more\s*$/i, '')
  .replace(/\bhashtag\s*(?=#)/gi, '')
  .normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export function isFullerText(have, full) {
  const h = String(have || '').trim(), f = String(full || '').trim();
  if (!f) return false;
  if (!h) return true;
  if (f.length <= h.length) return false;
  if (f.startsWith(h)) return true;
  if (h.length > SNIPPET_MAX || /\n\s*\n/.test(h)) return false;   // the analytics start never has blank lines
  const a = words(h), b = words(f);
  return a.length >= 20 && b.length >= a.length && b.startsWith(a);
}
