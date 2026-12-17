// 1.9.45 Analytics cards: the rules every number passes before it is a card (see the rubric in STATUS notes).
// Pure rules in public/app/js/anview.js, tested through the same sandbox the browser uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/anview.js'), ctx);
const V = ctx.window.UNSAnView;
const J = (x) => JSON.parse(JSON.stringify(x));   // the rules run in their own sandbox, so compare plain copies

test('four areas, each with its question, and every card id belongs to exactly one area', () => {
  assert.equal(V.AREAS.map((a) => a.id).join(','), 'outreach,content,work,clients');
  assert.ok(V.AREAS.every((a) => a.q.endsWith('?') && a.go && a.ids.length >= 3 && a.ids.length <= 5), 'a question, a place to go, three to five cards');
  const all = V.AREAS.flatMap((a) => a.ids);
  assert.equal(new Set(all).size, all.length);
  for (const id of all) assert.ok(V.CARDS[id] && V.CARDS[id].label && V.CARDS[id].what, id + ' has a label and a plain sentence');
});

test('things to clear: none is All clear, one or two is Watch, three or more is Needs us', () => {
  assert.deepEqual([V.snapTone(0).word, V.snapTone(0).key], ['All clear', 'good']);
  assert.equal(V.snapTone(1).word, 'Watch'); assert.equal(V.snapTone(2).word, 'Watch');
  assert.deepEqual([V.snapTone(3).word, V.snapTone(3).key], ['Needs us', 'bad']);
  assert.equal(V.snapTone(500).word, 'Needs us');
  for (const bad of [null, undefined, 'x', NaN, -4, {}]) assert.equal(V.snapTone(bad).word, 'All clear', 'junk counts as nothing');
});

test('things to grow: five percent or more up is Going up, within five is Steady, five or more down is Slipping, and never red', () => {
  assert.equal(V.trend(105, 100, 50).word, 'Going up'); assert.equal(V.trend(105, 100, 50).pct, 5);
  assert.equal(V.trend(104, 100, 50).word, 'Steady');
  assert.equal(V.trend(96, 100, 50).word, 'Steady');
  assert.equal(V.trend(95, 100, 50).word, 'Slipping'); assert.equal(V.trend(95, 100, 50).pct, -5);
  assert.notEqual(V.trend(1, 1000, 5000).key, 'bad', 'a quiet week is not an emergency');
  assert.equal(V.trend(1, 1000, 5000).tone, 'warn');
  assert.equal(V.trend(5, 5, 10).word, 'Steady');
});

test('too few events behind a number: it says so instead of a percent', () => {
  const t = V.trend(9, 3, 9);
  assert.equal(t.word, 'Too early to say'); assert.equal(t.pct, null);
  assert.equal(V.trend(9, 3, 10).word, 'Going up', 'ten events is enough');
  assert.equal(V.trend(null, 4, 40).word, 'No numbers yet');
  assert.equal(V.trend(4, null, 40).word, 'Too early to say', 'nothing to compare with');
});

test('from none to something is up, none to none is steady, and nothing divides by zero', () => {
  const up = V.trend(12, 0, 12);
  assert.equal(up.word, 'Going up'); assert.equal(up.pct, null);
  assert.equal(V.trend(0, 0, 12).word, 'Steady');
  for (const a of [[0, 0, 0], [Infinity, 1, 99], [NaN, NaN, NaN], ['a', 'b', 'c'], [1e308, 1e-308, 100]]) {
    const t = V.trend(...a); assert.ok(typeof t.word === 'string' && (t.pct === null || Number.isFinite(t.pct)), JSON.stringify(a));
  }
});

test('the line under the number says what it is compared with, in plain words', () => {
  assert.equal(V.deltaText(V.trend(112, 100, 50), 30), '▲ Up 12% vs the 30 days before');
  assert.equal(V.deltaText(V.trend(97, 100, 50), 7), 'About the same as the 7 days before');
  assert.equal(V.deltaText(V.trend(80, 100, 50), 90), '▼ Down 20% vs the 90 days before');
  assert.equal(V.deltaText(V.trend(12, 0, 12), 30), '▲ Up from none in the 30 days before');
  assert.equal(V.deltaText(V.trend(3, 1, 4), 30), 'Too few to compare yet');
  assert.equal(V.deltaText(V.trend(null, null, 0), 30), 'No numbers yet');
  assert.equal(V.deltaText(null, 30), 'Right now');
  assert.ok(!new RegExp(String.fromCharCode(0x2014)).test(V.deltaText(V.trend(5, 1, 50), 30)), 'no long dash');
});

