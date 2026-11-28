// 1.9.8: finishing a live post (type, text, visuals), the takeaway note, and what worked by post type in Analytics.
import { ok, done, login, call as call0, sqlRows, B } from '../helpers.mjs';
// The database checks run as separate processes and can take a few seconds, so a kept-alive connection may drop meanwhile. Retry once then.
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const up = async (cookie, pid, bytes) => { const f = (u, o) => fetch(u, o).catch((e) => { if (e && e.cause && e.cause.code === 'ECONNRESET') return fetch(u, o); throw e; }); const r = await f(B + '/app/api/posts/' + pid + '/files', { method: 'POST', headers: { 'x-uns': '1', cookie, 'content-type': 'application/octet-stream', 'x-file-name': 'cover.png' }, body: bytes }); return r.status; };
const li = () => 'https://www.linkedin.com/feed/update/urn:li:activity:' + String(7300000000000000000 + Math.floor(Math.random() * 1e15)) + '/';
const row = (pid) => sqlRows("SELECT status, version, post_type, body, title, url, scheduled_date, post_time, logged, verdict, takeaway, takeaway_by FROM posts WHERE id = '" + pid + "'")[0];
const cid = (await call(tab, 'POST', '/clients', { name: 'Live posts client ' + run, owner: 'Tabish' })).j.id;
const logPost = async (extra) => (await call(tab, 'POST', '/posts/log', { url: li(), date: '2026-11-10', time: '10:00', ...extra })).j.id;

// ---- a logged post can be finished after the fact
const p = await logPost({ for_founder: 'Tabish' });
ok('a logged post is marked as logged', row(p).logged === 1, row(p));
let r = await call(tab, 'PATCH', '/posts/' + p, { post_type: 'video', body: 'The words that went out', title: 'Video on hooks' });
ok('a live post takes a type, text and title', r.s === 200 && row(p).post_type === 'video' && row(p).body === 'The words that went out' && row(p).title === 'Video on hooks', [r.j, row(p)]);
ok('it stays live and keeps one draft', row(p).status === 'published' && row(p).version === 1, row(p));
ok('the text is the same in its draft history', sqlRows("SELECT body FROM post_versions WHERE post_id = '" + p + "' AND n = 1")[0].body === 'The words that went out');
const WEBP = new Uint8Array([...asc('RIFF'), 30, 0, 0, 0, ...asc('WEBP'), ...asc('VP8 '), 10, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, 100, 0, 80, 0, 0, 0]);   // 1.9.9.1: LinkedIn images copy as WebP
const upW = await up(tab, p, WEBP); ok('a WebP image (as copied from LinkedIn) can be added to a live post', upW === 200, upW);
const upS = await up(tab, p, PNG); ok('a cover screenshot can be added to a live post', upS === 200, upS);
for (const [b, why] of [[{ url: li() }, 'its link'], [{ scheduled_date: '2026-11-11' }, 'its day'], [{ post_time: '11:00' }, 'its time'], [{ status: 'draft' }, 'its status'], [{ for_founder: 'Ali' }, 'its owner'], [{ client_id: cid }, 'a client'], [{ post_type: 'video', url: li() }, 'a type with a sneaky link']]) {
  r = await call(tab, 'PATCH', '/posts/' + p, b); ok('a live post keeps ' + why, r.s === 409, [r.s, r.j]);
}
ok('none of those changed it', row(p).scheduled_date === '2026-11-10' && row(p).post_time === '10:00' && row(p).status === 'published' && row(p).post_type === 'video', row(p));
r = await call(tab, 'PATCH', '/posts/' + p, { post_type: 'image' }); ok('an old type name is refused now', r.s === 400, r.j);
r = await call(tab, 'PATCH', '/posts/' + p, { post_type: '<script>' }); ok('a made-up type is refused', r.s === 400, r.j);

