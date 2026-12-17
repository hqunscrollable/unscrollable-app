// 1.9.43: a link for one approval item. It opens that item with no sign-in. Pure rules, no server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDoorToken, itemDoorUrl, parseItemDoor, itemLinkExpiry, ITEM_LINK_DAYS, ITEM_LINKS_LIVE, itemDoorOpen, itemLinkReusable } from '../../src/door.js';
import { itemMessage } from '../../src/items.js';

const TOK = 'cd_' + 'a1'.repeat(32), IID = 'ci_0123456789ab';

test('an item link is the door token and the item id after the #, never in the path', () => {
  const u = itemDoorUrl('https://unscrollable.studio', TOK, IID);
  assert.equal(u, 'https://unscrollable.studio/app/c/#' + TOK + '.' + IID);
  assert.ok(u.split('#')[0].indexOf('cd_') === -1, 'the secret is after the #, so it is never sent in a page address');
});

test('the page reads an item link back, and refuses every other shape', () => {
  assert.deepEqual(parseItemDoor(TOK + '.' + IID), { token: TOK, item: IID });
  assert.equal(parseItemDoor(TOK), null, 'the plain door token is not an item link');
  for (const bad of ['', null, undefined, 42, TOK + '.', TOK + '.ci_xyz', TOK + '.ci_0123456789abc', 'cd_short.' + IID, TOK + '.' + IID + '.' + IID,
    TOK + '.cf_0123456789ab', TOK.toUpperCase() + '.' + IID, TOK + '.' + IID + '/x', ' ' + TOK + '.' + IID, TOK + '.' + IID + '\n']) assert.equal(parseItemDoor(bad), null, String(bad));
  assert.ok(isDoorToken(TOK));
});

test('an item link lasts 14 days from the moment it was made', () => {
  assert.equal(ITEM_LINK_DAYS, 14);
  const now = Date.parse('2026-12-18T10:00:00Z');
  assert.equal(itemLinkExpiry(now), '2027-01-01T10:00:00.000Z');
  assert.ok(ITEM_LINKS_LIVE >= 3 && ITEM_LINKS_LIVE <= 20, 'a few live links per item, not unlimited');
});

test('an item link opens only its own item, only while it is live, only for a sent item', () => {
  const now = Date.parse('2026-12-18T10:00:00Z');
  const live = { item_id: IID, revoked: 0, expires_at: '2027-01-01T10:00:00.000Z' };
  assert.equal(itemDoorOpen({ door: live, itemId: IID, nowMs: now }), true);
  assert.equal(itemDoorOpen({ door: live, itemId: 'ci_ffffffffffff', nowMs: now }), false, 'another item');
  assert.equal(itemDoorOpen({ door: live, itemId: undefined, nowMs: now }), false, 'a page that is not an item page (posts, files, numbers)');
  assert.equal(itemDoorOpen({ door: { ...live, revoked: 1 }, itemId: IID, nowMs: now }), false, 'switched off');
  assert.equal(itemDoorOpen({ door: { ...live, expires_at: '2026-12-18T09:59:59.000Z' }, itemId: IID, nowMs: now }), false, 'expired');
  assert.equal(itemDoorOpen({ door: { ...live, expires_at: null }, itemId: IID, nowMs: now }), false, 'no end date is treated as expired, not forever');
  assert.equal(itemDoorOpen({ door: { ...live, expires_at: 'not a date' }, itemId: IID, nowMs: now }), false);
  assert.equal(itemDoorOpen({ door: null, itemId: IID, nowMs: now }), false);
});

test('the whole-space door is not changed by item links', () => {
  const whole = { item_id: null, revoked: 0, expires_at: null };
  assert.equal(itemDoorOpen({ door: whole, itemId: IID, nowMs: 1 }), true, 'her own whole-space link still opens items');
  assert.equal(itemDoorOpen({ door: whole, itemId: undefined, nowMs: 1 }), true, 'and everything else');
  assert.equal(itemDoorOpen({ door: { ...whole, item_id: undefined }, itemId: IID, nowMs: 1 }), true, 'an old row from before this build has no item_id');
});

test('the message tells the client no sign-in is needed, with plain words and no long dashes', () => {
  const m = itemMessage({ client: 'Katarzyna Slezak', title: 'Your offer and the competition', url: 'https://unscrollable.studio/app/c/#' + TOK + '.' + IID });
  assert.ok(m.startsWith('Hi Katarzyna, "Your offer and the competition" is ready for your yes.'), m);
  assert.ok(/no sign-in/i.test(m), m);
  assert.ok(m.endsWith(TOK + '.' + IID), m);
  assert.ok(!/[–—]/.test(m));
  assert.ok(!/kasia/i.test(m));
});

test('the client page reads the same link shape and can show one item alone', () => {
  const js = readFileSync(new URL('../../public/app/door.js', import.meta.url), 'utf8');
  assert.ok(js.includes('^(cd_[0-9a-f]{64})\\.(ci_[0-9a-f]{12})$'), 'the page uses the same shape as the server');
  assert.ok(/itemOnly/.test(js), 'there is an item-only mode');
  assert.ok(!/[—]/.test(js), 'no long dashes');
});

test('the refresh button never sits on top of the name', () => {
  const css = readFileSync(new URL('../../public/app/app.css', import.meta.url), 'utf8');
  assert.ok(/\.brand \.bt\{[^}]*flex:1 1 0/.test(css), 'the name block takes the space left and may shrink');
  assert.ok(/\.brand \.nm\{[^}]*overflow:hidden/.test(css) || /\.brand \.bt \.nm\{[^}]*overflow:hidden/.test(css), 'a long name is cut, not drawn over the button');
});

test('a link is shown again only while it has more than a day left and a sealed copy', () => {
  const now = Date.parse('2026-12-18T10:00:00Z');
  const row = { item_id: IID, revoked: 0, token_enc: 'iv.ct', expires_at: '2026-12-25T10:00:00.000Z' };
  assert.equal(itemLinkReusable({ door: row, nowMs: now }), true);
  assert.equal(itemLinkReusable({ door: { ...row, expires_at: '2026-12-19T09:59:00.000Z' }, nowMs: now }), false, 'under a day left: make a new one');
  assert.equal(itemLinkReusable({ door: { ...row, revoked: 1 }, nowMs: now }), false);
  assert.equal(itemLinkReusable({ door: { ...row, token_enc: null }, nowMs: now }), false, 'no sealed copy: it cannot be shown again');
  assert.equal(itemLinkReusable({ door: { ...row, expires_at: null }, nowMs: now }), false);
  assert.equal(itemLinkReusable({ door: { ...row, item_id: null }, nowMs: now }), false, 'never the whole-space link');
  assert.equal(itemLinkReusable({ door: null, nowMs: now }), false);
});
