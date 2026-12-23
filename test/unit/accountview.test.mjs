// 1.9.49 My account in tabs, the Save to UNS store steps, and LinkedIn photos as the avatars on Posts.
// Pure rules in public/app/js/accountview.js and editorview.js, plus guards on live.js and delivery.js, through the same sandbox the browser uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/accountview.js'), ctx);
const A = ctx.window.UNSAccount;
const ectx = { window: {} };
runInNewContext(rd('public/app/js/editorview.js'), ectx);
const E = ectx.window.UNSEditor;
const J = (x) => JSON.parse(JSON.stringify(x));

test('the tabs: Profile, Security, LinkedIn, Save to UNS, in that order, for a founder and for a contractor', () => {
  for (const role of ['founder', 'contractor']) assert.deepEqual(J(A.tabsFor({ role })).map((t) => t.k), ['profile', 'security', 'linkedin', 'save']);
  assert.deepEqual(J(A.tabsFor({ role: 'founder' })).map((t) => t.label), ['Profile', 'Security', 'LinkedIn', 'Save to UNS']);
  assert.deepEqual(J(A.tabsFor(null)).map((t) => t.k), ['profile', 'security', 'linkedin', 'save'], 'no person yet still gives the tabs');
});
test('an unknown or missing tab falls back to Profile, a known one is kept', () => {
  for (const k of ['profile', 'security', 'linkedin', 'save']) assert.equal(A.tabOk(k), k);
  for (const k of [undefined, null, '', 'nope', 'you', 'signin', '<b>x</b>', 'constructor', '__proto__', 5]) assert.equal(A.tabOk(k), 'profile', String(k));
});
test('the store link is the Chrome Web Store page of Save to UNS, https only', () => {
  assert.equal(A.STORE_URL, 'https://chromewebstore.google.com/detail/hkecilapbfgbjpbjdgoaamdjbmjpjnni');
  assert.ok(/^https:\/\/chromewebstore\.google\.com\/detail\/[a-p]{32}$/.test(A.STORE_URL), 'the id is a 32 letter Chrome extension id');
});
test('only a founder can make a button key; everyone else is told to ask', () => {
  assert.equal(A.canMakeKey({ role: 'founder' }), true);
  for (const me of [{ role: 'contractor' }, { role: 'client' }, {}, null, { role: 'Founder ' }]) assert.equal(A.canMakeKey(me), false, JSON.stringify(me));
});
test('Save to UNS is three steps: add it from the store, make a key, check it works; never the old zip or Load unpacked', () => {
  const st = J(A.saveSteps({ role: 'founder' }));
  assert.deepEqual(st.map((x) => x.title), ['Add it from the Chrome Web Store', 'Make your key', 'Check it works']);
  const s = st.map((x) => x.title + ' ' + x.text).join(' | ');
  assert.match(s, /Chrome Web Store/); assert.match(s, /Add to Chrome/); assert.match(s, /puzzle icon/i);
  assert.doesNotMatch(s, /zip|unpack|Developer mode|chrome:\/\/extensions/i);
  const c = J(A.saveSteps({ role: 'contractor' }));
  assert.match(c[1].text, /ask a founder/i); assert.match(c[0].text, /Add to Chrome/);
});
test('what needs attention is shown as a dot on the tab: two-factor off, LinkedIn not connected, no button key yet (founders only)', () => {
  const f = { role: 'founder', totp_enabled: false };
  assert.deepEqual(J(A.attention(f, { li: { connected: false }, sk: [] })), { security: 'Two-factor is off', linkedin: 'LinkedIn is not connected', save: 'No button key yet' });
  assert.deepEqual(J(A.attention({ role: 'founder', totp_enabled: true }, { li: { connected: true }, sk: [{ id: 'k' }] })), {});
  assert.deepEqual(J(A.attention(f, { li: null, sk: null })), { security: 'Two-factor is off' }, 'not loaded yet means no guess');
  assert.deepEqual(J(A.attention(f, { li: { error: true }, sk: undefined })), { security: 'Two-factor is off' }, 'a failed load is not a dot');
  for (const me of [{ role: 'contractor', totp_enabled: false }, { role: 'client' }, {}, null, undefined]) assert.deepEqual(J(A.attention(me, { li: { connected: false }, sk: [] })), {}, JSON.stringify(me));
  for (const st of [null, undefined, 'x', 5, []]) assert.doesNotThrow(() => A.attention(f, st));
});

