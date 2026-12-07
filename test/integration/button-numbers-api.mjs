// 1.9.27: the button upgrade. A client's LinkedIn profile link, numbers saved from LinkedIn's Post analytics page,
// every saving of numbers kept as a reading (so growth shows), and many export files at once.
// The security pass is in here too: keys, roles, Claude tokens, origin, bad and huge input, HTML, other people's posts, doubles.
import { readFileSync } from 'node:fs';
import { ok, done, login, call as call0, sql, sqlRows } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const EXT = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const btn = (key, method, path, body, extra = {}, raw) => call('', method, path, body, { authorization: 'Bearer ' + key, 'x-uns': null, origin: EXT, ...extra }, raw);
const idAt = (ms) => String((BigInt(ms) << 22n) + BigInt(Math.floor(Math.random() * 4e6)));
const liUrl = (id) => 'https://www.linkedin.com/feed/update/urn:li:activity:' + id + '/';
const file = readFileSync(new URL('../fixtures/li-export-sample.xlsx', import.meta.url)).toString('base64');
const page = (author, { imp = '4,182', reach = '2,622', reactions = '61' } = {}) => ['Post analytics', 'Export', author + ' posted this • 3h', 'The start of the post', '…',
  'Discovery', imp, 'Impressions', 'In-network (followers and connections)', '49%', reach, 'Members reached',
  'Profile activity', '34', 'Profile viewers from this post', '22', 'Followers gained from this post',
  'Social engagement', 'Reactions', reactions, 'Comments', '18', 'Reposts', '3'].join('\n');
const readings = (pid) => sqlRows("SELECT source, numbers FROM post_stat_readings WHERE post_id = '" + pid + "' ORDER BY id");

let r = await call(tab, 'POST', '/save-keys', { label: 'Button numbers ' + run });
const key = r.j.key;
const slug = 'btn-client-' + run;
const cid = (await call(tab, 'POST', '/clients', { name: 'Button Client ' + run, owner: 'Tabish' })).j.id;
const cid2 = (await call(tab, 'POST', '/clients', { name: 'Other Button Client ' + run, owner: 'Ali' })).j.id;

// ---- 1. a client's LinkedIn profile link
r = await call(tab, 'PATCH', '/clients/' + cid, { linkedin_url: 'https://www.linkedin.com/in/BTN-Client-' + run + '/?trk=x' });
ok('a client gets a LinkedIn profile link', r.s === 200, r);
r = await call(tab, 'GET', '/clients');
const me = r.j && r.j.clients.find((c) => c.id === cid);
ok('it is kept as a clean profile link', r.s === 200 && me && me.linkedin_url === 'https://www.linkedin.com/in/' + slug + '/', me && me.linkedin_url);
for (const [v, why] of [['https://evil.example/in/x/', 'another site'], ['https://www.linkedin.com/company/acme/', 'a company page'], ['javascript:alert(1)', 'a script link'], [['x'], 'a list'], ['https://www.linkedin.com/in/' + 'a'.repeat(600), 'a huge link']]) {
  r = await call(tab, 'PATCH', '/clients/' + cid2, { linkedin_url: v }); ok('a profile link that is ' + why + ' is refused', r.s === 400, r.s);
}
r = await call(tab, 'PATCH', '/clients/' + cid2, { linkedin_url: 'https://www.linkedin.com/in/' + slug });
ok('two clients cannot share one profile', r.s === 409, r);
r = await call(con, 'PATCH', '/clients/' + cid2, { linkedin_url: 'https://www.linkedin.com/in/x-' + run }); ok('a contractor cannot set it', r.s === 403, r.s);

// ---- 2. the button finds the client by the author's profile link, even with another name
const id1 = idAt(Date.now() - 5 * 3600000);
r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(id1), text: 'Client post', author: 'Kasia Nickname', author_url: 'https://www.linkedin.com/in/' + slug + '/' });
ok('a post is matched to the client by the profile link', r.s === 200 && r.j.created && r.j.whose.client_id === cid, r.j);
const p1 = r.j.id;
r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(idAt(Date.now() - 4 * 3600000)), text: 'x', author: 'Kasia Nickname', author_url: 'https://www.linkedin.com/in/someone-else-' + run + '/' });
ok('a stranger with an unknown profile is not matched', r.s === 400 && r.j.needs_whose, r.j);
r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(idAt(Date.now() - 4 * 3600000)), text: 'x', author: 'Kasia Nickname', author_url: 'https://evil.example/in/' + slug + '/' });
ok('a profile link on another site is not matched', r.s === 400 && r.j.needs_whose, r.j);
r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(idAt(Date.now() - 4 * 3600000)), text: 'x', author: 'Kasia Nickname', author_url: { a: 1 } });
ok('a profile link that is not text is ignored, never a crash', r.s === 400 && r.j.needs_whose, r);

