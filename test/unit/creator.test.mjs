// Creator mode (1.9.1): blur private data so the app can be filmed. The rules are pure and tested here; the screen wiring is checked below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/creator.js'), ctx);
const R = ctx.window.UNSCreatorRules;
// a chain is the text node's parent first, then outward: [tag, 'class names']
const C = (...xs) => xs.map(([tag, cls]) => ({ tag, cls: (cls || '').split(' ').filter(Boolean) }));

test('rules are loaded without a page', () => assert.ok(R && typeof R.decide === 'function' && typeof R.splitDigits === 'function'));
test('unknown text is blurred by default', () => {
  assert.equal(R.decide(C(['div', 'd'], ['div', 'card'], ['main', 'main'])), 'blur');
  assert.equal(R.decide(C(['span'], ['p'], ['main', 'main'])), 'blur');
  assert.equal(R.decide(C(['a'], ['div'], ['main', 'main'])), 'blur');
});
test('screen titles, column heads, labels, buttons, pills and tabs stay readable', () => {
  for (const c of [C(['h1'], ['div', 'head']), C(['h2'], ['section', 'card']), C(['th'], ['tr']), C(['label', 'f'], ['div']), C(['button', 'btn sm'], ['div', 'row']),
    C(['span', 'pill'], ['div']), C(['button'], ['div', 'seg']), C(['div', 'sub'], ['div', 'head']), C(['div', 'empty'], ['div']), C(['span', 'eyebrow'], ['div'])]) assert.equal(R.decide(c), 'keep', JSON.stringify(c));
});
test('anything inside a record row or a private heading is blurred, even headings and links', () => {
  assert.equal(R.decide(C(['div', 't'], ['div', 'mn'], ['button', 'item'], ['div', 'list'])), 'blur');
  assert.equal(R.decide(C(['h2', 'priv'], ['div', 'card'])), 'blur');
  assert.equal(R.decide(C(['span'], ['h1', 'priv'], ['div', 'head'])), 'blur');
  assert.equal(R.decide(C(['div', 'sub priv'], ['div', 'head'])), 'blur');
  assert.equal(R.decide(C(['td'], ['tr'], ['tbody'])), 'blur');
  assert.equal(R.decide(C(['div', 'uf-tx'], ['div', 'uf-card'])), 'blur');
});
test('buttons and status pills inside a record stay readable, the record itself does not', () => {
  assert.equal(R.decide(C(['button', 'btn sm'], ['div', 'bcb'], ['div', 'item bc'])), 'keep');
  assert.equal(R.decide(C(['span', 'pill warn'], ['div', 'sd'], ['button', 'item'])), 'keep');
  assert.equal(R.decide(C(['div', 'mn'], ['button', 'item'])), 'blur');   // the record button's own text is a name
});
test('board column names and filter labels stay readable, bold names in other places do not', () => {
  assert.equal(R.decide(C(['b'], ['div', 'row'], ['div', 'card tight lcol'])), 'keep');
  assert.equal(R.decide(C(['div', 'ft'], ['div', 'fg'])), 'keep');
  assert.equal(R.decide(C(['b'], ['div'], ['div', 'pprog'])), 'blur');
  assert.equal(R.decide(C(['b'], ['div', 'mn'], ['div', 'row'], ['div', 'card'])), 'blur');
});
test('only action buttons stay readable; a button that shows a record, like a calendar entry, is blurred', () => {
  assert.equal(R.decide(C(['button', 'ce mut'], ['div', 'cd today'], ['div', 'cal-g'])), 'blur');
  assert.equal(R.decide(C(['button'], ['div', 'seg'])), 'keep');
  assert.equal(R.decide(C(['button', 'pchip on'], ['div', 'psteps'])), 'keep');
  assert.equal(R.decide(C(['button', 'btn pri'], ['div', 'row'])), 'keep');
});
test('banners are blurred: they can carry a name, like who approved a post', () => {
  assert.equal(R.decide(C(['div', 'banner'], ['div', 'card stack'])), 'blur');
});
test('label text is kept only when it is the label itself', () => {
  assert.equal(R.decide(C(['label', 'f'], ['div'])), 'keep');
  assert.equal(R.decide(C(['span'], ['label', 'f'])), 'blur');
});
test('splitDigits: numbers inside readable text are cut out to be blurred', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(R.splitDigits('Opened 3 times, last 27 Nov'))), [['t', 'Opened '], ['d', '3'], ['t', ' times, last '], ['d', '27'], ['t', ' Nov']]);
  assert.deepEqual(JSON.parse(JSON.stringify(R.splitDigits('12,840 impressions and 2.1%'))), [['d', '12,840'], ['t', ' impressions and '], ['d', '2.1%']]);
  assert.deepEqual(JSON.parse(JSON.stringify(R.splitDigits('No numbers'))), [['t', 'No numbers']]);
  assert.deepEqual(JSON.parse(JSON.stringify(R.splitDigits('PO-0042 at 09:30'))), [['t', 'PO-'], ['d', '0042'], ['t', ' at '], ['d', '09:30']]);
});

