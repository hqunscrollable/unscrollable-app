// 1.9.36: the audit intake form. The lead opens a link, answers a few questions, the answers wait in Audits. Every name is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { INTAKE_QUESTIONS, cleanIntakeAnswers, intakeMessage, isIntakeToken, intakeToDoc, intakeView } from '../../src/auditintake.js';

const good = () => ({ name: 'Sam Example', profile_url: 'https://www.linkedin.com/in/sam-example/', intent: ['audit', 'auditor'], goal: ['clients', 'known'], reach: ['founders', 'other'], reach_other: 'Fintech CTOs', offer: ['services'], feel: 3, tried: ['posting', 'nothing_yet'], stuck: ['time', 'reach'], headline_now: 'Head of Engineering', proud: 'A post that got 40 replies', contact: 'sam@example.com' });
const keys = (type) => INTAKE_QUESTIONS.filter((q) => q.type === type).map((q) => q.key);

test('the questions are a fixed list, one screen each, mostly taps', () => {
  assert.ok(INTAKE_QUESTIONS.length >= 8 && INTAKE_QUESTIONS.length <= 14);
  for (const q of INTAKE_QUESTIONS) assert.ok(q.key && q.label && ['short', 'long', 'pick', 'multi', 'scale'].includes(q.type), q.key);
  assert.ok(INTAKE_QUESTIONS.filter((q) => q.type === 'multi' || q.type === 'scale').length >= INTAKE_QUESTIONS.length / 2, 'mostly taps, not typing');
  assert.deepEqual(INTAKE_QUESTIONS.filter((q) => q.required).map((q) => q.key), ['name', 'profile_url', 'intent', 'goal']);
  assert.ok(keys('multi').includes('intent') && keys('multi').includes('goal'), 'intent and goal are multi select');
  assert.ok(new Set(INTAKE_QUESTIONS.map((q) => q.key)).size === INTAKE_QUESTIONS.length, 'keys are unique');
  assert.ok(!/[—–]/.test(JSON.stringify(INTAKE_QUESTIONS)), 'no long dashes in the wording');
});
test('what the person is here for is recorded, and the Ladder auditor is one of the choices', () => {
  const q = INTAKE_QUESTIONS.find((x) => x.key === 'intent');
  assert.ok(q.type === 'multi' && q.required && q.choices.some((c) => c[0] === 'auditor' && /Ladder/i.test(c[1])) && q.choices.some((c) => c[0] === 'audit'));
  assert.equal(cleanIntakeAnswers(good()).v.intent.join(), 'audit,auditor');
});
test('good answers are kept, multi answers are lists in the order of the choices', () => {
  const r = cleanIntakeAnswers(good()); assert.ok(r.v, JSON.stringify(r));
  assert.equal(r.v.name, 'Sam Example'); assert.deepEqual(r.v.goal, ['clients', 'known']); assert.equal(r.v.feel, 3);
  const a = good(); a.goal = ['known', 'clients', 'known']; assert.deepEqual(cleanIntakeAnswers(a).v.goal, ['clients', 'known'], 'repeats go, choice order kept');
});
test('the four required answers must be there, and a multi answer needs at least one pick', () => {
  for (const k of ['name', 'profile_url']) { const a = good(); a[k] = '  '; assert.ok(cleanIntakeAnswers(a).err, k); }
  for (const k of ['intent', 'goal']) { for (const bad of [[], '', undefined, null]) { const a = good(); a[k] = bad; assert.ok(cleanIntakeAnswers(a).err, k + ' ' + JSON.stringify(bad)); } }
  assert.ok(cleanIntakeAnswers(null).err); assert.ok(cleanIntakeAnswers([]).err); assert.ok(cleanIntakeAnswers('x').err);
});
test('the profile link must be a https LinkedIn link, every pick one of the choices', () => {
  const a = good(); a.profile_url = 'https://evil.example/in/x'; assert.ok(cleanIntakeAnswers(a).err);
  const b = good(); b.profile_url = 'javascript:alert(1)'; assert.ok(cleanIntakeAnswers(b).err);
  const c = good(); c.goal = ['hack']; assert.ok(cleanIntakeAnswers(c).err);
  const d = good(); d.goal = ['clients', 'hack']; assert.ok(cleanIntakeAnswers(d).err);
  const e = good(); e.goal = 'clients'; assert.ok(cleanIntakeAnswers(e).err, 'a multi answer must be a list');
  const f = good(); f.goal = [{ a: 1 }]; assert.ok(cleanIntakeAnswers(f).err);
});
test('too many picks are refused where the question has a limit', () => {
  const q = INTAKE_QUESTIONS.find((x) => x.type === 'multi' && x.max); assert.ok(q, 'some questions cap the picks');
  const a = good(); a[q.key] = q.choices.slice(0, q.max + 1).map((c) => c[0]); assert.ok(cleanIntakeAnswers(a).err);
});
test('the scale takes 1 to 5 or nothing', () => {
  for (const ok of [1, 3, 5, '4', undefined, '']) { const a = good(); a.feel = ok; assert.ok(cleanIntakeAnswers(a).v, String(ok)); }
  for (const bad of [0, 6, 2.5, 'x', [3], {}]) { const a = good(); a.feel = bad; assert.ok(cleanIntakeAnswers(a).err, JSON.stringify(bad)); }
  const a = good(); delete a.feel; assert.ok(!('feel' in cleanIntakeAnswers(a).v));
});
test('a write-in is kept only when Other is picked, and cut short', () => {
  const a = good(); assert.equal(cleanIntakeAnswers(a).v.reach_other, 'Fintech CTOs');
  const b = good(); b.reach = ['founders']; assert.ok(!('reach_other' in cleanIntakeAnswers(b).v));
  const c = good(); c.reach_other = 'x'.repeat(500); assert.ok(cleanIntakeAnswers(c).v.reach_other.length <= 100);
});
test('unknown keys are dropped, long text is cut, control characters go, HTML stays plain text', () => {
  const a = good(); a.evil = 'x'; a.__proto__ = { x: 1 }; a.proud = '<img src=x onerror=1>' + 'o'.repeat(5000); a.headline_now = 'r\u0000\u0007eal';
  const r = cleanIntakeAnswers(a).v;
  assert.ok(!('evil' in r)); assert.ok(r.proud.length <= 1500 && r.proud.startsWith('<img')); assert.equal(r.headline_now, 'real');
});
test('the message has the first name, the link, no long dashes', () => {
  const m = intakeMessage({ name: 'Dawood Sadiq', url: 'https://x.example/app/i/ii_' + 'a'.repeat(48) });
  assert.ok(m.startsWith('Hey Dawood') && m.includes('/app/i/ii_') && !/[—–]/.test(m));
  assert.ok(intakeMessage({ name: '', url: 'u' }).startsWith('Hey there'));
});
test('a token is ii_ then 48 hex', () => {
  assert.equal(isIntakeToken('ii_' + 'a1'.repeat(24)), true);
  for (const b of ['', 'ii_', 'ad_' + 'a'.repeat(48), 'ii_' + 'a'.repeat(47), 'II_' + 'a'.repeat(48), null, 5]) assert.equal(isIntakeToken(b), false);
});
test('answers turn into the start of an audit form', () => {
  const d = intakeToDoc(cleanIntakeAnswers(good()).v);
  assert.equal(d.person.name, 'Sam Example'); assert.equal(d.person.headline, 'Head of Engineering'); assert.ok(d.person.url.startsWith('https://www.linkedin.com/'));
  assert.ok(d.big_point.text.includes('Fintech CTOs') && d.big_point.text.includes('More inbound clients') && d.big_point.text.includes('Ladder'), d.big_point.text); assert.ok(!/[—–]/.test(JSON.stringify(d)));
});

