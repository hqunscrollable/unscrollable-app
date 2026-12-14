// 1.9.37: "Save all numbers to UNS" on LinkedIn's Post performance page. The button sends the table (column names and
// one row per post: its link and the cell texts); the app matches each row to a post already in UNS and fills in the numbers.
// Posts not in UNS or not live are counted, never made. The security pass is here too: keys, roles, tokens, origin, bad and huge input.
import { ok, done, login, call as call0, sql, sqlRows } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const EXT = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const btn = (key, method, path, body, extra = {}) => call('', method, path, body, { authorization: 'Bearer ' + key, 'x-uns': null, origin: EXT, ...extra });
const idAt = (ms) => String((BigInt(ms) << 22n) + BigInt(Math.floor(Math.random() * 4e6)));
const liUrl = (id) => 'https://www.linkedin.com/feed/update/urn:li:activity:' + id + '/';
const HEAD = ['Post', 'Impressions', 'Impressions In-network', 'Impressions Out-of-network', 'Members reached', 'Followers gained', 'Profile viewers', 'Reactions', 'Comments', 'Reposts', 'Saves', 'Sends', 'Custom button engagements'];
const cells = (imp, reach, rx) => ['12/14/2026 · Text Feed post Hello', imp, '91%', '9%', reach, '2', '7', rx, '3', '0', '1', '0', '0'];
const rowOf = (id, c) => ({ url: liUrl(id), cells: c });
const readings = (pid) => sqlRows("SELECT source, numbers FROM post_stat_readings WHERE post_id = '" + pid + "' ORDER BY id");

let r = await call(tab, 'POST', '/save-keys', { label: 'Bulk numbers ' + run });
const key = r.j.key;
const save = async (ageH, text) => { const id = idAt(Date.now() - ageH * 3600000); const x = await btn(key, 'POST', '/save/linkedin', { url: liUrl(id), text, author: 'Bulk Person', for_founder: 'Tabish' }); return { id, pid: x.j.id }; };
const A = await save(30, 'Bulk post A'), B = await save(40, 'Bulk post B'), C = await save(50, 'Bulk post C');
ok('three posts to fill', A.pid && B.pid && C.pid, [A, B, C]);

// ---- 1. one press fills many posts
const notIn = idAt(Date.now() - 99 * 3600000);
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(A.id, cells('1,094', '811', '7')), rowOf(B.id, cells('2,500', '1,900', '40')), rowOf(C.id, cells('300', '250', '2')), rowOf(notIn, cells('9', '9', '1'))] });
ok('the table is accepted', r.s === 200, r.j);
ok('three posts updated, one not in UNS and not made', r.j.updated === 3 && r.j.not_found === 1 && r.j.not_live === 0, r.j);
let st = sqlRows("SELECT * FROM post_stats WHERE post_id = '" + A.pid + "'")[0];
ok('every number is kept on the post', st && st.impressions === 1094 && st.members_reached === 811 && st.followers_gained === 2 && st.profile_views === 7 && st.reactions === 7 && st.comments === 3 && st.reposts === 0 && st.saves === 1 && st.sends === 0 && st.source === 'page', st);
ok('and each is a reading', [A, B, C].every((p) => readings(p.pid).length === 1 && readings(p.pid)[0].source === 'page'), readings(A.pid));
ok('the post not in UNS was not made', sqlRows("SELECT id FROM posts WHERE url LIKE '%" + notIn + "%'").length === 0);

// ---- 2. pressing again, and again with growth
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(A.id, cells('1,094', '811', '7'))] });
ok('the same numbers again add no second reading', r.s === 200 && readings(A.pid).length === 1, readings(A.pid).length);
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(A.id, cells('1,500', '900', '12'))] });
ok('grown numbers add a second reading and replace the latest', r.s === 200 && readings(A.pid).length === 2 && sqlRows("SELECT impressions FROM post_stats WHERE post_id = '" + A.pid + "'")[0].impressions === 1500, readings(A.pid));

// ---- 3. a dash is no number: it never wipes what is there
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(B.id, ['x', '2,600', '--', '--', '--', '', '', '41', '--', '--', '--', '--', '--'])] });
st = sqlRows("SELECT * FROM post_stats WHERE post_id = '" + B.pid + "'")[0];
ok('only the numbers given change', r.s === 200 && st.impressions === 2600 && st.reactions === 41 && st.members_reached === 1900 && st.profile_views === 7, st);

