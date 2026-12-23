// 1.9.12: Inspiration. Posts we like from anyone on LinkedIn, saved with the Save to UNS button. Pure rules, unit tested.
export const INSP_TAGS = ['hook', 'format', 'topic', 'visual'];
export const TAG_LABEL = { hook: 'Hook', format: 'Format', topic: 'Topic', visual: 'Visual' };

/** What a founder may change on a saved idea: its tag and a short note. The saved post itself stays as it was. */
export function cleanInspEdit(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'Nothing to save.' };
  const v = {};
  for (const k of Object.keys(b)) if (k !== 'tag' && k !== 'note' && k !== 'fav') return { err: 'Nothing else can change: only the tag, the note and the star.' };
  if ('fav' in b) {
    if (typeof b.fav !== 'boolean') return { err: 'The star is either on or off.' };
    v.fav = b.fav ? 1 : 0;
  }
  if ('tag' in b) {
    if (b.tag === null || b.tag === '') v.tag = null;
    else if (!INSP_TAGS.includes(b.tag)) return { err: 'Pick Hook, Format, Topic or Visual.' };
    else v.tag = b.tag;
  }
  if ('note' in b) {
    if (b.note !== null && typeof b.note !== 'string') return { err: 'The note must be text.' };
    const n = (b.note || '').trim();
    if (n.length > 500) return { err: 'Keep the note to 500 characters.' };
    v.note = n || null;
  }
  if (!Object.keys(v).length) return { err: 'Nothing to save.' };
  return { v };
}

/* 1.9.51: people. One person is one key however the name is typed. The same rule runs in public/app/js/insview.js. */
export function personKey(name) {
  return typeof name === 'string' ? name.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase() : '';
}
/** A LinkedIn person or company page, cleaned, or null. Nothing else is ever stored or opened. */
export function profileLink(u) {
  if (typeof u !== 'string' || u.length > 500) return null;
  let url; try { url = new URL(u.trim()); } catch { return null; }
  if (url.protocol !== 'https:' || !/^(www\.)?linkedin\.com$/i.test(url.hostname)) return null;
  const m = /^\/(in|company)\/([A-Za-z0-9%_.~-]{2,100})(\/|$)/.exec(url.pathname);
  return m ? 'https://www.linkedin.com/' + m[1] + '/' + m[2] + '/' : null;
}
/** Star or unstar a person. */
export function cleanPerson(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'Nothing to save.' };
  if (typeof b.name !== 'string') return { err: 'Say who.' };
  const name = b.name.replace(/\s+/g, ' ').trim();
  if (!name || name.length > 120) return { err: 'Say who.' };
  if (typeof b.fav !== 'boolean') return { err: 'The star is either on or off.' };
  return { v: { name, key: personKey(name), fav: b.fav } };
}
