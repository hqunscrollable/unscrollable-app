// 1.9.44: the Posts screen in tabs with avatars. One tab per person (the client, then each of us), a slim status row, one list.
// The rules live in public/app/js/editorview.js so they can be tested here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/editorview.js'), ctx);
const E = ctx.window.UNSEditor;
const J = (x) => JSON.parse(JSON.stringify(x));
const T = '2026-12-18';
const CL = [{ id: 'c1', name: 'Katarzyna Slezak' }, { id: 'c2', name: 'Second Client' }];
const FO = ['Tabish', 'Ali', 'Mehak'];
const P = [
  { id: '1', client_id: 'c1', status: 'approved', scheduled_date: '2026-12-19', owner: 'Tabish' },
  { id: '2', client_id: 'c1', status: 'published', published_at: '2026-12-17T10:00:00Z', owner: 'Ali' },
  { id: '3', client_id: 'c1', status: 'published', published_at: '2026-12-15T10:00:00Z', owner: 'Tabish' },
  { id: '4', for_founder: 'Ali', status: 'draft', scheduled_date: '2026-12-21', owner: 'Ali' },
  { id: '5', for_founder: 'Ali', status: 'approved', scheduled_date: '2026-12-22', owner: 'Ali' },
  { id: '6', for_founder: 'Tabish', status: 'review', scheduled_date: '2026-12-20', owner: 'Tabish' },
  { id: '7', for_founder: 'Mehak', status: 'published', published_at: '2026-12-16T10:00:00Z', owner: 'Mehak' },
  { id: '8', client_id: 'gone', status: 'draft', owner: 'Tabish' }   // a client that is not in the list any more
];

test('every post belongs to one person: the client, or one of us, or nobody', () => {
  assert.equal(E.ownerKey({ client_id: 'c1', for_founder: 'Ali' }), 'c:c1', 'a client post wins');
  assert.equal(E.ownerKey({ for_founder: 'Mehak' }), 'f:Mehak');
  assert.equal(E.ownerKey({}), '');
  assert.equal(E.ownerKey(null), '');
});

test('tabs: All first, then each client, then each of us', () => {
  const t = J(E.peopleTabs(P, CL, FO));
  assert.deepEqual(t.map((x) => x.k), ['all', 'c:c1', 'c:c2', 'f:Tabish', 'f:Ali', 'f:Mehak']);
  assert.deepEqual(t.map((x) => x.kind), ['all', 'client', 'client', 'founder', 'founder', 'founder']);
  assert.equal(t[0].name, 'Everyone'); assert.equal(t[0].short, 'All');
  assert.equal(t[1].name, 'Katarzyna Slezak'); assert.equal(t[1].short, 'Katarzyna');
});

test('each tab counts its own posts the way the status row does', () => {
  const t = J(E.peopleTabs(P, CL, FO)), by = {}; t.forEach((x) => { by[x.k] = x; });
  assert.equal(by.all.all, 8); assert.equal(by.all.us, 2); assert.equal(by.all.live, 3); assert.equal(by.all.ready, 2); assert.equal(by.all.client, 1);
  assert.equal(by['c:c1'].all, 3); assert.equal(by['c:c1'].ready, 1); assert.equal(by['c:c1'].live, 2); assert.equal(by['c:c1'].us, 0);
  assert.equal(by['f:Ali'].all, 2); assert.equal(by['f:Ali'].us, 1); assert.equal(by['f:Ali'].ready, 1);
  assert.equal(by['f:Tabish'].client, 1);
});

test('the badge on a tab is how many need us, nothing when none do', () => {
  const by = {}; J(E.peopleTabs(P, CL, FO)).forEach((x) => { by[x.k] = x; });
  assert.equal(by['f:Ali'].badge, 1); assert.equal(by.all.badge, 2);
  assert.equal(by['c:c1'].badge, 0); assert.equal(by['c:c2'].badge, 0);
});

test('a client with no posts yet still has a tab, with zeros', () => {
  const by = {}; J(E.peopleTabs(P, CL, FO)).forEach((x) => { by[x.k] = x; });
  assert.equal(by['c:c2'].all, 0); assert.equal(by['c:c2'].live, 0);
});

test('a post whose client is gone only shows under All', () => {
  const t = J(E.peopleTabs(P, CL, FO));
  assert.equal(t.slice(1).reduce((n, x) => n + x.all, 0), 7);
  assert.equal(t[0].all, 8);
});

