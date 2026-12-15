// 1.9.39 Feedback after an audit: a private link for the person we audited, a short form, who may be quoted, and the two DM messages.
// Pure rules, unit tested. The link and the answers live in the audit_feedback table. Wording is a draft for Tabish.
export const FEEDBACK_QUESTIONS = [
  { key: 'score', label: 'How useful was your audit?', type: 'scale', required: true, lo: 'Not useful', hi: 'Very useful' },
  { key: 'useful', label: 'What helped most?', type: 'multi', other: true, max: 3, hint: 'Pick up to 3.', choices: [
    ['video', 'The video walkthrough'], ['pdf', 'The written notes (PDF)'], ['fixes', 'The first three fixes'], ['intake', 'The short form before it'], ['speed', 'How quickly it came back'], ['other', 'Something else (write in)']] },
  { key: 'better', label: 'Anything we could do better?', type: 'long', max: 1000, hint: 'Optional. Plain and honest is perfect.' },
  { key: 'quote', label: 'How would you describe it to a friend, in a sentence or two?', type: 'long', max: 600, hint: 'We only share this if you say yes on the next screen.' },
  { key: 'permission', label: 'Can we share your words?', type: 'single', required: true, choices: [
    ['name', 'Yes, with my name'], ['first', 'Yes, with my first name only'], ['private', 'No, keep it private']] }
];
const CTRL_LINE = new RegExp('[\\u0000-\\u001f\\u007f\\u0085\\u00a0\\u2028\\u2029\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff]', 'g');
const CTRL_TEXT = new RegExp('[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f\\u0085\\u00a0\\u2028\\u2029\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff]', 'g');
const one = (v, n) => String(v == null ? '' : v).replace(CTRL_LINE, '').replace(/\s+/g, ' ').trim().slice(0, n);
const many = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(CTRL_TEXT, '').slice(0, n).trim();
const dash = (s) => s.replace(/[\u2013\u2014]/g, '-');
const firstName = (n) => one(n, 80).split(/\s+/)[0].replace(CTRL_LINE, '');
const OTHER_MAX = 100;

export const isFeedbackToken = (t) => typeof t === 'string' && /^fb_[0-9a-f]{48}$/.test(t);

/** The profile link a founder saves ('' clears it, null means not allowed). Only https LinkedIn addresses, no spaces or quotes, and never the editing pages (they only work for the profile's owner). */
export function cleanProfileLink(u) {
  if (u === undefined || u === null || u === '') return '';
  if (typeof u !== 'string') return null;
  const s = u.trim();
  if (!s) return '';
  return s.length <= 300 && !/\/edit(\/|$|\?)/.test(s) && /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[A-Za-z0-9_\-./%?=&~]*$/.test(s) ? s : null;
}

/** The note that goes with LinkedIn's recommendation request. {name} is the first name, {link} the feedback link. */
export const DEFAULT_REC_TEMPLATE = 'Hi {name}, thank you for going through your audit with me. Would you write me a short recommendation here? Two or three lines in your own words is perfect.\n\nAnd if you have a minute, how did the audit feel? Five quick questions: {link}';
/** A founder's own template, cleaned. '' means use the default, null means not valid. */
export function cleanRecTemplate(t) {
  if (t === undefined || t === null) return '';
  if (typeof t !== 'string') return null;
  return many(t, 700);
}
/** The note for one person, ready to paste into LinkedIn's "Include a personalized message" box. */
export function recRequestMessage({ name, link, template }) {
  const t = (typeof template === 'string' && template.trim()) ? template : DEFAULT_REC_TEMPLATE;
  const first = firstName(name) || 'there';
  return dash(t.split('{name}').join(first).split('{link}').join(String(link || '')).trim());
}

