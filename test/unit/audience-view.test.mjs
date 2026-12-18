// 1.9.47 Audience on the client tab: the rules the screen uses (groups, labels, period line, file to base64). Pure, no page needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = { window: {} };
runInNewContext(readFileSync(new URL('../../public/app/js/anview.js', import.meta.url), 'utf8'), ctx);
const A = ctx.window.UNSAnView;
const J = (x) => JSON.parse(JSON.stringify(x));
const L = [
  { cat: 'industry', value: 'IT Services', pct: 15, small: false },
  { cat: 'location', value: 'Copenhagen', pct: 8, small: false },
  { cat: 'location', value: 'Amsterdam', pct: 0.5, small: true },
  { cat: 'location', value: 'Berlin', pct: 4, small: false },
  { cat: 'seniority', value: 'Senior', pct: 35, small: false }
];

test('groups follow a fixed order, with plain titles, and skip empty categories', () => {
  const g = J(A.audienceGroups(L));
  assert.deepEqual(g.map((x) => x.cat), ['location', 'industry', 'seniority']);
  assert.equal(g[0].title, 'Where they are');
  assert.ok(g.every((x) => x.title && x.rows.length));
});

test('rows are biggest first, with the share as words and a bar width on a scale that never makes a small share look big', () => {
  const loc = J(A.audienceGroups(L)).find((x) => x.cat === 'location');
  assert.deepEqual(loc.rows.map((r) => r.value), ['Copenhagen', 'Berlin', 'Amsterdam']);
  assert.deepEqual(loc.rows.map((r) => r.text), ['8%', '4%', 'Under 1%']);
  assert.deepEqual(loc.rows.map((r) => r.w), [80, 40, 5]);   // the scale tops out at 10% unless a share is bigger
  const tiny = J(A.audienceGroups([{ cat: 'company', value: 'A', pct: 0.5, small: true }, { cat: 'company', value: 'B', pct: 0.5, small: true }]))[0];
  assert.ok(tiny.rows.every((r) => r.w <= 5), 'a list of only small shares does not fill the bars');
  const big = J(A.audienceGroups([{ cat: 'seniority', value: 'S', pct: 40, small: false }, { cat: 'seniority', value: 'E', pct: 20, small: false }]))[0];
  assert.deepEqual(big.rows.map((r) => r.w), [100, 50]);
});

test('only the top few show unless more are asked for, and the count of the rest is known', () => {
  const many = []; for (let i = 0; i < 9; i++) many.push({ cat: 'location', value: 'P' + i, pct: 20 - i, small: false });
  const g = J(A.audienceGroups(many, 5))[0];
  assert.equal(g.rows.length, 5); assert.equal(g.more, 4);
  const all = J(A.audienceGroups(many, 50))[0];
  assert.equal(all.rows.length, 9); assert.equal(all.more, 0);
});

test('odd input never throws: not a list, junk rows, bad numbers, unknown categories', () => {
  for (const x of [null, undefined, 5, 'x', {}, [null, 1, 'a', {}, { cat: 'location' }, { cat: 'location', value: 'A', pct: 'x' }, { cat: 'nope', value: 'A', pct: 5 }, { cat: 'location', value: 'B', pct: NaN }, { cat: 'location', value: 'C', pct: -2 }, { cat: 'location', value: 'D', pct: 900 }]]) {
    const g = J(A.audienceGroups(x));
    assert.ok(Array.isArray(g));
    for (const gr of g) for (const r of gr.rows) assert.ok(r.w >= 0 && r.w <= 100 && typeof r.text === 'string');
  }
  assert.equal(J(A.audienceGroups(null)).length, 0);
});

test('text from the file stays text and is cut to a safe length', () => {
  const g = J(A.audienceGroups([{ cat: 'job title', value: '<b>x</b>' + 'y'.repeat(300), pct: 3, small: false }]))[0];
  assert.ok(g.rows[0].value.startsWith('<b>x</b>') && g.rows[0].value.length <= 80);
});

test('the period line is plain, and says so when the file had no dates', () => {
  assert.equal(A.audiencePeriod({ from: '2026-07-01', to: '2026-12-18' }), '1 Jul to 18 Dec 2026');
  assert.equal(A.audiencePeriod({ from: '2025-12-30', to: '2026-01-02' }), '30 Dec 2025 to 2 Jan 2026');
  assert.equal(A.audiencePeriod({ from: null, to: null }), 'dates not in the file');
  for (const x of [null, undefined, 5, {}, { from: 'x', to: 'y' }, { from: '2026-13-45', to: '2026-12-18' }]) assert.equal(typeof A.audiencePeriod(x), 'string');
});

test('hasAudience is true only for a saved audience with at least one row', () => {
  assert.equal(A.hasAudience(null), false); assert.equal(A.hasAudience({}), false);
  assert.equal(A.hasAudience({ viewers: [], followers: [] }), false);
  assert.equal(A.hasAudience({ viewers: [{ cat: 'location', value: 'A', pct: 1 }], followers: [] }), true);
});

test('bytes to base64 match the real thing, empty and very large (no stack overflow)', () => {
  assert.equal(A.b64(new Uint8Array(0)), '');
  const all = new Uint8Array(256); for (let i = 0; i < 256; i++) all[i] = i;
  assert.equal(A.b64(all), Buffer.from(all).toString('base64'));
  const big = new Uint8Array(70000); for (let i = 0; i < big.length; i++) big[i] = (i * 31) & 255;
  assert.equal(A.b64(big), Buffer.from(big).toString('base64'));
});

test('the file picker only accepts a file that is small enough and is an xlsx, before anything is sent', () => {
  assert.equal(A.audienceFileOk({ name: 'a.xlsx', size: 20000 }), '');
  assert.match(A.audienceFileOk({ name: 'a.csv', size: 20000 }), /xlsx/i);
  assert.match(A.audienceFileOk({ name: 'a.xlsx', size: 200000 }), /big/i);
  assert.match(A.audienceFileOk({ name: 'a.xlsx', size: 0 }), /empty/i);
  assert.match(A.audienceFileOk(null), /file/i);
});
