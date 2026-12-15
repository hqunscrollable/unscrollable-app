// Sidebar v2 (look-only copy): groups fold like an accordion, Daily stays open, the account menu holds the footer controls.
// The fold rules are pure and live between NAVRULES markers in core.js, so they are tested here without a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const core = rd('public/app/js/core.js');
const a = core.indexOf('/* NAVRULES-START */'), b = core.indexOf('/* NAVRULES-END */');
test('core.js marks the pure nav rules', () => assert.ok(a > 0 && b > a));
const ctx = {}; if (a > 0 && b > a) runInNewContext(core.slice(a, b) + '\nthis.SECTIONS=SECTIONS;this.navFold=navFold;this.activeGroup=activeGroup;', ctx);
const { SECTIONS, navFold, activeGroup } = ctx;

test('Daily holds Today, Leads, Tasks, Calendar and Analytics (Intake joins it from intake.js)', () => {
  assert.deepEqual(Array.from(SECTIONS.filter((s) => s[3] === 'Daily'), (s) => s[0]), ['home', 'leads', 'tasks', 'calendar', 'analytics']);
});
test('every section keeps a name, an icon and a group', () => {
  for (const s of SECTIONS) assert.ok(s[0] && s[1] && s[2] && s[3], s[0]);
});
test('Daily is never folded, even if an old saved choice says so', () => {
  assert.equal(navFold('Daily', 'Delivery', {}), false);
  assert.equal(navFold('Daily', 'Delivery', { Daily: true }), false);
});
test('only the group with the current page is open by default', () => {
  assert.equal(navFold('Delivery', 'Delivery', {}), false);
  assert.equal(navFold('Business', 'Delivery', {}), true);
  assert.equal(navFold('System', 'Daily', {}), true);
});
test('a saved choice wins for the other groups', () => {
  assert.equal(navFold('Business', 'Delivery', { Business: false }), false);
  assert.equal(navFold('Delivery', 'Delivery', { Delivery: true }), true);
});
test('the active group is found from the page', () => {
  assert.equal(activeGroup('posts'), 'Delivery');
  assert.equal(activeGroup('billing'), 'Business');
  assert.equal(activeGroup('nope'), 'Daily');
});
test('the footer controls moved into the account menu and the old stack is gone', () => {
  const html = rd('public/app/index.html');
  assert.ok(html.includes('id="amenu"') && html.includes('data-act="acct"'), 'account row and menu');
  assert.ok(html.includes('id="seg-theme"') && html.includes('class="sout"'), 'theme switch and sign out still exist for creator.js and feel.js');
  assert.ok(!/class="brand"[^>]*>(?:(?!<\/div>).)*Back end/.test(html), 'no Back end pill in the brand row');
});
test('the sidebar scrollbar is thin and no default bar is used', () => {
  const css = rd('public/app/app.css');
  assert.ok(/\.side \.nav\{[^}]*scrollbar-width:thin/.test(css));
});
test('no long dash in the new text', () => {
  const html = rd('public/app/index.html'), css = rd('public/app/app.css');
  assert.ok(!/[—–]/.test(html.slice(html.indexOf('<aside class="side"'), html.indexOf('</aside>'))));
  assert.ok(!/[—–]/.test(css.slice(css.indexOf('/* sidebar v2 */'))));
});

// rail: the sidebar folds to a 64px icon strip
test('in the rail no group is folded, so every icon shows', () => {
  assert.equal(navFold('Business', 'Daily', {}, true), false);
  assert.equal(navFold('System', 'Daily', { System: true }, true), false);
  assert.equal(navFold('Business', 'Daily', {}, false), true);
});
test('the rail has a button, a saved choice, a class and styles', () => {
  const html = rd('public/app/index.html'), css = rd('public/app/app.css');
  assert.ok(html.includes('data-act="rail"'), 'toggle button in the brand row');
  assert.ok(/a==='rail'/.test(core) && core.includes("'uns-rail'") && /classList\.toggle\('rail'/.test(core), 'core.js saves and applies it');
  assert.ok(/html\.rail \.side/.test(css) && /grid-template-columns:64px/.test(css), 'css makes a 64px column');
  assert.ok(/title="'\+/.test(core) || core.includes("title=\""), 'rail buttons carry a tooltip');
});

// scroll fix: one open group at a time, sticky under the real top bar, soft fade where the list scrolls
const ctx2 = {}; runInNewContext(core.slice(a, b) + '\nthis.navToggle=navToggle;', ctx2);
test('opening a group closes the other ones, closing one keeps the rest as they are', () => {
  const m = ctx2.navToggle({}, 'Business', true);
  assert.equal(m.Business, false); assert.equal(m.Delivery, true); assert.equal(m.System, true); assert.equal(m.Agreements, true); assert.ok(!('Daily' in m));
  const c = ctx2.navToggle({ Business: false }, 'Business', false);
  assert.equal(c.Business, true);
});
test('the sidebar sticks under the top bar that is really there, not a fixed 34px', () => {
  const css = rd('public/app/app.css');
  assert.ok(/\.side\{position:sticky;top:var\(--protoh/.test(css), 'sticky top uses --protoh');
  assert.ok(core.includes('--protoh'), 'core.js measures the bar');
  assert.ok(/mask-image:linear-gradient/.test(css), 'fade at the top and bottom of the scrolling list');
});

// the dark top strip is gone in the Back end; the version number lives in the sidebar brand row
test('the version number sits in the sidebar and the top strip is hidden in the Back end', () => {
  const html = rd('public/app/index.html'), css = rd('public/app/app.css');
  const side = html.slice(html.indexOf('<aside class="side"'), html.indexOf('</aside>'));
  assert.ok(side.includes('id="verTxt"'), 'verTxt is inside the sidebar');
  assert.equal((html.match(/id="verTxt"/g) || []).length, 1, 'only one verTxt');
  assert.ok(/\n\.proto\{display:none\}/.test(css), 'the top strip is hidden everywhere');
  assert.ok(/:root\[data-door="client"\] \.proto\{display:block;position:fixed;top:auto/.test(css), 'in the Client door only the Back to Back end button floats, no strip');
  assert.ok(side.includes('<b class="nm">Unscrollable</b>'), 'the brand row says the full name');
  assert.ok(html.includes('exitclient'), 'the Back to Back end link still exists for the Client door');
});
