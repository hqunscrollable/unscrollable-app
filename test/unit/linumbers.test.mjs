// 1.9.27: the Save to UNS button on LinkedIn's Post analytics page. It sends the page text; these pure rules read
// the numbers, the author and the start of the post out of it. LinkedIn lays numbers out before or after their label.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readLiPage, profileSlug, PAGE_MAX } from '../../src/linumbers.js';

// The page as Chrome's innerText gives it (numbers before their label in Discovery, after it in Social engagement)
const PAGE = [
  'Post analytics', 'Export', 'Promote this post to reach people who matter to you.', 'Boost',
  'Katarzyna Slezak posted this • 3h',
  "🇩🇰Denmark's new work permit opens in 4 weeks. And it opens doors far beyond high skilled roles.", '…',
  'Discovery', '4,182', 'Impressions', 'In-network (followers and connections)', '49%', 'Out-of-network', '51%',
  '2,622', 'Members reached',
  'Profile activity', '34', 'Profile viewers from this post', '22', 'Followers gained from this post',
  'Social engagement', 'Reactions', '61', 'Comments', '18', 'Reposts', '3', 'Saves', '7', 'Sends on LinkedIn', '2'
].join('\n');

test('reads every number on the page, before or after its label', () => {
  const r = readLiPage(PAGE);
  assert.equal(r.err, undefined);
  assert.deepEqual(r.numbers, { impressions: 4182, members_reached: 2622, profile_views: 34, followers_gained: 22, reactions: 61, comments: 18, reposts: 3, saves: 7, sends: 2 });
});

test('reads the author and the start of the post', () => {
  const r = readLiPage(PAGE);
  assert.equal(r.author, 'Katarzyna Slezak');
  assert.ok(r.snippet.startsWith("🇩🇰Denmark's new work permit"), r.snippet);
  assert.ok(!r.snippet.includes('…'));
});

test('numbers on the same line as the label work too, and a missing one stays empty', () => {
  const r = readLiPage('Post analytics\nTabish Hassan posted this • 2d\nHello\n1,005 Impressions\n900 Members reached\nReactions 12');
  assert.equal(r.numbers.impressions, 1005);
  assert.equal(r.numbers.members_reached, 900);
  assert.equal(r.numbers.reactions, 12);
  assert.equal(r.numbers.comments, null);
  assert.equal(r.author, 'Tabish Hassan');
});

test('a repost names the person who reposted', () => {
  assert.equal(readLiPage('Post analytics\nAli Raza reposted this • 1w\nx\n5\nImpressions').author, 'Ali Raza');
});

test('percentages and odd values are never taken as numbers', () => {
  const r = readLiPage('Post analytics\nDiscovery\n49%\nImpressions\nReactions\n-4\nComments\n1e9\nReposts\n99999999999');
  assert.ok(r.err, JSON.stringify(r));   // nothing usable is on it
});

test('a page that is not Post analytics, or is too big, or not text, is refused', () => {
  assert.ok(readLiPage('Home\nMy network\n5\nImpressions').err);
  assert.ok(readLiPage('Post analytics\n' + 'x'.repeat(PAGE_MAX)).err);
  assert.ok(readLiPage(null).err);
  assert.ok(readLiPage({ toString: () => 'Post analytics\n5\nImpressions' }).err);
});

test('HTML in the author or post text is kept as plain text, and cut short', () => {
  const r = readLiPage('Post analytics\n<img src=x onerror=alert(1)> posted this • 1h\n' + '<b>'.repeat(400) + '\n5\nImpressions');
  assert.equal(r.author, '<img src=x onerror=alert(1)>');   // stored as text; the app escapes it when shown
  assert.ok(r.snippet.length <= 300);
});

test('a LinkedIn profile link becomes its short name, and anything else is refused', () => {
  assert.equal(profileSlug('https://www.linkedin.com/in/katarzyna-slezak/'), 'katarzyna-slezak');
  assert.equal(profileSlug('https://linkedin.com/in/Katarzyna-Slezak?miniProfileUrn=x'), 'katarzyna-slezak');
  assert.equal(profileSlug('/in/ali-raza-123/recent-activity/all/'), 'ali-raza-123');
  assert.equal(profileSlug('https://www.linkedin.com/in/kasia%C5%82/'), 'kasiał');
  assert.equal(profileSlug('https://evil.example.com/in/katarzyna-slezak/'), null);
  assert.equal(profileSlug('https://www.linkedin.com/company/hired-abroad/'), null);
  assert.equal(profileSlug('javascript:alert(1)'), null);
  assert.equal(profileSlug(42), null);
});

