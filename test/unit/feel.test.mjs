// 1.9.32: a short buzz on taps, a double buzz on success, and a clear pop-up when something is saved or posted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
function node(tag) {
  const n = { tagName: String(tag).toUpperCase(), className: '', children: [], attrs: {}, on: {}, textContent: '', parentNode: null, disabled: false, style: {} };
  n.appendChild = (c) => { n.children.push(c); c.parentNode = n; return c; };
  n.removeChild = (c) => { n.children = n.children.filter((x) => x !== c); c.parentNode = null; };
  n.setAttribute = (k, v) => { n.attrs[k] = String(v); }; n.getAttribute = (k) => (k in n.attrs ? n.attrs[k] : null);
  n.hasAttribute = (k) => k in n.attrs;
  n.addEventListener = (e, f) => { (n.on[e] = n.on[e] || []).push(f); };
  n.closest = (sel) => { let x = n; while (x) { if (matches(x, sel)) return x; x = x.parentNode; } return null; };
  return n;
}
function matches(x, sel) {
  return sel.split(',').some((s) => { s = s.trim();
    if (s === 'button') return x.tagName === 'BUTTON';
    if (s === '[data-act]') return 'data-act' in x.attrs;
    if (s === '[role="button"]') return x.attrs.role === 'button';
    if (s === 'a.btn') return x.tagName === 'A' && x.className.split(' ').includes('btn');
    return false; });
}
function world({ vibrate = true, store = {} } = {}) {
  const calls = []; const body = node('body'); const listeners = {};
  const doc = { createElement: node, body, getElementById: (id) => body.children.find((c) => c.attrs.id === id) || null,
    addEventListener: (e, f) => { (listeners[e] = listeners[e] || []).push(f); } };
  const nav = vibrate ? { vibrate: (p) => { calls.push(p); return true; } } : {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  const win = { U: { toast() {} }, location: { origin: 'https://unscrollable.studio' } };
  runInNewContext(rd('public/app/js/feel.js'), { window: win, document: doc, navigator: nav, localStorage: ls, setTimeout: (f) => { win._t = f; return 1; }, clearTimeout() {} });
  return { F: win.UNSFeel, U: win.U, calls, body, doc, listeners, store, win };
}
const findCls = (n, cls, out = []) => { if (n.className && n.className.split(' ').includes(cls)) out.push(n); n.children.forEach((c) => findCls(c, cls, out)); return out; };
const allText = (n) => (n.textContent || '') + n.children.map(allText).join('');

test('patterns: a short tap, a double buzz for success, a longer one for a problem', () => {
  const { F } = world();
  assert.equal(F.pattern('tap'), 10);
  assert.deepEqual([...F.pattern('ok')], [12, 60, 12]);
  assert.deepEqual([...F.pattern('err')], [30, 40, 30]);
});
test('buzz vibrates on phones that can, and is quiet when turned off', () => {
  const w = world(); w.F.buzz('ok'); assert.equal(w.calls.length, 1);
  w.F.setEnabled(false); assert.equal(w.store['uns-haptic'], 'off'); w.F.buzz('ok'); assert.equal(w.calls.length, 1);
  w.F.setEnabled(true); w.F.buzz('tap'); assert.equal(w.calls.length, 2);
});
test('no vibration support (iPhone) never breaks anything', () => {
  const w = world({ vibrate: false });
  assert.equal(w.F.supported(), false); w.F.buzz('ok'); w.U.done('Saved');
  assert.equal(findCls(w.body, 'pop').length, 1);
});
test('a tap on a button buzzes, a tap on plain text or a disabled button does not', () => {
  const w = world(); const click = (t) => w.listeners.click.forEach((f) => f({ target: t }));
  const b = node('button'); click(b); assert.equal(w.calls.length, 1);
  const span = node('span'); b.appendChild(span); click(span); assert.equal(w.calls.length, 2, 'icon inside a button');
  const d = node('button'); d.disabled = true; click(d); assert.equal(w.calls.length, 2);
  click(node('p')); assert.equal(w.calls.length, 2);
  const a = node('div'); a.setAttribute('data-act', 'x'); click(a); assert.equal(w.calls.length, 3);
});
test('done: a success pop-up with a tick and the words, plus a double buzz', () => {
  const w = world(); w.U.done('Posted to LinkedIn');
  const p = findCls(w.body, 'pop')[0];
  assert.ok(p.className.includes('ok')); assert.match(allText(p), /Posted to LinkedIn/);
  assert.equal(p.attrs.role, 'status');
  assert.deepEqual([...w.calls[0]], [12, 60, 12]);
});
test('done goes away by itself, oops stays until closed', () => {
  const w = world(); w.U.done('Saved'); w.win._t(); assert.equal(findCls(w.body, 'pop').length, 0);
  w.U.oops('Not posted. LinkedIn said no.'); w.win._t && w.win._t();
  const p = findCls(w.body, 'pop')[0]; assert.ok(p && p.className.includes('err')); assert.equal(p.attrs.role, 'alert');
  const x = findCls(p, 'pop-x')[0]; x.on.click[0](); assert.equal(findCls(w.body, 'pop').length, 0);
});
test('a pop-up can carry one link, only to LinkedIn or inside the app', () => {
  const w = world();
  w.U.done('Posted', { link: 'https://www.linkedin.com/feed/update/urn:li:share:1', label: 'Open on LinkedIn' });
  const a = findCls(w.body, 'pop-a')[0]; assert.equal(a.attrs.href, 'https://www.linkedin.com/feed/update/urn:li:share:1');
  assert.equal(a.attrs.rel, 'noopener'); assert.equal(a.attrs.target, '_blank'); assert.equal(a.textContent, 'Open on LinkedIn');
  for (const bad of ['javascript:alert(1)', 'https://evil.example/x', '//evil.example', 'data:text/html,hi']) {
    const v = world(); v.U.done('Posted', { link: bad, label: 'Open' }); assert.equal(findCls(v.body, 'pop-a').length, 0, bad);
  }
});
test('words are shown as text, never as HTML', () => {
  const w = world(); w.U.done('<img src=x onerror=alert(1)>');
  const p = findCls(w.body, 'pop')[0];
  assert.equal(p.children.some((c) => c.tagName === 'IMG'), false);
  assert.match(allText(p), /<img src=x/);
});
test('at most three pop-ups on screen, the oldest goes first', () => {
  const w = world(); ['a', 'b', 'c', 'd'].forEach((x) => w.U.oops(x));
  const ps = findCls(w.body, 'pop'); assert.equal(ps.length, 3); assert.match(allText(ps[0]), /b/);
});
