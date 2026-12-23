// 1.9.50 Every action shows it is working: the button shows a spinner and ignores a second press, and a thin bar runs along the top.
// Pure rules in public/app/js/busyview.js (when the bar shows, when to say "still working"), plus guards on api.js, boot.js and app.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/busyview.js'), ctx);
const B = ctx.window.UNSBusy;
const J = (x) => JSON.parse(JSON.stringify(x));

test('the module loads without a page and offers the rules', () => {
  assert.ok(B, 'window.UNSBusy exists');
  for (const f of ['view', 'text', 'tracker']) assert.equal(typeof B[f], 'function', f);
});

test('nothing in flight shows nothing', () => {
  assert.deepEqual(J(B.view([], 1000)), { bar: false, slow: false, n: 0 });
});

test('a save or send (a write) shows the bar after 150 ms, not before', () => {
  assert.equal(B.view([{ t0: 1000, write: true }], 1100).bar, false);
  assert.equal(B.view([{ t0: 1000, write: true }], 1150).bar, true);
});

test('a plain screen load (a read) waits 600 ms so quick loads do not flash the bar', () => {
  assert.equal(B.view([{ t0: 1000, write: false }], 1500).bar, false);
  assert.equal(B.view([{ t0: 1000, write: false }], 1600).bar, true);
});

test('after 8 seconds it says it is still working, for a read or a write', () => {
  assert.equal(B.view([{ t0: 0, write: true }], 7999).slow, false);
  assert.equal(B.view([{ t0: 0, write: true }], 8000).slow, true);
  assert.equal(B.view([{ t0: 0, write: false }], 8000).slow, true);
});

test('the number counts every request in flight', () => {
  assert.equal(B.view([{ t0: 0, write: true }, { t0: 10, write: false }, { t0: 20, write: false }], 50).n, 3);
});

test('the words are short and plain, with no em dash', () => {
  assert.equal(B.text({ bar: false, slow: false, n: 0 }), '');
  assert.equal(B.text({ bar: true, slow: false, n: 1 }), 'Working');
  const s = B.text({ bar: true, slow: true, n: 1 });
  assert.match(s, /still working/i);
  assert.match(s, /slow/i);
  assert.ok(!/\u2014/.test(s));
});

test('the tracker counts begin and end, and an end for an unknown or repeated id does nothing', () => {
  const t = B.tracker();
  const a = t.begin('POST', 0), b = t.begin('GET', 0);
  assert.notEqual(a, b);
  assert.equal(t.view(200).n, 2);
  assert.equal(t.view(200).bar, true, 'the write shows the bar at 200 ms');
  t.end(a); t.end(a); t.end('nope'); t.end(undefined);
  assert.equal(t.view(200).n, 1);
  assert.equal(t.view(200).bar, false, 'the read has not reached 600 ms');
  t.end(b);
  assert.equal(t.view(10000).n, 0);
});

test('every method that changes something counts as a write, in any letter case', () => {
  const t = B.tracker();
  for (const m of ['POST', 'put', 'Patch', 'DELETE']) t.begin(m, 0);
  assert.equal(t.view(150).bar, true);
  const g = B.tracker(); g.begin('get', 0); g.begin(undefined, 0); g.begin(42, 0);
  assert.equal(g.view(300).bar, false, 'reads and odd values are reads');
});

test('a request that never ended is forgotten after six minutes so the bar can never stick', () => {
  const t = B.tracker();
  t.begin('POST', 0);
  assert.equal(t.view(5 * 60000).bar, true);
  assert.deepEqual(J(t.view(6 * 60000 + 1)), { bar: false, slow: false, n: 0 });
});

test('bad input never throws', () => {
  for (const bad of [null, undefined, 5, 'x', {}, [null], [{}], [{ t0: 'a' }], [{ t0: NaN, write: true }]]) {
    assert.doesNotThrow(() => B.view(bad, 1000));
    assert.doesNotThrow(() => B.view(bad, undefined));
  }
  assert.equal(B.view(null, 5).n, 0);
  assert.doesNotThrow(() => B.text(null));
  assert.doesNotThrow(() => B.text({}));
});

test('the tracker keeps at most 200 requests, so a runaway loop cannot grow it', () => {
  const t = B.tracker();
  for (let i = 0; i < 500; i++) t.begin('POST', 0);
  assert.ok(t.view(10).n <= 200);
});

/* wiring: the page really uses it */
test('api.js tells the busy module when a request starts and ends, even when it fails', () => {
  const s = rd('public/app/js/api.js');
  assert.match(s, /UNSBusy/);
  assert.match(s, /\.begin\(/);
  assert.match(s, /\.end\(/);
  /* the end must run on success and on failure */
  assert.match(s, /then\(function \(x\) \{[\s\S]{0,400}\}, function \(e\) \{[\s\S]{0,200}stopBusy|finally|stopBusy/);
});

test('busyview.js is in the later list, after api.js (api.js only asks for it when a request starts and works without it), and is in the service worker list', () => {
  const b = rd('public/app/js/boot.js');
  const m = b.match(/var LATER = \[([^\]]*)\]/);
  assert.ok(m, 'LATER list');
  const l = m[1].split(',').map((x) => x.trim().replace(/'/g, ''));
  assert.ok(l.indexOf('busyview.js') >= 0, 'busyview.js is listed');
  assert.ok(l.indexOf('busyview.js') > l.indexOf('api.js'), 'busyview.js comes after api.js');
  assert.match(rd('public/app/sw.js'), /\/app\/js\/busyview\.js'/);
});

test('the button and the bar have styles, and they respect reduced motion', () => {
  const c = rd('public/app/app.css');
  assert.match(c, /\[aria-busy="true"\]/);
  assert.match(c, /#uns-bar/);
  assert.match(c, /@keyframes uns-spin/);
  assert.match(c, /@keyframes uns-bar/);
  assert.match(c, /prefers-reduced-motion[^{]*\{[^}]*(uns-spin|\[aria-busy)/);
});

test('the glue swallows a second press on a busy button and never marks nav, fold or theme clicks', () => {
  const s = rd('public/app/js/busyview.js');
  assert.match(s, /aria-busy/);
  assert.match(s, /stopImmediatePropagation/);
  assert.match(s, /\}, true\);/, 'a capture listener, so it runs before the app handler');
});

test('moving around the app is not a spinner button: nav, fold, theme, tabs and the like only get the top bar', () => {
  for (const a of ['nav', 'fold', 'rail', 'acct', 'door', 'theme', 'menu', 'reset', 'acctab']) assert.equal(B.markable(a), false, a);
  for (const a of ['skmake', 'headsave', 'pwsave', 'lipics', 'publish']) assert.equal(B.markable(a), true, a);
  for (const bad of [null, undefined, '', 5, {}]) assert.equal(B.markable(bad), false);
});
