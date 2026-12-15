// 1.9.36 The audit intake form: a few questions the lead answers on a private link, so the audit can be written from their own words.
// Pure rules, unit tested. The link and the answers live in the audit_intakes table.
// 1.9.36 The audit intake form: a few questions the lead answers on a private link, so the audit can be written from their own words.
// One question per screen, mostly taps. Pure rules, unit tested. The link and the answers live in the audit_intakes table.
// Wording is a draft for Tabish. choices are [value, label]. A choice with value "other" opens a short write-in, kept as <key>_other.
export const AUDITOR_URL = 'https://rungcheck.tabishhassan.com';   // The Ladder profile auditor. Never gets the lead's answers or link in the address.
export const INTAKE_QUESTIONS = [
  { key: 'name', label: 'What should I call you?', type: 'short', required: true, max: 80 },
  { key: 'profile_url', label: 'Your LinkedIn profile link', type: 'short', required: true, max: 200, hint: 'Open your profile, tap the three dots, Copy link to profile.' },
  { key: 'intent', label: 'What are you here for?', type: 'multi', required: true, max: 3, hint: 'Pick up to 3.', choices: [
    ['audit', 'A free look at my LinkedIn profile'], ['auditor', 'To check my profile with the Ladder auditor'], ['done_for_you', 'Someone to run my LinkedIn for me'],
    ['diy', 'To learn how to do it myself'], ['looking', 'Just looking around']] },
  { key: 'goal', label: 'What do you want LinkedIn to do for you?', type: 'multi', required: true, max: 3, hint: 'Pick up to 3.', choices: [
    ['clients', 'More inbound clients'], ['role', 'My next role'], ['known', 'To be known for what I do'], ['network', 'The right people in my network']] },
  { key: 'reach', label: 'Who do you want to find you?', type: 'multi', other: true, max: 3, hint: 'Pick up to 3.', choices: [
    ['founders', 'Founders and owners'], ['hiring', 'Hiring managers and recruiters'], ['buyers', 'Buyers at companies'], ['investors', 'Investors'], ['peers', 'People in my field'], ['other', 'Someone else (write in)']] },
  { key: 'offer', label: 'What do you offer?', type: 'multi', other: true, choices: [
    ['services', 'Services or consulting'], ['coaching', 'Coaching or training'], ['product', 'A product or software'], ['freelance', 'Freelance or contract work'], ['job', 'My skills, for a job'], ['other', 'Something else (write in)']] },
  { key: 'feel', label: 'How do you feel about your profile today?', type: 'scale', lo: 'Not great', hi: 'Proud of it' },
  { key: 'tried', label: 'What have you tried on LinkedIn so far?', type: 'multi', other: true, choices: [
    ['posting', 'Posting regularly'], ['commenting', 'Commenting on other people\'s posts'], ['dms', 'Messaging people directly'], ['ads', 'Paid ads'], ['agency', 'A ghostwriter or an agency'], ['nothing_yet', 'Nothing yet'], ['other', 'Something else (write in)']] },
  { key: 'stuck', label: 'What is getting in the way?', type: 'multi', other: true, max: 3, hint: 'Pick up to 3.', choices: [
    ['time', 'I do not have the time'], ['ideas', 'I do not know what to post'], ['reach', 'My posts get no reach'], ['no_messages', 'People view my profile but nobody messages'], ['words', 'I do not know what to say about myself'], ['visible', 'I find it uncomfortable to be seen'], ['other', 'Something else (write in)']] },
  { key: 'headline_now', label: 'What does your headline say today?', type: 'short', max: 220 },
  { key: 'proud', label: 'One post, result or project you are proud of', type: 'long', max: 1500 },
  { key: 'contact', label: 'Best way to reach you (optional)', type: 'short', max: 200 }
];
const CTRL_LINE = new RegExp('[\u0000-\u001f\u007f\u0085  ​-‏‪-‮⁦-⁩﻿]', 'g');
const CTRL_TEXT = new RegExp('[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u0085  ​-‏‪-‮⁦-⁩﻿]', 'g');
const one = (v, n) => String(v == null ? '' : v).replace(CTRL_LINE, '').replace(/\s+/g, ' ').trim().slice(0, n);
const many = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(CTRL_TEXT, '').slice(0, n).trim();
const linkedIn = (u) => /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[A-Za-z0-9_\-./%?=&~]*$/.test(u);

export const isIntakeToken = (t) => typeof t === 'string' && /^ii_[0-9a-f]{48}$/.test(t);

