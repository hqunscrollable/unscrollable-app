// 1.9.18: the Posts screen leads with what needs action. One summary of the list, worked out in the page from the posts it already has,
// so the header, the filter tiles and the Coming up panel never disagree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/editorview.js'), ctx);
const E = ctx.window.UNSEditor;
const T = '2026-12-01';
const P = [
  { id: 'a', status: 'draft', scheduled_date: '2026-12-02', title: 'A' },
  { id: 'b', status: 'feedback', scheduled_date: null, title: 'B' },
  { id: 'c', status: 'review', scheduled_date: '2026-11-28', title: 'C' },            // past its date
  { id: 'd', status: 'approved', scheduled_date: '2026-12-08', title: 'D' },           // the 7th day still counts
  { id: 'e', status: 'scheduled', scheduled_date: '2026-12-09', title: 'E' },          // 8 days out: not due in 7
  { id: 'f', status: 'published', published_at: '2026-11-30T10:00:00Z', title: 'F' },
  { id: 'g', status: 'published', published_at: '2026-10-01T10:00:00Z', title: 'G' },  // older than 30 days
  { id: 'h', status: 'published', scheduled_date: '2026-11-20', published_at: null, title: 'H' }
];

test('the summary counts each filter the same way the filter tiles do', () => {
  const s = E.postsSummary(P, T);
  assert.equal(s.all, 8); assert.equal(s.us, 2); assert.equal(s.client, 1); assert.equal(s.ready, 2); assert.equal(s.live, 3);
});
test('due in 7 days, past their date and no date match the Analytics rules', () => {
  const s = E.postsSummary(P, T);
  assert.equal(s.due7, 2); assert.equal(s.late, 1); assert.equal(s.noDate, 1); assert.equal(s.live30, 1);   // only F: G is older, H has no publish time
});
test('Coming up: past their date first, then by date, published posts never in it', () => {
  const ids = E.postsSummary(P, T).upcoming.map((p) => p.id).join(',');
  assert.equal(ids, 'c,a,d');
});
test('an empty or broken list does not throw', () => {
  const s = E.postsSummary(null, T);
  assert.equal(s.all, 0); assert.equal(s.upcoming.length, 0);
  assert.equal(E.postsSummary([{ status: 'draft', scheduled_date: '2026-02-31' }], T).noDate, 1);   // not a real date
});
test('the focus line leads with what needs us, in plain words', () => {
  assert.equal(E.focusLine(E.postsSummary(P, T)), '2 need us. 1 past its date. 2 due in the next 7 days.');
  assert.equal(E.focusLine(E.postsSummary([{ status: 'draft', scheduled_date: '2026-12-03' }], T)), '1 needs us. 1 due in the next 7 days.');
  assert.equal(E.focusLine(E.postsSummary([{ status: 'published', published_at: '2026-11-30' }], T)), 'Nothing needs us right now.');
  assert.equal(E.focusLine(E.postsSummary([{ status: 'review', scheduled_date: '2026-12-20' }], T)), 'Nothing needs us right now. 1 waiting on the client.');
  assert.ok(!/—/.test(E.focusLine(E.postsSummary(P, T))), 'no em dashes');
});
test('live posts fold to three per person, except on the Published filter or when opened', () => {
  assert.equal(E.liveShown(12, 'all', false), 3);
  assert.equal(E.liveShown(2, 'all', false), 2);
  assert.equal(E.liveShown(12, 'all', true), 12);
  assert.equal(E.liveShown(12, 'live', false), 12);
});
test('the Posts screen uses the summary and drops the separate numbers strip', () => {
  const d = rd('public/app/js/delivery.js'), a = rd('public/app/js/analytics.js');
  assert.ok(/E\.postsSummary\(/.test(d) && /E\.focusLine\(/.test(d), 'header and tiles from one summary');
  assert.ok(!/wrap\('posts'/.test(a), 'no Numbers strip above Posts');
  assert.ok(/class="pb-side/.test(d), 'a side panel for the space on a computer');
});
test('the View as switch (Back end or Client door) is gone from the menu, and nothing breaks without it', () => {
  const html = rd('public/app/index.html'), core = rd('public/app/js/core.js');
  assert.ok(!/seg-door/.test(html) && !/View as/.test(html), 'no View as in the menu');
  assert.ok(/if\(\$\('seg-door'\)\)/.test(core), 'the menu code does not need it');
});
