// 1.9.36 The audit intake form: a few questions the lead answers on a private link, so the audit can be written from their own words.
// Pure rules, unit tested. The link and the answers live in the audit_intakes table.
export const INTAKE_GOALS = [['clients', 'More inbound clients'], ['role', 'My next role'], ['both', 'Both']];
export const INTAKE_QUESTIONS = [
  { key: 'name', label: 'Your name', type: 'short', required: true, max: 80 },
  { key: 'profile_url', label: 'Your LinkedIn profile link', type: 'short', required: true, max: 200, hint: 'Open your profile, tap the three dots, Copy link to profile.' },
  { key: 'goal', label: 'What do you want LinkedIn to do for you?', type: 'pick', required: true, choices: INTAKE_GOALS },
  { key: 'reach', label: 'Who do you want to find you? (the kind of person or company)', type: 'long', max: 600 },
  { key: 'offer', label: 'What do you do for them, in a sentence or two?', type: 'long', max: 1500 },
  { key: 'headline_now', label: 'What does your headline say today?', type: 'short', max: 220 },
  { key: 'proud', label: 'One post, result or project you are proud of', type: 'long', max: 1500 },
  { key: 'tried', label: 'What have you tried on LinkedIn so far?', type: 'long', max: 1500 },
  { key: 'contact', label: 'Best way to reach you (optional)', type: 'short', max: 200 }
];
const CTRL_LINE = new RegExp('[\u0000-\u001f\u007f\u0085  ​-‏‪-‮⁦-⁩﻿]', 'g');
const CTRL_TEXT = new RegExp('[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u0085  ​-‏‪-‮⁦-⁩﻿]', 'g');
const one = (v, n) => String(v == null ? '' : v).replace(CTRL_LINE, '').replace(/\s+/g, ' ').trim().slice(0, n);
const many = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(CTRL_TEXT, '').slice(0, n).trim();
const linkedIn = (u) => /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[A-Za-z0-9_\-./%?=&~]*$/.test(u);

export const isIntakeToken = (t) => typeof t === 'string' && /^ii_[0-9a-f]{48}$/.test(t);

/** The lead's answers, checked. { v } with only the known keys, or { err } in plain words. */
export function cleanIntakeAnswers(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return { err: 'Please answer the questions.' };
  const v = {};
  for (const q of INTAKE_QUESTIONS) {
    const raw = Object.prototype.hasOwnProperty.call(a, q.key) ? a[q.key] : '';
    let x = q.type === 'long' ? many(raw, q.max) : one(raw, q.max || 80);
    if (q.type === 'pick') { x = one(raw, 20); if (x && !q.choices.some((c) => c[0] === x)) return { err: 'Pick one of the choices for "' + q.label + '".' }; }
    if (q.required && !x) return { err: 'Please answer: ' + q.label };
    if (q.key === 'profile_url' && x && !linkedIn(x)) return { err: 'That does not look like a LinkedIn link. It starts with https://www.linkedin.com/in/' };
    if (x) v[q.key] = x;
  }
  return { v };
}

/** The short message to send with the link. */
export function intakeMessage({ name, url }) {
  const first = String(name || '').trim().split(/\s+/)[0].replace(CTRL_LINE, '') || 'there';
  return 'Hey ' + first + ', here is the short form for your audit (about 3 minutes):\n' + String(url || '') + '\n\nFill it in and the audit will be in your DMs.';
}

/** The start of an audit form from the answers (the founder writes the rest). */
export function intakeToDoc(v) {
  const goal = (INTAKE_GOALS.find((g) => g[0] === v.goal) || [0, ''])[1];
  const bits = [goal && 'Goal: ' + goal + '.', v.reach && 'Wants to reach: ' + v.reach, v.offer && 'What they do: ' + v.offer].filter(Boolean);
  return { person: { name: v.name || '', url: v.profile_url || '', headline: v.headline_now || '' }, big_point: { title: '', text: bits.join('\n') }, strengths: v.proud ? [v.proud.slice(0, 300)] : [], sections: {}, remove: [], next: [], loom: '' };
}