// ---- 1.9.37: the table on LinkedIn's "Post performance" page, one row per post, sent by the button in one go
import { readLiTable, TABLE_ROWS_MAX } from '../../src/linumbers.js';
const HEAD = ['Post', 'Impressions', 'Impressions In-network', 'Impressions Out-of-network', 'Members reached', 'Followers gained', 'Profile viewers', 'Reactions', 'Comments', 'Reposts', 'Saves', 'Sends', 'Custom button engagements'];
const row = (id, cells) => ({ url: 'https://www.linkedin.com/feed/update/urn:li:activity:' + id + '/', cells: ['12/14/2026 · Text Feed post Hello', ...cells] });
const CELLS = ['1,094', '91%', '9%', '811', '2', '7', '7', '3', '0', '1', '0', '0'];
test('table: every number is read by its column name', () => {
  const r = readLiTable(HEAD, [row('7536082239785451520', CELLS)]);
  assert.equal(r.err, undefined);
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.rows[0].numbers, { impressions: 1094, members_reached: 811, profile_views: 7, followers_gained: 2, reactions: 7, comments: 3, reposts: 0, saves: 1, sends: 0 });
  assert.equal(r.rows[0].url, 'https://www.linkedin.com/feed/update/urn:li:activity:7536082239785451520/');
});
test('table: the in-network and out-of-network columns are not mistaken for impressions', () => {
  const r = readLiTable(HEAD, [row('7536082239785451520', ['94', '91%', '9%', '11', '0', '0', '7', '3', '0', '0', '0', '0'])]);
  assert.equal(r.rows[0].numbers.impressions, 94);
});
test('table: columns in another order still land on the right number', () => {
  const r = readLiTable(['Post', 'Reactions', 'Impressions'], [{ url: 'https://www.linkedin.com/feed/update/urn:li:activity:7536082239785451520/', cells: ['x', '5', '1,200'] }]);
  assert.equal(r.rows[0].numbers.impressions, 1200); assert.equal(r.rows[0].numbers.reactions, 5);
});
test('table: a dash or empty cell is no number (never saved as zero)', () => {
  const c = CELLS.slice(); c[4] = '--'; c[5] = '';
  const r = readLiTable(HEAD, [row('7536082239785451520', c)]);
  assert.equal(r.rows[0].numbers.followers_gained, null); assert.equal(r.rows[0].numbers.profile_views, null); assert.equal(r.rows[0].numbers.impressions, 1094);
});
test('table: rows with a bad link or no numbers are counted, not saved', () => {
  const r = readLiTable(HEAD, [row('7536082239785451520', CELLS), { url: 'https://evil.example/x', cells: ['x', ...CELLS] }, { url: 'javascript:alert(1)', cells: ['x', ...CELLS] }, row('7537086900214521856', CELLS.map(() => '--')), { url: 5, cells: [] }, null]);
  assert.equal(r.rows.length, 1); assert.equal(r.bad, 4); assert.equal(r.empty, 1);
});
test('table: not the post table is refused', () => {
  assert.ok(readLiTable(['Name', 'Price'], [row('7536082239785451520', ['1', '2'])]).err);
  assert.ok(readLiTable('x', []).err); assert.ok(readLiTable(HEAD, 'x').err); assert.ok(readLiTable(null, null).err);
});
test('table: too many rows or a huge cell are refused or cut, never trusted', () => {
  const many = Array.from({ length: TABLE_ROWS_MAX + 1 }, (_, i) => row('75360822397854' + String(10000 + i), CELLS));
  assert.ok(readLiTable(HEAD, many).err);
  const r = readLiTable(HEAD, [row('7536082239785451520', ['9'.repeat(5000), ...CELLS.slice(1)])]);
  assert.equal(r.rows.length === 0 || r.rows[0].numbers.impressions === null, true);
  const big = readLiTable(HEAD, [row('7536082239785451520', ['1,000,000,000,000', ...CELLS.slice(1)])]);
  assert.equal(big.rows[0].numbers.impressions, null);
});
test('table: __proto__ and odd header names change nothing', () => {
  const r = readLiTable(['__proto__', 'constructor', 'Impressions'], [{ url: 'https://www.linkedin.com/feed/update/urn:li:activity:7536082239785451520/', cells: ['1', '2', '30'] }]);
  assert.equal(r.rows[0].numbers.impressions, 30); assert.equal(({}).polluted, undefined);
});
