// 1.9.36: the audit intake form. The lead opens a link, answers a few questions, the answers wait in Audits. Every name is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { INTAKE_QUESTIONS, cleanIntakeAnswers, intakeMessage, isIntakeToken, intakeToDoc } from '../../src/auditintake.js';

const good = () => ({ name: 'Sam Example', profile_url: 'https://www.linkedin.com/in/sam-example/', goal: 'both', reach: 'Fintech CTOs', offer: 'Cloud migrations', headline_now: 'Head of Engineering', proud: 'A post that got 200 reactions', tried: 'Posting weekly', contact: 'DM here' });

test('the questions are a fixed list with a key, a label and a type', () => {
  assert.ok(INTAKE_QUESTIONS.length >= 6 && INTAKE_QUESTIONS.length <= 12);
  for (const q of INTAKE_QUESTIONS) assert.ok(q.key && q.label && ['short', 'long', 'pick'].includes(q.type), q.key);
  assert.deepEqual(INTAKE_QUESTIONS.filter((q) => q.required).map((q) => q.key), ['name', 'profile_url', 'goal']);
});
test('good answers are kept and trimmed', () => {
  const r = cleanIntakeAnswers(good()); assert.ok(r.v, JSON.stringify(r));
  assert.equal(r.v.name, 'Sam Example'); assert.equal(r.v.goal, 'both');
});
test('the three required answers must be there', () => {
  for (const k of ['name', 'profile_url', 'goal']) { const a = good(); a[k] = '  '; assert.ok(cleanIntakeAnswers(a).err, k); }
  assert.ok(cleanIntakeAnswers(null).err); assert.ok(cleanIntakeAnswers([]).err); assert.ok(cleanIntakeAnswers('x').err);
});
test('the profile link must be a https LinkedIn link, the goal one of the choices', () => {
  const a = good(); a.profile_url = 'https://evil.example/in/x'; assert.ok(cleanIntakeAnswers(a).err);
  const b = good(); b.profile_url = 'javascript:alert(1)'; assert.ok(cleanIntakeAnswers(b).err);
  const c = good(); c.goal = 'hack'; assert.ok(cleanIntakeAnswers(c).err);
});
test('unknown keys are dropped, long text is cut, control characters go, HTML stays plain text', () => {
  const a = good(); a.evil = 'x'; a.__proto__ = { x: 1 }; a.offer = '<img src=x onerror=1>' + 'o'.repeat(5000); a.reach = 'r\u0000\u0007eal';
  const r = cleanIntakeAnswers(a).v;
  assert.ok(!('evil' in r)); assert.ok(r.offer.length <= 1500 && r.offer.startsWith('<img')); assert.equal(r.reach, 'real');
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
  assert.ok(d.big_point.text.includes('Fintech CTOs')); assert.ok(!/[—–]/.test(JSON.stringify(d)));
});

test('the Audits screen has the intake section and escapes what the lead typed', async () => {
  const { readFileSync } = await import('node:fs');
  const ui = readFileSync(new URL('../../public/app/js/delivery.js', import.meta.url), 'utf8');
  assert.ok(/data-act="dvainew"/.test(ui) && /U\.acts\.dvaistart/.test(ui) && /D\.adform\) \|\| D\.pendingOpen/.test(ui));
  assert.ok(/esc\(l\[0\] === 'goal'/.test(ui) && /esc\(a\.profile_url\)/.test(ui) && /esc\(cur\.message\)/.test(ui));
  const page = readFileSync(new URL('../../public/app/intake-link.js', import.meta.url), 'utf8');
  assert.ok(!/innerHTML/.test(page), 'the public page never uses innerHTML');
});