test('numbers are written the short way, and a missing number is never a zero', () => {
  assert.equal(V.fmt(312, ''), '312'); assert.equal(V.fmt(71200, 'K'), '71.2K'); assert.equal(V.fmt(950, 'K'), '950');
  assert.equal(V.fmt(1500000, 'K'), '1.5M'); assert.equal(V.fmt(41, '%'), '41%'); assert.equal(V.fmt(3.84, '%'), '3.8%');
  assert.equal(V.fmt(null, '%'), 'None yet'); assert.equal(V.fmt(undefined, ''), 'None yet'); assert.equal(V.fmt(NaN, ''), 'None yet');
  assert.equal(V.fmt(0, ''), '0', 'a real zero stays a zero');
});

test('chart bars: scaled to the biggest, never invisible, and nothing for no data', () => {
  assert.deepEqual(J(V.bars([0, 5, 10]).map((b) => b.h)), [6, 50, 100]);
  assert.equal(V.bars([0, 0, 0]).every((b) => b.h === 6), true);
  assert.deepEqual(J(V.bars([null, 4, null]).map((b) => b.h)), [6, 100, 6]);
  assert.equal(V.bars([1, 2]).pop().last, true);
  for (const junk of [null, undefined, 'x', {}, [], [null, null]]) assert.deepEqual(J(V.bars(junk)), [], 'no chart without a number');
});

test('Needs us now lists only what is above zero, biggest problems named plainly', () => {
  const d = { tasks: { late: 6 }, followups: { overdue: 4 }, posts: { by_status: { review: 1 } }, results: { posts: [{ numbers: null }, { numbers: null }, { numbers: { impressions: 3 } }] } };
  assert.deepEqual(J(V.needs(d).map((x) => [x.id, x.n])), [['late', 6], ['fu', 4], ['nonum', 2], ['wait', 1]]);
  assert.equal(V.needs({ tasks: { late: 0 }, followups: {}, posts: { by_status: {} } }).length, 0);
  assert.equal(V.needs(null).length, 0); assert.equal(V.needs({ tasks: { late: 'x' } }).length, 0);
});

test('cards for an area come from the server numbers, with no invented history', () => {
  const m = (v, p, n, s) => ({ v, p, n, s });
  const d = { periods: { ranges: { 30: { sent: m(312, 278, 590, [1, 2, 3]), acc: m(41, 40, 590, [40, null]), dm: m(47, 43, 90, [1]), call: m(7, 5, 12, [0, 1]) } } },
    tasks: {}, followups: {}, posts: { by_status: {} } };
  const c = V.cardsFor('outreach', d, 30);
  assert.deepEqual(J(c.map((x) => x.id)), ['sent', 'acc', 'dm', 'call']);
  assert.equal(c[0].big, '312'); assert.equal(c[0].tone.word, 'Going up'); assert.equal(c[0].delta, '▲ Up 12% vs the 30 days before');
  assert.equal(c[1].big, '41%'); assert.equal(c[1].tone.word, 'Steady');
  assert.equal(c[3].tone.word, 'Going up'); assert.equal(c[3].bars.length, 2);
  const w = V.cardsFor('work', { ...d, tasks: { late: 6 }, followups: { overdue: 0 } }, 30);
  const late = w.find((x) => x.id === 'late'), fu = w.find((x) => x.id === 'fu');
  assert.equal(late.big, '6'); assert.equal(late.tone.word, 'Needs us'); assert.equal(late.delta, 'Right now'); assert.deepEqual(J(late.bars), [], 'no fake chart for a right-now count');
  assert.equal(fu.tone.word, 'All clear');
  assert.deepEqual(J(V.cardsFor('nope', d, 30)), []); assert.deepEqual(J(V.cardsFor('outreach', null, 30)), []);
  assert.deepEqual(J(V.cardsFor('outreach', d, 999).map((x) => x.id)), ['sent', 'acc', 'dm', 'call'], 'an unknown range falls back to 30');
});

test('the range is 7, 30 or 90, whatever was saved', () => {
  assert.equal(V.pickRange('7'), 7); assert.equal(V.pickRange(90), 90); assert.equal(V.pickRange('30'), 30);
  for (const bad of [null, undefined, '5', 'x', '__proto__', 0, 91, {}]) assert.equal(V.pickRange(bad), 30);
});