// ---- live.js
const live = rd('public/app/js/live.js');
const acct = live.slice(live.indexOf('U.screens.account = function'), live.indexOf('var DEV = null, PPL = null;'));
test('My account is drawn in tabs and the tab is remembered', () => {
  assert.match(acct, /UNSAccount/); assert.match(acct, /data-act="acctab"/); assert.match(acct, /class="tabs ac-tabs"/);
  assert.match(live, /U\.acts\.acctab\s*=/);
  assert.match(rd('public/app/js/core.js'), /KEEP=\[[^\]]*'atab'/, 'atab is in the remembered list');
});
test('the screen is grouped: a profile strip, sign-in grouped by how you sign in and if you get locked out, steps for the button, the photo bookmark tucked away', () => {
  assert.match(acct, /ac-who/); assert.match(acct, /How you sign in/); assert.match(acct, /If you get locked out/);
  assert.match(acct, /ac-dot/); assert.match(acct, /AC\.attention\(/);
  const all = live.slice(live.indexOf('function saveCard'), live.indexOf('var DEV = null, PPL = null;'));
  assert.match(all, /class="ac-step"/); assert.match(all, /<details class="card ac-more">/); assert.match(all, /Photo bookmark/);
});
test('every old card is still on the screen, each once', () => {
  const all = live.slice(live.indexOf('function saveCard'), live.indexOf('var DEV = null, PPL = null;'));
  for (const t of ['Your profile', 'Photos from LinkedIn', 'Change password', 'Two-factor sign-in', 'Email for password reset', 'Recovery codes', 'Remembered devices', 'Save to UNS for Chrome', 'Photo bookmark']) assert.equal(all.split('margin-bottom:8px">' + t + '</h3>').length, 2, t);
  assert.match(all, /function liCard/); assert.match(acct, /liCard\(\)/); assert.match(acct, /U\.installCard/);
});
test('the old download zip and the Load unpacked steps are gone from the screen; the store link is in', () => {
  assert.doesNotMatch(live, /save-to-uns\.zip/); assert.doesNotMatch(live, /Load unpacked/i); assert.doesNotMatch(live, /Developer mode/i);
  assert.match(live, /AC\.STORE_URL/); assert.match(live, /rel="noopener noreferrer"/);
});
test('the photo bookmark is named for what it does, not Save to UNS', () => {
  const i = live.indexOf('Save LinkedIn photos with one click');
  assert.equal(i, -1, 'the confusing card title is gone');
  assert.match(live, /Photo bookmark/); assert.match(live, /Save photo<\/a>/);
});

// ---- LinkedIn photos as avatars
const people = { founders: { Tabish: { photo: '/app/api/avatar/user/u1?v=3' }, Mehak: { photo: null }, Ali: {} }, clients: { c1: { photo: '/app/api/avatar/client/c1?v=2' }, c2: { photo: null } } };
test('a tab shows the saved LinkedIn photo: the uploaded one, else the app photo of Tabish, Mehak or Ali, else nothing (initials stay)', () => {
  assert.equal(E.photoOf({ kind: 'founder', name: 'Tabish' }, people), '/app/api/avatar/user/u1?v=3');
  assert.equal(E.photoOf({ kind: 'founder', name: 'Mehak' }, people), '/app/people/mehak.png');
  assert.equal(E.photoOf({ kind: 'founder', name: 'Ali' }, people), '/app/people/ali.png');
  assert.equal(E.photoOf({ kind: 'founder', name: 'Someone' }, people), null);
  assert.equal(E.photoOf({ kind: 'client', k: 'c:c1', name: 'Katarzyna' }, people), '/app/api/avatar/client/c1?v=2');
  assert.equal(E.photoOf({ kind: 'client', k: 'c:c2', name: 'No Photo' }, people), null);
  assert.equal(E.photoOf({ kind: 'all', name: 'Everyone' }, people), null);
});
test('a photo address that is not one of ours is never used (no outside images, no javascript:)', () => {
  for (const bad of ['https://evil.example/x.png', 'javascript:alert(1)', '//evil.example/x', 'data:image/png;base64,AAA', '/etc/passwd', '/app/../x', '/app/x") ;}']) {
    const p = { founders: { Tabish: { photo: bad } }, clients: { c1: { photo: bad } } };
    assert.equal(E.photoOf({ kind: 'founder', name: 'Tabish' }, p), '/app/people/tabish.png', bad);
    assert.equal(E.photoOf({ kind: 'client', k: 'c:c1', name: 'K' }, p), null, bad);
  }
  assert.equal(E.photoOf({ kind: 'founder', name: 'Tabish' }, null), '/app/people/tabish.png');
  assert.equal(E.photoOf(null, null), null);
});
test('Posts draws the photo over the initials on the tabs and on the owner chips', () => {
  const d = rd('public/app/js/delivery.js');
  assert.match(d, /E\.photoOf\(/); assert.match(d, /class="ph"/);
});
test('Analytics shows the same photos on its people tabs', () => {
  const a = rd('public/app/js/analytics.js');
  assert.match(a, /\/app\/people\//); assert.match(a, /class="ph"/);
});

// ---- the button that fetches the latest LinkedIn photos
test('the photo refresh message says what happened in plain words', () => {
  assert.equal(A.photoMsg({ checked: 3, updated: 2, same: 1, skipped: [] }), 'Photos checked: 2 updated, 1 already the latest.');
  assert.equal(A.photoMsg({ checked: 1, updated: 0, same: 1, skipped: [] }), 'Photos checked: 0 updated, 1 already the latest.');
  assert.equal(A.photoMsg({ checked: 0, updated: 0, same: 0, skipped: [] }), 'No LinkedIn is connected yet, so there is nothing to fetch.');
  assert.equal(A.photoMsg({ checked: 1, updated: 1, same: 0, skipped: [{ who: 'Katarzyna', why: 'expired' }, { who: 'Ali', why: 'no photo' }] }), 'Photos checked: 1 updated, 0 already the latest. Left out: Katarzyna (connection ran out, connect again), Ali (LinkedIn gave no photo).');
  for (const bad of [null, undefined, 'x', {}, { skipped: 'x' }]) assert.equal(typeof A.photoMsg(bad), 'string');
});
test('My account has the fetch button for founders and it calls the photo route', () => {
  assert.match(acct, /data-act="lipics"/); assert.match(live, /U\.acts\.lipics\s*=/); assert.match(live, /'\/linkedin\/photos'/);
  assert.match(acct, /ME\.role === 'founder'/);
});
