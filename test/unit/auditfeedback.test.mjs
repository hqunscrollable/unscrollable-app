// 1.9.39 Feedback after an audit: the questions, the checks, the DM messages and who may be quoted. Every name here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FEEDBACK_QUESTIONS, isFeedbackToken, cleanFeedbackAnswers, cleanProfileLink, cleanRecTemplate, DEFAULT_REC_TEMPLATE, recRequestMessage, feedbackMessage, reminderMessage, feedbackView, publicQuote } from '../../src/auditfeedback.js';

const good = (o = {}) => ({ score: 5, useful: ['video', 'fixes'], better: 'Nothing much', quote: 'Clear and kind, and I knew what to fix first.', permission: 'name', ...o });
const TK = 'fb_' + 'a1'.repeat(24);
const REC = 'https://www.linkedin.com/in/tabish-test/';

test('the token shape', () => {
  assert.equal(isFeedbackToken(TK), true);
  for (const bad of ['', 'fb_x', 'ii_' + 'a1'.repeat(24), 'FB_' + 'a1'.repeat(24), TK + 'x', null, undefined, 5, {}]) assert.equal(isFeedbackToken(bad), false, String(bad));
});
test('every question has a key, a label and a known type', () => {
  assert.ok(FEEDBACK_QUESTIONS.length >= 4);
  for (const q of FEEDBACK_QUESTIONS) { assert.ok(q.key && q.label); assert.ok(['scale', 'multi', 'long', 'single'].includes(q.type)); }
  assert.equal(new Set(FEEDBACK_QUESTIONS.map((q) => q.key)).size, FEEDBACK_QUESTIONS.length);
});
test('good answers pass and keep only the known keys', () => {
  const r = cleanFeedbackAnswers({ ...good(), evil: 'x' });
  assert.ok(r.v, JSON.stringify(r)); assert.equal(r.v.score, 5); assert.deepEqual(r.v.useful, ['video', 'fixes']); assert.equal(r.v.permission, 'name'); assert.equal(r.v.evil, undefined);
});
test('the score is needed and must be 1 to 5', () => {
  for (const s of [undefined, 0, 6, 2.5, 'x', null, [3]]) assert.ok(cleanFeedbackAnswers(good({ score: s })).err, String(s));
  assert.equal(cleanFeedbackAnswers(good({ score: '4' })).v.score, 4);
});
test('permission is needed and must be one of the three', () => {
  for (const p of [undefined, '', 'yes', 'NAME', ['name']]) assert.ok(cleanFeedbackAnswers(good({ permission: p })).err, String(p));
  for (const p of ['name', 'first', 'private']) assert.ok(cleanFeedbackAnswers(good({ permission: p })).v);
});
test('a shared line is needed when they say yes, and not when they say private', () => {
  assert.ok(cleanFeedbackAnswers(good({ quote: '', permission: 'first' })).err);
  assert.ok(cleanFeedbackAnswers(good({ quote: '   ', permission: 'name' })).err);
  assert.ok(cleanFeedbackAnswers(good({ quote: '', permission: 'private' })).v);
});
test('picks must be from the choices, at most 3, and other keeps a short write in', () => {
  assert.ok(cleanFeedbackAnswers(good({ useful: ['nope'] })).err);
  assert.ok(cleanFeedbackAnswers(good({ useful: 'video' })).err);
  assert.ok(cleanFeedbackAnswers(good({ useful: ['video', 'pdf', 'fixes', 'speed'] })).err);
  const r = cleanFeedbackAnswers(good({ useful: ['other'], useful_other: 'The tone <b>x</b>' + 'y'.repeat(300) }));
  assert.ok(r.v && r.v.useful_other.length <= 100);
  assert.equal(cleanFeedbackAnswers(good({ useful: ['video'], useful_other: 'ignored' })).v.useful_other, undefined);
});
test('text is cut, control and bidi characters are removed, html stays as plain text', () => {
  const r = cleanFeedbackAnswers(good({ quote: 'Great\u0000 work\u202e <script>x</script> ' + 'z'.repeat(2000), better: 'b'.repeat(5000) }));
  assert.ok(r.v); assert.ok(r.v.quote.length <= 600); assert.ok(r.v.better.length <= 1000);
  assert.ok(!/[\u0000\u202e]/.test(r.v.quote)); assert.ok(r.v.quote.includes('<script>'));
});
test('answers that are not an object are refused', () => {
  for (const a of [null, undefined, 'text', 5, [], [good()]]) assert.ok(cleanFeedbackAnswers(a).err, String(a));
});
test('the profile link must be a LinkedIn address, and never the editing page that only works for its owner', () => {
  assert.equal(cleanProfileLink(REC), REC);
  assert.equal(cleanProfileLink('  https://www.linkedin.com/in/x/  '), 'https://www.linkedin.com/in/x/');
  assert.equal(cleanProfileLink(''), '');
  for (const bad of ['http://www.linkedin.com/in/x', 'https://evil.example/in/x', 'https://linkedin.com.evil.example/in/x', 'javascript:alert(1)', 'https://www.linkedin.com/in/x y', 'https://www.linkedin.com/in/x"onmouseover=1', 'https://www.linkedin.com/in/x/edit/forms/recommendation/request/', 'x'.repeat(400), 5, {}]) assert.equal(cleanProfileLink(bad), null, String(bad));
});
test('the request message template: cut, cleaned, empty means the default', () => {
  assert.equal(cleanRecTemplate(''), '');
  assert.equal(cleanRecTemplate(undefined), '');
  assert.equal(cleanRecTemplate('Hi {name}, {link}'), 'Hi {name}, {link}');
  assert.ok(cleanRecTemplate('a\u0000b\u202e' + 'z'.repeat(2000)).length <= 700);
  assert.ok(!/[\u0000\u202e]/.test(cleanRecTemplate('a\u0000b\u202e')));
  for (const bad of [5, {}, [], null && 1]) if (bad !== null && bad !== 0) assert.equal(cleanRecTemplate(bad), null, String(bad));
});
test('the LinkedIn request message fills in the first name and the feedback link', () => {
  assert.ok(DEFAULT_REC_TEMPLATE.includes('{name}') && DEFAULT_REC_TEMPLATE.includes('{link}') && DEFAULT_REC_TEMPLATE.length < 500 && !/[\u2013\u2014]/.test(DEFAULT_REC_TEMPLATE));
  const m = recRequestMessage({ name: 'Dana Example', link: 'https://x/app/f/' + TK, template: '' });
  assert.ok(m.startsWith('Hi Dana,')); assert.ok(m.includes('/app/f/' + TK)); assert.ok(!m.includes('{'));
  const c = recRequestMessage({ name: '', link: 'https://x/app/f/' + TK, template: 'Hey {name}! {name} again. {link}' });
  assert.equal(c, 'Hey there! there again. https://x/app/f/' + TK);
  assert.ok(!recRequestMessage({ name: 'Dana', link: 'L', template: '{link}{link}' }).includes('{'));
});
test('the DM message has the form link and both ways to recommend', () => {
  const m = feedbackMessage({ name: 'Dana Example', url: 'https://unscrollable.studio/app/f/' + TK, profileUrl: REC });
  assert.ok(m.startsWith('Hey Dana,')); assert.ok(m.includes('/app/f/' + TK)); assert.ok(m.includes(REC)); assert.ok(/notification/i.test(m)); assert.ok(/More/.test(m) && /Recommend/.test(m)); assert.ok(!/[\u2013\u2014]/.test(m));
  const n = feedbackMessage({ name: '', url: 'https://x/app/f/' + TK, profileUrl: '' });
  assert.ok(n.startsWith('Hey there,')); assert.ok(/notification/i.test(n)); assert.ok(!/More/.test(n));
});
test('the reminder is shorter and asks only for what is still missing', () => {
  const a = reminderMessage({ name: 'Dana', url: 'https://x/app/f/' + TK, profileUrl: REC, answered: false, recState: 'none' });
  assert.ok(a.includes('/app/f/' + TK)); assert.ok(a.includes(REC));
  const b = reminderMessage({ name: 'Dana', url: 'https://x/app/f/' + TK, profileUrl: REC, answered: true, recState: 'asked' });
  assert.ok(!b.includes('/app/f/')); assert.ok(b.includes(REC));
  const d = reminderMessage({ name: 'Dana', url: 'https://x/app/f/' + TK, profileUrl: '', answered: true, recState: 'asked' });
  assert.ok(/recommendation/i.test(d) && !d.includes('/app/f/'));
  assert.equal(reminderMessage({ name: 'Dana', url: 'https://x/app/f/' + TK, profileUrl: REC, answered: true, recState: 'received' }), '');
  for (const s of [a, b, d]) assert.ok(!/[\u2013\u2014]/.test(s));
});
test('the founders view shows readable labels', () => {
  const v = feedbackView(cleanFeedbackAnswers(good({ useful: ['other'], useful_other: 'The tone' })).v);
  assert.ok(v.some((r) => /helped/i.test(r.label) && /The tone/.test(r.text)));
  assert.ok(v.every((r) => r.label && r.text));
});
test('who may be quoted: only with a yes, and only the name they allowed', () => {
  const base = { name: 'Dana Example', quote: 'Clear and kind.', quote_final: '' };
  assert.deepEqual(publicQuote({ ...base, permission: 'name' }), { text: 'Clear and kind.', by: 'Dana Example' });
  assert.deepEqual(publicQuote({ ...base, permission: 'first' }), { text: 'Clear and kind.', by: 'Dana' });
  assert.equal(publicQuote({ ...base, permission: 'private' }), null);
  assert.equal(publicQuote({ ...base, permission: '' }), null);
  assert.equal(publicQuote({ ...base, quote: '', permission: 'name' }), null);
  assert.equal(publicQuote({ ...base, permission: 'name', quote_final: 'Edited line.' }).text, 'Edited line.');
});