test('the Audits screen has the intake section and escapes what the lead typed', async () => {
  const { readFileSync } = await import('node:fs');
  const ui = readFileSync(new URL('../../public/app/js/delivery.js', import.meta.url), 'utf8');
  assert.ok(/data-act="dvainew"/.test(ui) && /U\.acts\.dvaistart/.test(ui) && /D\.adform\) \|\| D\.pendingOpen/.test(ui));
  assert.ok(/esc\(a\.profile_url\)/.test(ui) && /esc\(cur\.message\)/.test(ui) && /cur\.view/.test(ui) && /esc\(v\.text\)/.test(ui));
  const page = readFileSync(new URL('../../public/app/intake-link.js', import.meta.url), 'utf8');
  assert.ok(!/innerHTML/.test(page), 'the public page never uses innerHTML');
});

test('the readable view for founders turns picks into the wording the lead saw, and shows write-ins', () => {
  const view = intakeView(cleanIntakeAnswers(good()).v);
  const by = Object.fromEntries(view.map((x) => [x.label, x.text]));
  assert.ok(/free look at my LinkedIn profile/i.test(by['Here for']) && /Ladder/.test(by['Here for']), JSON.stringify(by));
  assert.ok(by['Goal'].includes('More inbound clients') && by['Wants to reach'].includes('Fintech CTOs') && by['Feels about the profile today'].startsWith('3 of 5'), JSON.stringify(by));
  assert.ok(!view.some((x) => !x.text), 'no empty rows');
  assert.deepEqual(intakeView({}), []);
});
test('older answers (a single word for the goal) still show', () => {
  const view = intakeView({ name: 'Old Example', goal: 'both' });
  assert.ok(view.some((x) => x.label === 'Goal' && /clients/i.test(x.text) && /role/i.test(x.text)), JSON.stringify(view));
});
test('the public page asks one question per screen and sends the Ladder auditor link only as a plain link', async () => {
  const { readFileSync } = await import('node:fs');
  const js = readFileSync(new URL('../../public/app/intake-link.js', import.meta.url), 'utf8'), css = readFileSync(new URL('../../public/app/intake-link.css', import.meta.url), 'utf8');
  assert.ok(/rungcheck\.tabishhassan\.com/.test(js) && /noopener/.test(js), 'the Ladder auditor button opens safely');
  assert.ok(/href: AUDITOR,/.test(js) && !/AUDITOR\s*\+|\+\s*AUDITOR|encodeURIComponent/.test(js), 'the auditor address is used as it is: no answers or profile link added to it');
  assert.ok(/progressbar/.test(js) && /aria-pressed/.test(js) && /history\.pushState/.test(js), 'progress bar, toggle buttons, Back button works');
  assert.ok(/prefers-reduced-motion/.test(css) && /safe-area-inset-bottom/.test(css));
});