// ---- 3. numbers from the Post analytics page
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(id1), text: page('Kasia Nickname') });
ok('numbers from the analytics page go on the saved post', r.s === 200 && r.j.post_id === p1 && r.j.created === false && r.j.numbers.impressions === 4182, r.j);
let st = sqlRows("SELECT * FROM post_stats WHERE post_id = '" + p1 + "'")[0];
ok('every number on the page is kept', st && st.impressions === 4182 && st.members_reached === 2622 && st.profile_views === 34 && st.followers_gained === 22 && st.reactions === 61 && st.comments === 18 && st.reposts === 3 && st.source === 'page', st);
ok('and kept as a reading', readings(p1).length === 1 && readings(p1)[0].source === 'page' && JSON.parse(readings(p1)[0].numbers).impressions === 4182, readings(p1));
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(id1), text: page('Kasia Nickname') });
ok('the same numbers again add no second reading (a double tap)', r.s === 200 && readings(p1).length === 1, readings(p1).length);
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(id1), text: page('Kasia Nickname', { imp: '5,900', reactions: '80' }) });
ok('new numbers later add a reading, so growth shows', r.s === 200 && readings(p1).length === 2, readings(p1).length);
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(id1), text: 'Post analytics\n6,000\nImpressions' });
st = sqlRows("SELECT impressions, reactions, comments FROM post_stats WHERE post_id = '" + p1 + "'")[0];
ok('a page with fewer numbers keeps the ones it did not show', r.s === 200 && st.impressions === 6000 && st.reactions === 80 && st.comments === 18, st);
r = await call(tab, 'GET', '/posts/' + p1);
ok('the post shows its readings, newest first', r.s === 200 && Array.isArray(r.j.readings) && r.j.readings.length === 3 && r.j.readings[0].numbers.impressions === 6000 && r.j.readings[2].numbers.impressions === 4182, r.j && r.j.readings);
ok('a reading says where it came from and who saved it', r.j.readings[0].source === 'page' && r.j.readings[0].by === 'Tabish' && r.j.readings[0].at, r.j.readings[0]);

// a post not in UNS yet: made from the page, owner from the name
const id2 = idAt(Date.now() - 30 * 3600000);
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(id2), text: page('Button Client ' + run) });
ok('a post not in UNS yet is made from the analytics page, for the right client', r.s === 200 && r.j.created === true && r.j.whose.client_id === cid, r.j);
const p2 = r.j.id || r.j.post_id;
let row = sqlRows("SELECT status, body, client_id, url FROM posts WHERE id = '" + p2 + "'")[0];
ok('it is live, with the start of the text, and the numbers', row && row.status === 'published' && row.body === 'The start of the post' && row.client_id === cid && sqlRows("SELECT impressions FROM post_stats WHERE post_id = '" + p2 + "'")[0].impressions === 4182, row);
const id3 = idAt(Date.now() - 31 * 3600000);
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(id3), text: page('Nobody We Know') });
ok('an unknown author asks whose post it is', r.s === 400 && r.j.needs_whose, r.j);
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(id3), text: page('Nobody We Know'), client_id: cid2 });
ok('with whose it is, it is made', r.s === 200 && r.j.created && r.j.whose.client_id === cid2, r.j);
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(id3), text: page('Nobody We Know'), client_id: 'cl_nope' });
ok('an existing post keeps its owner whatever the button says', r.s === 200 && sqlRows("SELECT client_id FROM posts WHERE id = '" + r.j.post_id + "'")[0].client_id === cid2, r.j);
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(idAt(Date.now() - 32 * 3600000)), text: page('Nobody We Know'), client_id: 'cl_nope' });
ok('a made-up client is refused', r.s === 404, r);

// bad input
for (const [b, why, want] of [
  [{ url: 'https://evil.example/x', text: page('x') }, 'a link that is not LinkedIn', 400],
  [{ url: 'https://www.linkedin.com/in/someone/', text: page('x') }, 'a profile instead of a post', 400],
  [{ url: liUrl(id1), text: 'Home\nMy network' }, 'a page that is not Post analytics', 400],
  [{ url: liUrl(id1), text: ['Post analytics'] }, 'text that is a list', 400],
  [{ url: liUrl(id1) }, 'no text', 400],
  [{ url: liUrl(id1), text: 'Post analytics\n' + 'x'.repeat(45000) }, 'a huge page', 400]
]) { r = await btn(key, 'POST', '/save/numbers', b); ok(why + ' is refused', r.s === want || r.s === 413, r.s + ' ' + JSON.stringify(r.j)); }
r = await btn(key, 'POST', '/save/numbers', undefined, {}, 'x'.repeat(200000)); ok('a 200 KB body is refused', r.s === 413 || r.s === 400, r.s);
r = await btn(key, 'POST', '/save/numbers', { url: liUrl(idAt(Date.now() - 40 * 3600000)), text: page('<img src=x onerror=alert(1)>'), for_founder: 'Ali' });
ok('HTML as the author name is only text', r.s === 200 && !/<img/.test(JSON.stringify(sqlRows("SELECT title FROM posts WHERE id = '" + r.j.post_id + "'"))), r.j);