// ---- 4. a post not live yet gets nothing
const draft = (await call(tab, 'POST', '/posts', { title: 'Bulk draft ' + run, body: 'x', for_founder: 'Tabish', owner: 'Tabish' })).j;
if (draft && draft.id) sql("UPDATE posts SET url = '" + liUrl('7000000000000000777') + "' WHERE id = '" + draft.id + "'");
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf('7000000000000000777', cells('5', '5', '1'))] });
ok('a post that is not live is counted and left alone', r.s === 200 && r.j.updated === 0 && (r.j.not_live === 1 || r.j.not_found === 1) && sqlRows("SELECT post_id FROM post_stats WHERE post_id = '" + (draft && draft.id) + "'").length === 0, r.j);

// ---- 5. break it: bad input
for (const [what, body] of [['nothing', null], ['a list', []], ['no head', { rows: [] }], ['a head of text', { head: 'x', rows: [] }], ['rows of text', { head: HEAD, rows: 'x' }], ['not the post table', { head: ['Name', 'Price'], rows: [{ url: liUrl(A.id), cells: ['a', '1'] }] }], ['__proto__', { head: ['__proto__', 'Impressions'], rows: [{ url: liUrl(notIn), cells: ['1', '77'] }], __proto__: { x: 1 } }]]) {
  r = await btn(key, 'POST', '/save/numbers-bulk', body);
  ok('bad input (' + what + ') is a clean answer, never a crash', r.s === 400 || r.s === 200, r.s);
}
ok('the __proto__ try polluted nothing', ({}).x === undefined && ({}).impressions === undefined);
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: Array.from({ length: 51 }, (_, i) => rowOf(idAt(Date.now() - i * 1000), cells('1', '1', '1'))) });
ok('more than 50 rows in one go is refused', r.s === 400, r.s);
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [{ url: 'https://evil.example/feed/update/urn:li:activity:' + A.id + '/', cells: cells('9999', '1', '1') }, { url: 'javascript:alert(1)', cells: cells('9999', '1', '1') }, { url: { a: 1 }, cells: [] }, null, 'x'] });
ok('links on other sites and odd rows are counted as bad, nothing saved', r.s === 200 && r.j.updated === 0 && r.j.bad === 5, r.j);
ok('so the post kept its numbers', sqlRows("SELECT impressions FROM post_stats WHERE post_id = '" + A.pid + "'")[0].impressions === 1500);
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(A.id, ['<img src=x onerror=alert(1)>', '99999999999999', 'NaN', '-5', '1e9', '0x10', '1,23', ' ', '', '3.5', '1,0000', '٣', '9'.repeat(30)])] });
ok('text, huge, negative and odd numbers are no numbers', r.s === 200 && r.j.updated === 0 && sqlRows("SELECT impressions FROM post_stats WHERE post_id = '" + A.pid + "'")[0].impressions === 1500, r.j);
r = await btn(key, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(A.id, cells('777', '1', '1'))], text: 'x'.repeat(2e6) });
ok('a huge body is refused, never a crash', r.s === 400 || r.s === 413, r.s);

// ---- 6. keys, roles, tokens, origin
r = await call(tab, 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(A.id, cells('1', '1', '1'))] }); ok('a signed-in cookie alone cannot use it', r.s === 401, r.s);
r = await btn('uk_' + '0'.repeat(64), 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(A.id, cells('1', '1', '1'))] }); ok('a made-up key cannot', r.s === 401, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/save/numbers-bulk', { head: HEAD, rows: [rowOf(A.id, cells('1', '1', '1'))] }, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot', r.s === 401, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call('', 'POST', '/save/numbers-bulk', { head: HEAD, rows: [] }); ok('signed out cannot', r.s === 401, r.s);
r = await btn(key, 'GET', '/save/numbers-bulk'); ok('a GET is not served', r.s === 404 || r.s === 405, r.s);
ok('after all that, post A still holds the last good numbers', sqlRows("SELECT impressions, reactions FROM post_stats WHERE post_id = '" + A.pid + "'")[0].impressions === 1500);

for (const p of [A, B, C]) { for (const t of ['post_stat_readings', 'post_stats', 'post_versions']) sql('DELETE FROM ' + t + " WHERE post_id = '" + p.pid + "'"); sql("DELETE FROM posts WHERE id = '" + p.pid + "'"); }
if (draft && draft.id) sql("DELETE FROM posts WHERE id = '" + draft.id + "'");
done('bulk numbers');