test('bad input never throws', () => {
  assert.equal(E.peopleTabs(null, null, null).length, 1);
  assert.equal(E.peopleTabs([null, {}], [{ id: 'c1' }], ['<b>x</b>']).length, 3);
  assert.equal(E.postsOf(null, 'all').length, 0);
});

test('postsOf gives one person\'s posts, or everything for All, and nothing for a made-up tab', () => {
  assert.equal(E.postsOf(P, 'all').length, 8);
  assert.deepEqual(J(E.postsOf(P, 'c:c1')).map((p) => p.id), ['1', '2', '3']);
  assert.deepEqual(J(E.postsOf(P, 'f:Ali')).map((p) => p.id), ['4', '5']);
  assert.equal(E.postsOf(P, 'f:Nobody').length, 0);
});

test('a tab that is gone falls back to All', () => {
  const t = E.peopleTabs(P, CL, FO);
  assert.equal(E.whoOk(t, 'f:Ali'), 'f:Ali');
  assert.equal(E.whoOk(t, 'c:deleted'), 'all');
  assert.equal(E.whoOk(t, undefined), 'all');
  assert.equal(E.whoOk(t, '<img src=x onerror=1>'), 'all');
});

test('avatars: the first letter, a round one for us and a squarer one for a client, a steady colour each', () => {
  assert.deepEqual(J(E.avatar({ kind: 'client', name: 'Katarzyna Slezak' })), { ini: 'K', cls: 'av client' });
  const a = E.avatar({ kind: 'founder', name: 'Tabish' }), b = E.avatar({ kind: 'founder', name: 'Mehak' }), c = E.avatar({ kind: 'founder', name: 'Ali' });
  assert.equal(a.ini, 'T'); assert.ok(/^av f\d$/.test(a.cls));
  assert.equal(new Set([a.cls, b.cls, c.cls]).size, 3, 'the three of us look different');
  assert.equal(E.avatar({ kind: 'founder', name: 'Tabish' }).cls, a.cls, 'same name, same colour every time');
  assert.equal(E.avatar({ kind: 'all', name: 'Everyone' }).cls, 'av all');
  assert.equal(E.avatar({ kind: 'founder', name: '  ' }).ini, '?');
  assert.equal(E.avatar({ kind: 'founder', name: 'élan' }).ini, 'É');
});

test('one line under the tabs says who and how many', () => {
  const by = {}; J(E.peopleTabs(P, CL, FO)).forEach((x) => { by[x.k] = x; });
  assert.equal(E.personLine(by['c:c1']), 'Katarzyna Slezak · Client · 3 posts');
  assert.equal(E.personLine(by['f:Mehak']), 'Mehak · Our own posts · 1 post');
  assert.equal(E.personLine(by.all), '');
  assert.ok(!/—/.test(E.personLine(by['c:c1'])), 'no em dashes');
});

test('the Posts screen shows the tabs and one list, not one card per person', () => {
  const d = rd('public/app/js/delivery.js');
  assert.ok(/E\.peopleTabs\(/.test(d) && /E\.postsOf\(/.test(d) && /E\.whoOk\(/.test(d), 'built from the tested rules');
  assert.ok(/data-act="dvpwho"/.test(d) && /U\.acts\.dvpwho/.test(d), 'a tab can be pressed');
  assert.ok(/class="pb-people"/.test(d) && /class="pb-chips"/.test(d), 'people tabs and status row');
  assert.ok(!/class="card dv-grp"/.test(d), 'no stacked card per person');
  assert.ok(!/pb-tile/.test(d), 'the five big tiles are gone');
  assert.ok(/aria-pressed="' \+ /.test(d), 'pressed state is announced');
});

test('tabs and status row scroll sideways on a phone, avatars are drawn in colour', () => {
  const css = rd('public/app/app.css');
  assert.ok(/\.pb-people\{[^}]*overflow-x:auto/.test(css), 'people row scrolls');
  assert.ok(/\.pb-chips\{[^}]*overflow-x:auto/.test(css), 'status row scrolls');
  assert.ok(/\.av\.client\{[^}]*border-radius/.test(css), 'client avatar is squarer');
  assert.ok(/\.av\.f0\{/.test(css) && /\.av\.f4\{/.test(css), 'five founder colours');
  assert.ok(/\.pb-tab\[aria-pressed="true"\]/.test(css), 'the chosen tab is marked');
  assert.ok(/prefers-reduced-motion/.test(css), 'motion respects the setting');
});

test('names are escaped where they are drawn', () => {
  const d = rd('public/app/js/delivery.js');
  assert.ok(/esc\(t\.name\)/.test(d) || /esc\(t\.short\)/.test(d), 'tab names go through esc');
});