// who may use it
r = await call(tab, 'POST', '/save/numbers', { url: liUrl(id1), text: page('x') }); ok('a signed-in cookie alone cannot use it', r.s === 401, r.s);
r = await btn('uk_' + '0'.repeat(64), 'POST', '/save/numbers', { url: liUrl(id1), text: page('x') }); ok('a made-up key cannot', r.s === 401, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/save/numbers', { url: liUrl(id1), text: page('x') }, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot', r.s === 401, r.s);
r = await call('', 'POST', '/posts/stats-file', { file }, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot send export files', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');

// typed numbers are a reading too
r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', { impressions: 7000, reactions: 90, comments: 20, reposts: 4, saves: 1, profile_views: 40, dms: 0 });
ok('typed numbers are a reading too', r.s === 200 && readings(p1).length === 4 && readings(p1)[3].source === 'typed', readings(p1));

// ---- 4. many export files at once: each finds its post by its link
r = await call(tab, 'POST', '/posts/stats-file', { file });
ok('a file for a post not in UNS says so, with the link', r.s === 404 && /not in UNS/i.test(r.j.error) && /7400000000000000001/.test(r.j.url), r.j);
const pf = (await btn(key, 'POST', '/save/linkedin', { url: 'https://www.linkedin.com/feed/update/urn:li:ugcPost:7400000000000000001/', text: 'Sample', author: 'Test Person', for_founder: 'Tabish' })).j.id;
r = await call(tab, 'POST', '/posts/stats-file', { file });
ok('a file finds its post by its link and fills the numbers', r.s === 200 && r.j.post_id === pf && r.j.numbers.impressions === 1234, r.j);
ok('and is a reading', readings(pf).length === 1 && readings(pf)[0].source === 'file', readings(pf));
r = await call(tab, 'POST', '/posts/stats-file', { file }); ok('sending the same file twice adds no second reading', r.s === 200 && readings(pf).length === 1, readings(pf).length);
r = await call(tab, 'POST', '/posts/stats-file', { file: 'bm90IGEgemlw' }); ok('a file that is not an export is refused', r.s === 400, r.s);
r = await call(tab, 'POST', '/posts/stats-file', { file: ['x'] }); ok('a file that is not text is refused', r.s === 400, r.s);
r = await call(con, 'POST', '/posts/stats-file', { file }); ok('a contractor cannot send export files', r.s === 403, r.s);
r = await call('', 'POST', '/posts/stats-file', { file }); ok('signed out cannot', r.s === 401, r.s);
r = await call(tab, 'POST', '/posts/stats-file', { file }, { 'x-uns': null }); ok('no x-uns header is refused', r.s === 403, r.s);
r = await call(tab, 'POST', '/posts/stats-file', { file }, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
r = await btn(key, 'POST', '/posts/stats-file', { file }); ok('the button key cannot send export files', r.s === 401 || r.s === 403, r.s);

// ---- 5. (1.9.28.1) numbers first, then Save to UNS: the short start is replaced by the full text
{
  const fid = idAt(Date.now() - 3 * 3600000);
  const start = ['🇩🇰The new permit opens soon.', 'From January a salary can be enough.', 'Wha'];
  const whole = '🇩🇰The new permit opens soon.\n\nFrom January a salary can be enough.\n\nWhat would you apply for?\n<img src=x onerror=alert(1)>';
  const pageStart = ['Post analytics', 'Export', 'Kasia Nickname posted this • 3h', ...start, '…', 'Discovery', '10', 'Impressions'].join('\n');
  r = await btn(key, 'POST', '/save/numbers', { url: liUrl(fid), text: pageStart, client_id: cid });
  ok('numbers first makes the post with the short start', r.s === 200 && r.j.created === true, r.j);
  const q = r.j.post_id, body = () => sqlRows("SELECT body FROM posts WHERE id = '" + q + "'")[0].body;
  ok('the start is short', body() === start.join('\n'), body());
  r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(fid), text: 'Something else that is much longer than the start we already have saved here', client_id: cid });
  ok('other words never overwrite it', r.s === 200 && body() === start.join('\n'), body());
  r = await btn('uk_' + '0'.repeat(64), 'POST', '/save/linkedin', { url: liUrl(fid), text: whole, client_id: cid });
  ok('a wrong button key changes nothing', r.s === 401 && body() === start.join('\n'), r.s);
  r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(fid), text: whole, client_id: cid });
  ok('Save to UNS then fills in the full text', r.s === 200 && r.j.created === false && r.j.id === q && body() === whole, body());
  const v = sqlRows("SELECT body FROM post_versions WHERE post_id = '" + q + "'");
  ok('the version holds the full text too', v.length === 1 && v[0].body === whole, v);
  r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(fid), text: start.join('\n'), client_id: cid });
  ok('saving the short start again does not cut it', r.s === 200 && body() === whole, body());
}

// leave the sample post free for the other tests
for (const t of ['post_stat_readings', 'post_stats', 'post_versions']) sql('DELETE FROM ' + t + " WHERE post_id = '" + pf + "'");
sql("DELETE FROM posts WHERE id = '" + pf + "'");
done('button numbers');