// ---- the takeaway
r = await call(tab, 'PUT', '/posts/' + p + '/takeaway', { verdict: 'hit', note: 'Hook landed. <b>Do part two</b> next week.' });
ok('a takeaway is saved on a live post', r.s === 200 && row(p).verdict === 'hit' && row(p).takeaway === 'Hook landed. <b>Do part two</b> next week.' && row(p).takeaway_by === 'Tabish', [r.j, row(p)]);
r = await call(tab, 'GET', '/posts/' + p);
ok('the post shows its takeaway and that it was logged', r.j.post.verdict === 'hit' && /part two/.test(r.j.post.takeaway) && r.j.post.logged === true, r.j.post);
for (const [b, why] of [[{ verdict: 'meh' }, 'an unknown verdict'], [{ note: 'x'.repeat(501) }, 'a long note'], [{ note: 5 }, 'a number as note']]) {
  r = await call(tab, 'PUT', '/posts/' + p + '/takeaway', b); ok('takeaway refused: ' + why, r.s === 400, r.j);
}
r = await call(tab, 'PUT', '/posts/' + p + '/takeaway', undefined, {}, 'x'.repeat(150000)); ok('a 150 KB body is 413', r.s === 413, r.s);
const draft = (await call(tab, 'POST', '/posts', { title: 'Draft ' + run, body: 'x', for_founder: 'Ali' })).j.id;
r = await call(tab, 'PUT', '/posts/' + draft + '/takeaway', { verdict: 'hit' }); ok('a draft cannot get a takeaway yet', r.s === 409, r.j);
r = await call(tab, 'PUT', '/posts/po_nothere/takeaway', { verdict: 'hit' }); ok('an unknown post is 404', r.s === 404, r.s);
for (const [label, ck, extra] of [['signed out', '', {}], ['a contractor', con, {}], ['no x-uns header', tab, { 'x-uns': null }], ['a foreign origin', tab, { origin: 'https://evil.example' }]]) {
  const a = await call(ck, 'PUT', '/posts/' + p + '/takeaway', { verdict: 'miss' }, extra);
  const b = await call(ck, 'PATCH', '/posts/' + p, { post_type: 'text' }, extra);
  ok(label + ' cannot change a live post or its takeaway', [a.s, b.s].every((s) => s === 401 || s === 403), [a.s, b.s]);
}
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'PUT', '/posts/' + p + '/takeaway', { verdict: 'miss' }, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot write a takeaway', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
ok('the takeaway is unchanged', row(p).verdict === 'hit');
r = await call(tab, 'PUT', '/posts/' + p + '/takeaway', { verdict: null, note: '' });
ok('a takeaway can be cleared', r.s === 200 && row(p).verdict === null && row(p).takeaway === null, row(p));
await call(tab, 'PUT', '/posts/' + p + '/takeaway', { verdict: 'hit', note: 'Keep this format' });

// ---- the client never sees our takeaway
const cp = await logPost({ client_id: cid });
await call(tab, 'PUT', '/posts/' + cp + '/takeaway', { verdict: 'miss', note: 'SECRET-NOTE-' + run });
const url = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url, token = url.split('#')[1];
const doorAll = JSON.stringify((await call('', 'GET', '/door', undefined, { 'x-door': token })).j);
const doorOne = JSON.stringify((await call('', 'GET', '/door/posts/' + cp, undefined, { 'x-door': token })).j);
ok('the client door never shows our takeaway', !doorAll.includes('SECRET-NOTE') && !doorOne.includes('SECRET-NOTE') && !/"verdict"/.test(doorAll + doorOne), doorAll.slice(0, 200));

// ---- what worked, by post type
await call(tab, 'PUT', '/posts/' + p + '/stats', { impressions: 3000, reactions: 90, comments: 30, reposts: 6, saves: 9 });
const t = await logPost({ for_founder: 'Tabish' });
await call(tab, 'PATCH', '/posts/' + t, { post_type: 'text' });
await call(tab, 'PUT', '/posts/' + t + '/stats', { impressions: 500, reactions: 5, comments: 1, reposts: 0, saves: 0 });
await call(tab, 'PUT', '/posts/' + t + '/takeaway', { verdict: 'miss' });
r = await call(tab, 'GET', '/analytics?owner=Tabish');
const types = r.j && r.j.results && r.j.results.by_type || [];
const v = types.find((x) => x.type === 'video'), tx = types.find((x) => x.type === 'text');
ok('Analytics compares post types', v && tx && v.label === 'Video' && v.hits >= 1 && tx.misses >= 1 && types.indexOf(v) < types.indexOf(tx), types);
const listed = (r.j.results.posts || []).find((x) => x.id === p);
ok('each post in Analytics shows its type and takeaway', listed && listed.type === 'video' && listed.verdict === 'hit' && listed.takeaway === 'Keep this format', listed);

done('live posts');