test('the public page is in the UNS design language, with nothing from the Hired Abroad survey look', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../../public/app/intake-link.css', import.meta.url), 'utf8'), html = readFileSync(new URL('../../public/app/intake-link.html', import.meta.url), 'utf8'), js = readFileSync(new URL('../../public/app/intake-link.js', import.meta.url), 'utf8');
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');   // comments may name what is not used
  assert.ok(!/gradient|box-shadow|text-shadow|drop-shadow/i.test(rules), 'UNS rules: no shadows, glows or gradients, depth from border and tint');
  assert.ok(/Plus Jakarta Sans/.test(css) && /Inter/.test(css) && /Plus\+Jakarta\+Sans/.test(html) && /family=Inter/.test(html), 'Plus Jakarta Sans and Inter');
  assert.ok(/#4A5BD6/i.test(css) && /#F1F3FF/i.test(css) && /#0F1115/i.test(css), 'the UNS periwinkle, wash and ink');
  for (const bad of ['Source Serif', 'DM Sans', 'DM+Sans', '#1E2A8C', '#543EC4', '#F7D45C', '#E6E2F9', 'Hired Abroad', 'Katarzyna']) assert.ok(!(css + html + js).includes(bad), 'no ' + bad);
  assert.ok(/intake-mark-on-brand\.svg/.test(js) && !/hook/i.test(js + html), 'the UNS teardrop mark, never the old hook');
});
