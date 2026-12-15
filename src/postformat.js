// 1.9.37: a post's format (text, static, gif, carousel, video, link) worked out by the app, so a saved post is no longer always "text".
// Pure functions, unit tested. The button reports what it saw on the page (video, document, article); the files say the rest.
export const HINTS = ['video', 'carousel', 'link'];
const RANK = { text: 0, static: 1, gif: 2, carousel: 3 };

/** From the post's files: none = text, one picture = static, two or more pictures or a PDF = carousel. One GIF says nothing (text): Motion infographic or GIF is a person's choice. */
export function formatFromFiles(files) {
  const f = (Array.isArray(files) ? files : []).filter((x) => x && typeof x === 'object');
  if (!f.length) return 'text';
  if (f.some((x) => x.kind === 'pdf' || x.mime === 'application/pdf')) return 'carousel';
  const imgs = f.filter((x) => x.kind === 'image' || (typeof x.mime === 'string' && x.mime.startsWith('image/')));
  if (imgs.length >= 2) return 'carousel';
  if (imgs.length === 1) return imgs[0].mime === 'image/gif' ? 'text' : 'static';   // a GIF can be a Motion infographic or a plain GIF: the app does not guess
  return 'text';
}
/** What the button saw on the page. Only video, carousel (a document) and link count; anything else is ignored. */
export function formatFromHint(h) { return typeof h === 'string' && HINTS.includes(h) ? h : null; }
/** Change a type only from text or a single picture, and only upwards. video, link, motion, a gif and a carousel stay as they are. */
export function upgradeType(cur, guess) {
  const c = cur || 'text';
  if (!guess || !(c in RANK) || c === 'gif' || c === 'carousel') {
    return (c === 'text' || c === 'static') && (guess === 'video' || guess === 'link') ? guess : c;
  }
  if (guess === 'video' || guess === 'link') return guess;
  return guess in RANK && RANK[guess] > RANK[c] ? guess : c;
}