const OTHER_MAX = 100;
/** The lead's answers, checked. { v } with only the known keys, or { err } in plain words. Multi answers are lists in the order of the choices. */
export function cleanIntakeAnswers(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return { err: 'Please answer the questions.' };
  const get = (k) => (Object.prototype.hasOwnProperty.call(a, k) ? a[k] : undefined);
  const v = {};
  for (const q of INTAKE_QUESTIONS) {
    const raw = get(q.key);
    if (q.type === 'multi') {
      if (raw !== undefined && raw !== null && raw !== '' && !Array.isArray(raw)) return { err: 'Please pick from the choices for "' + q.label + '".' };
      const list = Array.isArray(raw) ? raw : [];
      if (list.length > 40) return { err: 'Too many picks for "' + q.label + '".' };
      if (!list.every((x) => typeof x === 'string' && q.choices.some((c) => c[0] === x))) return { err: 'Please pick from the choices for "' + q.label + '".' };
      const picked = q.choices.map((c) => c[0]).filter((c) => list.includes(c));
      if (q.max && picked.length > q.max) return { err: 'Please pick up to ' + q.max + ' for "' + q.label + '".' };
      if (q.required && !picked.length) return { err: 'Please answer: ' + q.label };
      if (picked.length) v[q.key] = picked;
      if (q.other && picked.includes('other')) { const o = one(get(q.key + '_other'), OTHER_MAX); if (o) v[q.key + '_other'] = o; }
      continue;
    }
    if (q.type === 'scale') {
      if (raw === undefined || raw === null || raw === '') continue;
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' && /^[1-5]$/.test(raw) ? Number(raw) : NaN;
      if (!Number.isInteger(n) || n < 1 || n > 5) return { err: 'Please pick a number from 1 to 5 for "' + q.label + '".' };
      v[q.key] = n; continue;
    }
    let x = q.type === 'long' ? many(raw, q.max) : one(raw, q.max || 80);
    if (q.type === 'pick') { x = one(raw, 20); if (x && !q.choices.some((c) => c[0] === x)) return { err: 'Pick one of the choices for "' + q.label + '".' }; }
    if (q.required && !x) return { err: 'Please answer: ' + q.label };
    if (q.key === 'profile_url' && x && !linkedIn(x)) return { err: 'That does not look like a LinkedIn link. It starts with https://www.linkedin.com/in/' };
    if (x) v[q.key] = x;
  }
  return { v };
}

// One question's answer as plain words: the choice labels the lead saw, the write-in in place of "Other".
function words(q, v) {
  const x = v[q.key];
  if (x === undefined || x === null || x === '') return '';
  if (q.type === 'multi' || (q.type === 'pick')) {
    let list = Array.isArray(x) ? x : [x];
    if (q.key === 'goal' && x === 'both') list = ['clients', 'role'];   // answers made before the multi choice
    return list.map((k) => { const c = (q.choices || []).find((y) => y[0] === k); if (k === 'other' && v[q.key + '_other']) return v[q.key + '_other']; return c ? c[1].replace(/ \(write in\)$/, '') : String(k); }).join(', ');
  }
  if (q.type === 'scale') return x + ' of 5 (' + q.lo + ' to ' + q.hi + ')';
  return String(x);
}
const VIEW_LABELS = { intent: 'Here for', goal: 'Goal', reach: 'Wants to reach', offer: 'What they offer', feel: 'Feels about the profile today', tried: 'Tried so far', stuck: 'Getting in the way', headline_now: 'Headline today', proud: 'Proud of', contact: 'Best way to reach' };
/** The answers as label and plain text rows for the founders' screen (the name and link are shown separately). */
export function intakeView(v) {
  v = v && typeof v === 'object' ? v : {};
  return INTAKE_QUESTIONS.filter((q) => VIEW_LABELS[q.key]).map((q) => ({ label: VIEW_LABELS[q.key], text: words(q, v) })).filter((r) => r.text);
}

/** The short message to send with the link. */
export function intakeMessage({ name, url }) {
  const first = String(name || '').trim().split(/\s+/)[0].replace(CTRL_LINE, '') || 'there';
  return 'Hey ' + first + ', here is the short form for your audit (about 3 minutes):\n' + String(url || '') + '\n\nFill it in and the audit will be in your DMs.';
}

/** The start of an audit form from the answers (the founder writes the rest). */
export function intakeToDoc(v) {
  const q = (k) => INTAKE_QUESTIONS.find((x) => x.key === k), w = (k) => words(q(k), v);
  const bits = [w('goal') && 'Goal: ' + w('goal') + '.', w('intent') && 'Here for: ' + w('intent') + '.', w('reach') && 'Wants to reach: ' + w('reach') + '.', w('offer') && 'What they offer: ' + w('offer') + '.', w('stuck') && 'Getting in the way: ' + w('stuck') + '.', w('tried') && 'Tried so far: ' + w('tried') + '.'].filter(Boolean);
  return { person: { name: v.name || '', url: v.profile_url || '', headline: v.headline_now || '' }, big_point: { title: '', text: bits.join('\n') }, strengths: v.proud ? [v.proud.slice(0, 300)] : [], sections: {}, remove: [], next: [], loom: '' };
}
