// 1.9.19: the Analytics screen shows one block at a time, chosen with pills. Pure rules: which pills, which one opens,
// the alert number on each pill, which live posts still need numbers, and how full a progress bar is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/anview.js'), ctx);
const A = ctx.window.UNSAnView;
const D = {
  tasks: { late: 2, open: 4 }, followups: { overdue: 3, due_today: 1 }, clients: { overdue_checkin: 1 }, inbox: { unread: 5 },
  results: { posts: [{ id: 'a', numbers: { impressions: 10 } }, { id: 'b', numbers: null }, { id: 'c' }] }
};

test('six pills, Today first', () => {
  assert.equal(A.PILLS.map((p) => p[0]).join(','), 'today,posts,leads,tasks,clients,other');
});
test('the open pill: a remembered one if it is real, else Today', () => {
  assert.equal(A.pick('leads'), 'leads');
  assert.equal(A.pick('nonsense'), 'today');
  assert.equal(A.pick(null), 'today');
  assert.equal(A.pick('__proto__'), 'today');
});
test('each pill carries how many things need us', () => {
  assert.equal(A.badge('today', D), 5);     // 2 late tasks + 3 overdue follow-ups
  assert.equal(A.badge('posts', D), 2);     // two live posts without numbers
  assert.equal(A.badge('leads', D), 3);     // overdue follow-ups
  assert.equal(A.badge('tasks', D), 2);
  assert.equal(A.badge('clients', D), 1);
  assert.equal(A.badge('other', D), 5);     // unread inbox
  assert.equal(A.badge('today', {}), 0, 'missing data counts as nothing');
});
test('live posts split into with numbers and still need numbers, order kept', () => {
  const s = A.splitNumbers(D.results.posts);
  assert.equal(s.done.map((p) => p.id).join(','), 'a');
  assert.equal(s.missing.map((p) => p.id).join(','), 'b,c');
  assert.equal(A.splitNumbers(null).missing.length, 0);
});
test('progress toward the daily target, 0 to 100', () => {
  assert.equal(A.fill(0, 25), 0); assert.equal(A.fill(10, 25), 40); assert.equal(A.fill(40, 25), 100); assert.equal(A.fill(3, 0), 0);
});
test('the screen uses the pills and loads the rules first', () => {
  const a = rd('public/app/js/analytics.js'), boot = rd('public/app/js/boot.js'), sw = rd('public/app/sw.js');
  assert.ok(/V\.PILLS/.test(a) && /data-act="anpill"/.test(a), 'pills on the screen');
  assert.ok(boot.indexOf("'anview.js'") >= 0 && boot.indexOf("'anview.js'") < boot.indexOf("'analytics.js'"));
  assert.ok(sw.includes("'/app/js/anview.js'"));
});