/** The person's answers, checked. { v } with only the known keys, or { err } in plain words. */
export function cleanFeedbackAnswers(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return { err: 'Please answer the questions.' };
  const get = (k) => (Object.prototype.hasOwnProperty.call(a, k) ? a[k] : undefined);
  const v = {};
  for (const q of FEEDBACK_QUESTIONS) {
    const raw = get(q.key);
    if (q.type === 'scale') {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' && /^[1-5]$/.test(raw) ? Number(raw) : NaN;
      if (!Number.isInteger(n) || n < 1 || n > 5) return { err: 'Please pick a number from 1 to 5.' };
      v[q.key] = n; continue;
    }
    if (q.type === 'single') {
      if (typeof raw !== 'string' || !q.choices.some((c) => c[0] === raw)) return { err: 'Please choose one of the options for "' + q.label + '".' };
      v[q.key] = raw; continue;
    }
    if (q.type === 'multi') {
      if (raw !== undefined && raw !== null && raw !== '' && !Array.isArray(raw)) return { err: 'Please pick from the choices for "' + q.label + '".' };
      const list = Array.isArray(raw) ? raw : [];
      if (list.length > 40 || !list.every((x) => typeof x === 'string' && q.choices.some((c) => c[0] === x))) return { err: 'Please pick from the choices for "' + q.label + '".' };
      const picked = q.choices.map((c) => c[0]).filter((c) => list.includes(c));
      if (q.max && picked.length > q.max) return { err: 'Please pick up to ' + q.max + ' for "' + q.label + '".' };
      if (picked.length) v[q.key] = picked;
      if (q.other && picked.includes('other')) { const o = one(get(q.key + '_other'), OTHER_MAX); if (o) v[q.key + '_other'] = o; }
      continue;
    }
    const t = many(raw, q.max); if (t) v[q.key] = t;
  }
  if (v.permission !== 'private' && !v.quote) return { err: 'Please write a line we can share, or choose to keep it private.' };
  return { v };
}

const LABELS = { score: 'Score', useful: 'What helped most', better: 'Could be better', quote: 'In their words', permission: 'May we share it' };
const PERMISSION = { name: 'Yes, with their name', first: 'Yes, with first name only', private: 'No, keep it private' };
/** Rows for the founders: label and plain text. Empty answers are left out. */
export function feedbackView(v) {
  if (!v) return [];
  const out = [];
  for (const q of FEEDBACK_QUESTIONS) {
    const raw = v[q.key]; if (raw === undefined || raw === '' || (Array.isArray(raw) && !raw.length)) continue;
    let text;
    if (q.type === 'scale') text = raw + ' out of 5';
    else if (q.type === 'single') text = PERMISSION[raw] || raw;
    else if (q.type === 'multi') text = raw.map((c) => (c === 'other' && v[q.key + '_other']) ? v[q.key + '_other'] : (q.choices.find((x) => x[0] === c) || [c, c])[1].replace(/ \(write in\)$/, '')).join(', ');
    else text = raw;
    out.push({ label: LABELS[q.key], text });
  }
  return out;
}

/** The plain DM after the audit: the form link and both ways to recommend. Plain text, no long dashes. */
export function feedbackMessage({ name, url, profileUrl }) {
  const lines = ['Hey ' + (firstName(name) || 'there') + ', thanks for going through your audit with me.', '',
    'How did you find it? Five short questions, about a minute:', url, '',
    'And if it helped, I would love a short LinkedIn recommendation. I have sent you a request on LinkedIn, you will see it in your notifications.'];
  if (profileUrl) lines.push('Or open my profile, tap More, then Recommend:', profileUrl);
  lines.push('', 'Honest feedback is the most useful kind.');
  return dash(lines.join('\n'));
}

/** The nudge for later. Asks only for what is still missing. '' when there is nothing left to ask. */
export function reminderMessage({ name, url, profileUrl, answered, recState }) {
  const needForm = !answered, needRec = recState !== 'received';
  if (!needForm && !needRec) return '';
  const lines = ['Hey ' + (firstName(name) || 'there') + ', a quick nudge, no pressure.', ''];
  if (needForm) lines.push('If you have a minute, your feedback on the audit:', url, '');
  if (needRec) { lines.push((needForm ? 'And a' : 'A') + ' short LinkedIn recommendation would mean a lot, if the audit helped. Check your LinkedIn notifications for my request' + (profileUrl ? ', or open my profile, tap More, then Recommend:' : '.')); if (profileUrl) lines.push(profileUrl); lines.push(''); }
  lines.push('Thank you.');
  return dash(lines.join('\n'));
}

/** What may be shown in public: only with a yes, only the name they allowed, the founders' edit if there is one. Otherwise null. */
export function publicQuote(r) {
  if (!r || (r.permission !== 'name' && r.permission !== 'first')) return null;
  const text = one(r.quote_final, 600) || one(r.quote, 600); if (!text) return null;
  const by = r.permission === 'first' ? firstName(r.name) : one(r.name, 80);
  return by ? { text, by } : null;
}
