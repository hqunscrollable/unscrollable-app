// 1.9.12.1: one LinkedIn post, two ids. Saving it again by its other id finds the post, never a copy; an export file with the other id is accepted.
// And Delete for live posts: founders only, with a confirm, removes it from UNS only.
import { readFileSync } from 'node:fs';
import { ok, done, login, call as call0, sql, sqlRows } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const key = (await call(tab, 'POST', '/save-keys', { label: 'twins ' + run })).j.key;
const btn = (method, path, body) => call('', method, path, body, { authorization: 'Bearer ' + key, 'x-uns': null, origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop' });
const idAt = (ms) => String((BigInt(Math.floor(ms)) << 22n) + BigInt(Math.floor(Math.random() * 4e6)));
const count = (like) => sqlRows("SELECT COUNT(*) AS n FROM posts WHERE url LIKE '%" + like + "%' OR li_urn LIKE '%" + like + "%'")[0].n;

// a post that went out with Publish now: LinkedIn gave back its share id
async function published(who, t) {
  const sid = idAt(t), id = (await call(tab, 'POST', '/posts', { title: 'Twin ' + run, body: '', for_founder: who })).j.id;
  await call(tab, 'PATCH', '/posts/' + id, { status: 'published', url: 'https://www.linkedin.com/feed/update/urn:li:share:' + sid + '/' });
  sql("UPDATE posts SET li_urn = 'urn:li:share:" + sid + "', published_at = '" + new Date(t).toISOString() + "' WHERE id = '" + id + "'");
  return { id, sid };
}

// ---- the same post, saved again by its feed id
const t0 = Date.now() - 3600000, a = await published('Tabish', t0);
const act = idAt(t0 + 7000);   // the feed id, 7 seconds later, like PO-0006 and PO-0010
let r = await btn('POST', '/save/linkedin', { url: 'https://www.linkedin.com/feed/update/urn:li:activity:' + act + '/', text: 'The words from the feed', author: 'Tabish' , for_founder: 'Tabish' });
ok('saving it by its other id finds the post, no copy', r.s === 200 && r.j.id === a.id && r.j.created === false, r.j);
ok('still only one post for it', count(act) === 0 && count(a.sid) === 1);
ok('its missing text is filled in', sqlRows("SELECT body FROM posts WHERE id = '" + a.id + "'")[0].body === 'The words from the feed');
r = await btn('POST', '/save/linkedin', { url: 'https://www.linkedin.com/feed/update/urn:li:activity:' + act + '/', text: 'Other words', for_founder: 'Tabish' });
ok('saving again never overwrites text it already has', r.j.id === a.id && sqlRows("SELECT body FROM posts WHERE id = '" + a.id + "'")[0].body === 'The words from the feed');

// ---- a different post: minutes apart, or someone else's at the same moment
const far = idAt(t0 + 5 * 60000);
r = await btn('POST', '/save/linkedin', { url: 'https://www.linkedin.com/feed/update/urn:li:activity:' + far + '/', text: 'Another post', for_founder: 'Tabish' });
ok('a post five minutes later is a new post', r.s === 200 && r.j.created === true && r.j.id !== a.id, r.j);
const same = idAt(t0 + 3000);
r = await btn('POST', '/save/linkedin', { url: 'https://www.linkedin.com/feed/update/urn:li:activity:' + same + '/', text: "Ali's post", for_founder: 'Ali' });
ok("Ali's post at the same moment is Ali's own post, not Tabish's", r.s === 200 && r.j.created === true && r.j.id !== a.id, r.j);

// ---- the export file names the post by its other id
const b = await published('Mehak', Date.parse('2026-11-20T15:15:00Z') - 4000);   // the sample file's post id is 7400000000000000001: its own time, see below
const fileId = '7400000000000000001', ft = Number(BigInt(fileId) >> 22n);
sql("UPDATE posts SET url = 'https://www.linkedin.com/feed/update/urn:li:share:" + idAt(ft - 5000) + "/', li_urn = NULL WHERE id = '" + b.id + "'");
const file = readFileSync(new URL('../fixtures/li-export-sample.xlsx', import.meta.url)).toString('base64');
r = await call(tab, 'POST', '/posts/' + b.id + '/stats/file', { file });
ok('an export file with the feed id is accepted for a post published with its share id', r.s === 200 && r.j.numbers.impressions === 1234, r.j);
sql("UPDATE posts SET url = 'https://www.linkedin.com/feed/update/urn:li:share:" + idAt(ft - 10 * 60000) + "/' WHERE id = '" + b.id + "'");
r = await call(tab, 'POST', '/posts/' + b.id + '/stats/file', { file });
ok('a file for a post ten minutes away is still refused', r.s === 409 && /different post/i.test(r.j.error), r.j);

// ---- Delete for live posts
const d = await published('Tabish', Date.now() - 7200000);
await call(tab, 'PUT', '/posts/' + d.id + '/stats', { impressions: 10 });
await call(tab, 'PUT', '/posts/' + d.id + '/takeaway', { verdict: 'miss', note: 'gone' });
r = await call(tab, 'DELETE', '/posts/' + d.id);
ok('a live post needs the confirm step', r.s === 409 && /confirm/i.test(r.j.error) && count(d.sid) === 1, r.j);
for (const [label, ck, extra] of [['signed out', '', {}], ['a contractor', con, {}], ['no x-uns header', tab, { 'x-uns': null }], ['a foreign origin', tab, { origin: 'https://evil.example' }]]) {
  r = await call(ck, 'DELETE', '/posts/' + d.id + '?confirm=live', undefined, extra); ok(label + ' cannot delete a live post', r.s === 401 || r.s === 403, r.s);
}
r = await btn('DELETE', '/posts/' + d.id + '?confirm=live'); ok('the button key cannot delete', r.s === 401 || r.s === 403, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'DELETE', '/posts/' + d.id + '?confirm=live', undefined, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot delete', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
ok('it is all still there', count(d.sid) === 1);
r = await call(tab, 'DELETE', '/posts/' + d.id + '?confirm=live');
ok('with the confirm, a founder removes it from UNS', r.s === 200 && count(d.sid) === 0, r.j);
ok('its numbers, drafts and plan go with it', sqlRows("SELECT (SELECT COUNT(*) FROM post_stats WHERE post_id = '" + d.id + "') + (SELECT COUNT(*) FROM post_versions WHERE post_id = '" + d.id + "') + (SELECT COUNT(*) FROM post_comment_plan WHERE post_id = '" + d.id + "') AS n")[0].n === 0);
r = await call(tab, 'DELETE', '/posts/' + d.id + '?confirm=live'); ok('deleting it twice is a plain 404', r.s === 404, r.s);
const sending = await published('Ali', Date.now() - 60000);
sql("UPDATE posts SET li_started_at = '" + new Date().toISOString() + "' WHERE id = '" + sending.id + "'");
r = await call(tab, 'DELETE', '/posts/' + sending.id + '?confirm=live'); ok('a post going out to LinkedIn right now cannot be deleted', r.s === 409, r.j);
const dr = (await call(tab, 'POST', '/posts', { title: 'Plain draft ' + run, body: 'x', for_founder: 'Ali' })).j.id;
r = await call(tab, 'DELETE', '/posts/' + dr); ok('a draft still deletes with no confirm', r.s === 200, r.j);

done('two ids and delete');