test('wiring: loaded on every page of the app, switched on before anything draws, remembered per device', () => {
  const boot = rd('public/app/js/boot.js'), sw = rd('public/app/sw.js'), early = rd('public/app/early.js'), css = rd('public/app/app.css'), cr = rd('public/app/js/creator.js');
  assert.ok(/SCRIPTS = \[[^\]]*'creator\.js'/.test(boot), 'boot.js loads creator.js');
  assert.ok(sw.includes("'/app/js/creator.js'"), 'the service worker caches creator.js');
  assert.ok(early.includes('uns_creator') && early.includes("classList.add('creator')"), 'early.js turns it on before the first draw');
  assert.ok(/html\.creator:not\(\.cm-ready\)[^{]*#main/.test(css), 'until the rules run, the screen stays hidden instead of showing real data');
  assert.ok(css.includes('.cm-b') && css.includes('.cm-d'), 'blur styles exist');
  assert.ok(cr.includes('MutationObserver') && cr.includes('#sheet') && cr.includes('title'), 'redraws, the side sheet and tooltips are covered');
  assert.ok(!cr.includes('innerHTML'), 'creator.js never builds HTML from text');
});
test('wiring: every heading that shows a record (name, title, client) is marked private', () => {
  const files = ['build.js', 'clients.js', 'delivery.js', 'intake.js', 'live.js', 'screens_a.js', 'screens_b.js', 'screens_d.js'];
  const ok = /esc\((t|longDay|i === 0|lab\(T_ST|st\[1\]|sec|q\.style|lab\(CT)/;   // screen titles, dates and fixed labels
  for (const f of files) {
    const src = rd('public/app/js/' + f);
    for (const m of src.matchAll(/<h[1-4](?![^>]*class="[^"]*priv)[^>]*>' ?\+ ?esc\(([^)]{0,30})/g)) assert.ok(ok.test('esc(' + m[1]), f + ': heading shows ' + m[1] + ' without class priv');
  }
  assert.ok(/head\(c\.name[^;]*priv|privHead\(head\(c\.name/.test(rd('public/app/js/clients.js')), 'the client page title and company are private');
});

// 1.9.13.1: creator mode on the phone, and the logo blurred too.
test('the phone has a creator mode switch and a badge while it is on', () => {
  const rd2 = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
  const phone = rd2('public/app/js/phone.js'), creator = rd2('public/app/js/creator.js');
  assert.ok(/data-act="creatorflip"/.test(phone) && /A\.creatorflip\s*=/.test(phone), 'a switch in the More list');
  assert.ok(/cm-badge/.test(phone), 'a badge in the phone header');
  assert.ok(/W\.UNSCreator\s*=\s*\{[^}]*on[^}]*set/.test(creator), 'creator.js lets other screens switch it');
});
test('creator mode blurs the logo and the name in the phone header, the sidebar and the top bar', () => {
  const css = readFileSync(new URL('../../public/app/app.css', import.meta.url), 'utf8');
  const rule = /html\.creator :is\(([^)]*)\)\{filter:blur/.exec(css);
  assert.ok(rule, 'one blur rule for the logo');
  for (const sel of ['#mtop .mmark', '#mtop > b', '#mtop .mav', '.side .brand', '.proto .grp > b']) assert.ok(rule[1].includes(sel), sel);
});
test('the phone More list stays readable: menu names and group headings are not private', () => {
  const ctx = { window: {} }; runInNewContext(readFileSync(new URL('../../public/app/js/creator.js', import.meta.url), 'utf8'), ctx);
  const d = ctx.window.UNSCreatorRules.decide;
  assert.equal(d([{ tag: 'span', cls: [] }, { tag: 'button', cls: [] }, { tag: 'div', cls: ['pcard', 'pmorelist'] }, { tag: 'div', cls: ['pmore'] }]), 'keep');
  assert.equal(d([{ tag: 'b', cls: [] }, { tag: 'div', cls: ['pgh'] }, { tag: 'div', cls: ['pmore'] }]), 'keep');
});
