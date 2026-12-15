// 1.9.40 The Refresh button (desktop sidebar and phone top bar): reload with fresh files, never sign out, ask first if a form is half filled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const field = (value, defaultValue = '') => ({ value, defaultValue });
function load(fields = [], extra = {}) {
  const calls = { reload: 0, unregistered: 0, deleted: [], asked: 0, listeners: {} };
  const doc = { querySelectorAll: (sel) => (/main/.test(sel) ? fields : []), addEventListener: (t, f) => { calls.listeners[t] = f; } };
  const win = { location: { reload: () => { calls.reload++; } }, document: doc, ...extra };
  win.navigator = { serviceWorker: { getRegistrations: () => Promise.resolve([{ unregister: () => { calls.unregistered++; return Promise.resolve(true); } }, { unregister: () => { calls.unregistered++; return Promise.resolve(true); } }]) } };
  win.caches = { keys: () => Promise.resolve(['a', 'b']), delete: (k) => { calls.deleted.push(k); return Promise.resolve(true); } };
  const ctx = { window: win, document: doc, navigator: win.navigator, caches: win.caches, Promise, setTimeout };
  runInNewContext(read('public/app/refresh.js'), ctx);
  return { R: win.UNSRefresh, calls, win };
}

test('a field the person typed in is a draft, an untouched one is not', () => {
  assert.equal(load([field('')]).R.hasDraft(), false);
  assert.equal(load([field('   ')]).R.hasDraft(), false);
  assert.equal(load([field('Hello', 'Hello')]).R.hasDraft(), false, 'a value the page put there itself is not a draft');
  assert.equal(load([field('Hello there', 'Hello')]).R.hasDraft(), true);
  assert.equal(load([field('typed', '')]).R.hasDraft(), true);
  assert.equal(load([]).R.hasDraft(), false);
});
test('refresh clears the saved app files and the service worker, then reloads', async () => {
  const { R, calls } = load();
  await R.run(() => true);
  assert.equal(calls.unregistered, 2); assert.deepEqual(calls.deleted, ['a', 'b']); assert.equal(calls.reload, 1);
});
test('with a half filled form it asks first, and does nothing on No', async () => {
  const { R, calls } = load([field('typed', '')]);
  let asked = 0;
  assert.equal(await R.run(() => { asked++; return false; }), false);
  assert.equal(asked, 1); assert.equal(calls.reload, 0); assert.equal(calls.unregistered, 0);
  assert.equal(await R.run(() => { asked++; return true; }), true);
  assert.equal(calls.reload, 1);
});
test('with nothing typed it never asks', async () => {
  const { R, calls } = load([field('')]);
  let asked = 0; await R.run(() => { asked++; return false; });
  assert.equal(asked, 0); assert.equal(calls.reload, 1);
});
test('a failing cache clean still reloads, and two fast taps reload once', async () => {
  const { R, calls, win } = load();
  win.caches.keys = () => Promise.reject(new Error('nope'));
  const a = R.run(() => true), b = R.run(() => true);
  await Promise.all([a, b]);
  assert.equal(calls.reload, 1);
});
test('it never touches the sign in: no cookie, no storage, no sign out call', () => {
  const src = read('public/app/refresh.js');
  assert.ok(!/cookie|localStorage|sessionStorage|signout|logout|fetch\(|XMLHttpRequest/i.test(src));
});
test('both buttons are in the page: the sidebar brand row and the phone top bar, with a name for screen readers', () => {
  const html = read('public/app/index.html');
  assert.equal((html.match(/data-act="refreshapp"/g) || []).length, 2);
  assert.ok(/<div class="brand">[^]*?data-act="refreshapp"[^]*?<\/div><nav/.test(html), 'in the brand row');
  assert.ok(/<div class="topbar">[^]*?data-act="refreshapp"[^]*?<\/div>\n/.test(html), 'in the top bar');
  for (const m of html.match(/<button[^>]*data-act="refreshapp"[^>]*>/g)) assert.ok(/aria-label="Refresh"/.test(m) && /title="Refresh"/.test(m) && /type="button"/.test(m), m);
  assert.ok(/<svg[^>]*aria-hidden="true"/.test(html.match(/data-act="refreshapp"[^]*?<\/button>/)[0]), 'the icon is hidden from screen readers');
  assert.ok(/<script src="\/app\/refresh.js"><\/script>[^]*<script src="\/app\/js\/boot.js">/.test(html), 'it loads before the app, so it works even if the app fails to start');
});
test('the styles: a real tap size on the phone, and the spin respects reduced motion', () => {
  const css = read('public/app/app.css');
  assert.ok(/\.rfbtn\b/.test(css));
  assert.ok(/@media \(max-width:860px\)\s*\{[^}]*\.topbar \.rfbtn\{[^}]*(min-)?width:4\dpx/.test(css.replace(/\n/g, ' ')) || /\.topbar \.rfbtn\{[^}]*width:4\dpx/.test(css), 'at least 40px on the phone');
  assert.ok(/prefers-reduced-motion[^}]*\.rfbtn/.test(css.replace(/\n/g, ' ')), 'no spin for reduced motion');
});
test('the file is a core file, so a stale app can still refresh', () => {
  const b = read('scripts/build-assets.mjs');
  assert.ok(/ROOT_FILES = \[[^\]]*'refresh\.js'/.test(b) && /CORE_BASE = \[[^\]]*'\/app\/refresh\.js'/.test(b));
});
test('the phone app header has the button too, left of the account circle, with a 44px tap size', () => {
  const phone = read('public/app/js/phone.js'), css = read('public/app/app.css');
  assert.ok(/<button[^>]*class="rfbtn"[^>]*data-act="refreshapp"[^>]*aria-label="Refresh"[^>]*>[^]*?<\/button><button[^>]*class="mav"/.test(phone), 'before the account button');
  assert.ok(/aria-hidden="true"/.test(phone.match(/data-act="refreshapp"[^]*?<\/button>/)[0]));
  assert.ok(/#mtop \.rfbtn\{[^}]*width:44px/.test(css) && /#mtop \.mav\{margin-left:\d+px\}/.test(css), 'tap size, and the account circle no longer pushes alone');
});
