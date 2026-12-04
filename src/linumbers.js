// 1.9.27: reading LinkedIn's Post analytics page (linkedin.com/analytics/post-summary/...) from its text.
// The Save to UNS button sends the page text as Chrome shows it; the reading lives here, on our side, so a change on
// LinkedIn's page is fixed in the app without a new button. Pure functions, unit tested. Nothing in the text is trusted.

export const PAGE_MAX = 40000;          // a real page is about 3 KB of text
const NUM_MAX = 1e9;
const NOT_PAGE = 'This is not a LinkedIn Post analytics page. Open the post, then View analytics.';

// label on the page -> our name for the number (the same names the export file uses)
const LABELS = [
  ['impressions', 'impressions'], ['members reached', 'members_reached'],
  ['profile viewers from this post', 'profile_views'], ['followers gained from this post', 'followers_gained'],
  ['reactions', 'reactions'], ['comments', 'comments'], ['reposts', 'reposts'], ['saves', 'saves'], ['sends on linkedin', 'sends']
];
export const PAGE_KEYS = LABELS.map((l) => l[1]);

function whole(s) {
  const t = String(s).trim();
  if (!/^\d{1,3}(,\d{3})*$|^\d{1,10}$/.test(t)) return null;
  const n = Number(t.replace(/,/g, ''));
  return n <= NUM_MAX ? n : null;
}
const clip = (s, n) => String(s).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n);

/** The page text into { author, snippet, numbers } or { err }. */
export function readLiPage(text) {
  if (typeof text !== 'string') return { err: NOT_PAGE };
  if (text.length > PAGE_MAX) return { err: 'That page is too long to be a Post analytics page.' };
  const lines = text.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.some((l) => /^post analytics$/i.test(l))) return { err: NOT_PAGE };

  const numbers = Object.fromEntries(PAGE_KEYS.map((k) => [k, null]));
  const used = new Set();
  lines.forEach((line, i) => {
    const low = line.toLowerCase();
    for (const [label, key] of LABELS) {
      if (numbers[key] !== null) continue;
      let n = null;
      if (low === label) {
        // the number is on the line before (if no other label took it) or the line after
        if (i > 0 && !used.has(i - 1) && whole(lines[i - 1]) !== null) { n = whole(lines[i - 1]); used.add(i - 1); }
        else if (i + 1 < lines.length && !used.has(i + 1) && whole(lines[i + 1]) !== null) { n = whole(lines[i + 1]); used.add(i + 1); }
      } else {
        const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const m = new RegExp('^([\\d,]+)\\s+' + esc + '$', 'i').exec(line) || new RegExp('^' + esc + '\\s+([\\d,]+)$', 'i').exec(line);
        if (m) n = whole(m[1]);
      }
      if (n !== null) numbers[key] = n;
    }
  });
  if (PAGE_KEYS.every((k) => numbers[k] === null)) return { err: 'No numbers were found on this page. Wait until it has loaded, then try again.' };

  let author = '', snippet = '';
  const at = lines.findIndex((l) => /^.+? (re)?posted this\b/i.test(l));
  if (at >= 0) {
    author = clip(/^(.+?) (?:re)?posted this\b/i.exec(lines[at])[1], 120);
    const body = [];
    for (let j = at + 1; j < lines.length && body.length < 6; j++) {
      if (/^(…|\.\.\.)$/.test(lines[j]) || /^discovery$/i.test(lines[j])) break;
      body.push(lines[j]);
    }
    snippet = clip(body.join('\n').replace(/\s*(…|\.\.\.)$/, ''), 300);
  }
  return { author, snippet, numbers };
}

/** A LinkedIn profile link (full or /in/...) into its short name, lower case, or null. */
export function profileSlug(u) {
  if (typeof u !== 'string' || u.length > 500) return null;
  let path = u.trim();
  if (/^https?:\/\//i.test(path)) {
    let url; try { url = new URL(path); } catch { return null; }
    if (!/^(www\.)?linkedin\.com$/i.test(url.hostname)) return null;
    path = url.pathname;
  }
  const m = /^\/in\/([^/?#]{2,100})/.exec(path);
  if (!m) return null;
  let s; try { s = decodeURIComponent(m[1]); } catch { return null; }
  s = s.toLowerCase();
  return /^[\p{L}\p{N}_-]+$/u.test(s) ? s : null;
}