test('the split by person only for numbers we really count by person', () => {
  const by = (v) => ({ 7: {}, 30: { sent: { v }, imp: { v: v * 100 }, acc: { v: 40 + v / 10 } } });
  const d = { periods: { by: { Tabish: by(30), Ali: by(20), Mehak: by(10) } }, tasks: { by_owner: { Tabish: { late: 3 }, Ali: { late: 2 }, Mehak: { late: 1 } } }, followups: { by_owner: { Tabish: { overdue: 1 }, Ali: { overdue: 0 }, Mehak: { overdue: 5 } } } };
  assert.deepEqual(J(V.byPerson('sent', d, 30).map((x) => [x.name, x.v])), [['Tabish', '30'], ['Mehak', '10'], ['Ali', '20']]);
  assert.equal(V.byPerson('imp', d, 30)[0].v, '3K');
  assert.equal(V.byPerson('late', d, 30).map((x) => x.v).join(','), '3,1,2');
  assert.equal(V.byPerson('fu', d, 30)[1].v, '5');
  assert.equal(V.byPerson('nonum', d, 30), null); assert.equal(V.byPerson('sent', null, 30), null); assert.equal(V.byPerson('sent', { periods: {} }, 30), null);
  assert.ok(V.byPerson('sent', d, 30).every((x) => x.w >= 0 && x.w <= 100));
});

test('the old pills are gone from the screen and the sliders are there', () => {
  const a = rd('public/app/js/analytics.js');
  assert.ok(!/data-act="anpill"/.test(a) && !/V\.PILLS/.test(a), 'no pills');
  assert.ok(/scroll-snap-type/.test(rd('public/app/app.css')), 'the rows slide with snap');
  assert.ok(/data-act="anrange"/.test(a) && /data-act="ancard"/.test(a) && /data-act="anback"/.test(a));
  assert.ok(/role="group" aria-label="Time range"/.test(a) && /role="group" aria-label="Whose numbers"/.test(a));
});

test('every word from the server goes through esc, no innerHTML, no long dashes', () => {
  const a = rd('public/app/js/analytics.js'), v = rd('public/app/js/anview.js');
  assert.ok(!/\.innerHTML\s*=/.test(a));
  assert.ok(!new RegExp(String.fromCharCode(0x2014)).test(a.slice(a.indexOf('1.9.45'))) && !new RegExp(String.fromCharCode(0x2014)).test(v), 'no long dash in the new code');
  const card = a.slice(a.indexOf('function cardHtml'), a.indexOf('function cardHtml') + 1800);
  assert.ok(/esc\(c\.label\)/.test(card) && /esc\(c\.big\)/.test(card) && /esc\(c\.delta\)/.test(card), 'card text is escaped');
});

test('made-up card ids never open anything or break the rules', () => {
  for (const id of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', '', null, undefined, 7, {}]) {
    assert.equal(V.byPerson(id, { periods: {} }, 30), null, String(id));
  }
  assert.deepEqual(J(V.cardsFor('__proto__', { periods: {} }, 30)), []);
  const a = rd('public/app/js/analytics.js');
  assert.ok(/hasOwnProperty\.call\(V\.CARDS, id\)/.test(a), 'the screen checks the id with hasOwnProperty, so __proto__ is not a card');
});

test('a client tab shows only the Content row, a founder or Everyone shows all four', () => {
  assert.equal(J(V.areasFor(true).map((a) => a.id)).join(','), 'content');
  assert.equal(J(V.areasFor(false).map((a) => a.id)).join(','), 'outreach,content,work,clients');
  assert.equal(J(V.areasFor(undefined).map((a) => a.id)).length, 4);
});

test('the client list is only ever id and name, and only real ones', () => {
  const xs = V.clientTabs({ client_list: [{ id: 'cl_1', name: 'Katarzyna Slezak' }, { id: 'a b', name: 'bad id' }, { id: 'cl_2' }, null, 7, { id: '__proto__', name: 'x' }, { id: 'cl_3', name: '<b>X</b>' }] });
  assert.equal(J(xs.map((c) => c.id)).join(','), 'cl_1,cl_3');
  assert.equal(xs[1].name, '<b>X</b>', 'plain text out, the screen escapes it');
  assert.equal(V.clientTabs(null).length, 0); assert.equal(V.clientTabs({ client_list: 'x' }).length, 0);
});

test('a tab key tells a founder, a client and junk apart', () => {
  assert.equal(V.clientOf('c:cl_1'), 'cl_1');
  for (const bad of ['c:', 'c:a b', 'c:../x', 'Ali', 'All', null, undefined, 5, 'c:' + 'x'.repeat(80)]) assert.equal(V.clientOf(bad), null, String(bad));
});

test('the screen has client tabs and asks the server with ?client=', () => {
  const a = rd('public/app/js/analytics.js');
  assert.ok(/V\.clientTabs\(/.test(a) && /'\/analytics\?client='/.test(a) && /class="av client/.test(a));
});
