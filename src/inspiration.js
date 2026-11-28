// 1.9.12: Inspiration. Posts we like from anyone on LinkedIn, saved with the Save to UNS button. Pure rules, unit tested.
export const INSP_TAGS = ['hook', 'format', 'topic', 'visual'];
export const TAG_LABEL = { hook: 'Hook', format: 'Format', topic: 'Topic', visual: 'Visual' };

/** What a founder may change on a saved idea: its tag and a short note. The saved post itself stays as it was. */
export function cleanInspEdit(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { err: 'Nothing to save.' };
  const v = {};
  for (const k of Object.keys(b)) if (k !== 'tag' && k !== 'note') return { err: 'Nothing else can change: only the tag and the note.' };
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
