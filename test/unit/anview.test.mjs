// 1.9.19 (kept in 1.9.45): which live posts still need numbers, how full a progress bar is, and that the rules load before the screen.
// The cards, verdict words and chart rules are in anrules.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/anview.js'), ctx);
const A = ctx.window.UNSAnView;
const D = {
  results: { posts: [{ id: 'a', numbers: { impressions: 10 } }, { id: 'b', numbers: null }, { id: 'c' }] }
};

test('live posts split into with numbers and still need numbers, order kept', () => {
  const s = A.splitNumbers(D.results.posts);
  assert.equal(s.done.map((p) => p.id).join(','), 'a');
  assert.equal(s.missing.map((p) => p.id).join(','), 'b,c');
  assert.equal(A.splitNumbers(null).missing.length, 0);
});
test('progress toward the daily target, 0 to 100', () => {
  assert.equal(A.fill(0, 25), 0); assert.equal(A.fill(10, 25), 40); assert.equal(A.fill(40, 25), 100); assert.equal(A.fill(3, 0), 0);
});
test('the rules load before the screen, and the service worker keeps both', () => {
  const boot = rd('public/app/js/boot.js'), sw = rd('public/app/sw.js');
  assert.ok(boot.indexOf("'anview.js'") >= 0 && boot.indexOf("'anview.js'") < boot.indexOf("'analytics.js'"));
  assert.ok(sw.includes("'/app/js/anview.js'"));
});

test('every script the app loads is valid JavaScript (a stray quote in a release note broke the whole app once)', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { Script } = await import('node:vm');
  const dir = new URL('../../public/app/js/', import.meta.url);
  const bad = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    try { new Script(readFileSync(new URL(f, dir), 'utf8'), { filename: f }); } catch (e) { bad.push(f + ': ' + e.message); }
  }
  assert.deepEqual(bad, []);
});
