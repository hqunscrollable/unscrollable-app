// 1.9.13: a client's own sign-in and space. The founder gives her a sign-in; she sets her password, signs in and stays signed in;
// she sees only her space; she suggests posts on a day; approved scheduled posts go out by themselves; approval links open her space.
import { ok, done, login, call as call0, sql, sqlRows, B } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };

const LI = process.env.UNS_FAKE_LI;
const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const today = new Date().toISOString().slice(0, 10), day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const client = async (name) => (await call(tab, 'POST', '/clients', { name: name + ' ' + run, owner: 'Tabish' })).j.id;
const cA = await client('Katarzyna Test'), cB = await client('Other Client');
const loginA = 'kasia' + run;

// ---- the founder gives her a sign-in
let r = await call(tab, 'POST', '/clients/' + cA + '/signin', { login_id: loginA });
ok('a founder gives a client her own sign-in, with a setup link', r.s === 200 && /^\/app\/reset\.html#[0-9a-f]{48}$/.test(r.j.path) && r.j.login_id === loginA, r.j);
const setupTok = r.j.path.split('#')[1];
ok('the setup link lasts 7 days', sqlRows("SELECT expires_at FROM reset_tokens WHERE user_id = (SELECT id FROM users WHERE login_id = '" + loginA + "')")[0].expires_at > day(6));
r = await call(tab, 'POST', '/clients/' + cA + '/signin', { login_id: 'another' + run }); ok('one sign-in per client', r.s === 409, r.j);
r = await call(tab, 'POST', '/clients/' + cB + '/signin', { login_id: loginA }); ok('a taken sign-in ID is refused', r.s === 409, r.j);
for (const [b, why] of [[{ login_id: 'A!' }, 'a bad ID'], [{ login_id: '' }, 'no ID'], [{ login_id: ['x'] }, 'a list']]) { r = await call(tab, 'POST', '/clients/' + cB + '/signin', b); ok('refused: ' + why, r.s === 400, r.j); }
r = await call(tab, 'POST', '/clients/cl_nope/signin', { login_id: 'nobody' + run }); ok('an unknown client is 404', r.s === 404, r.s);
for (const [label, ck, extra] of [['signed out', '', {}], ['a contractor', con, {}], ['no x-uns header', tab, { 'x-uns': null }], ['a foreign origin', tab, { origin: 'https://evil.example' }]]) {
  r = await call(ck, 'POST', '/clients/' + cB + '/signin', { login_id: 'x' + run }, extra); ok(label + ' cannot give a sign-in', r.s === 401 || r.s === 403, r.s);
}
r = await call(tab, 'GET', '/clients'); const rowA = r.j.clients.find((c) => c.id === cA);
ok('the client list shows her sign-in, never its password or link', rowA && rowA.signin && rowA.signin.login_id === loginA && rowA.signin.waiting === true && !JSON.stringify(r.j).includes(setupTok), rowA && rowA.signin);

// ---- she sets her password and signs in
r = await call('', 'POST', '/reset', { token: setupTok, password: 'her-own-pass-123456' }); ok('she sets her own password with the link', r.s === 200, r.j);
const her = (await login(loginA, 'her-own-pass-123456')).cookie;
ok('she signs in', !!her);
r = await call(her, 'GET', '/me'); ok('the app knows she is a client', r.s === 200 && r.j.role === 'client', r.j);
const sess = () => sqlRows("SELECT expires_at FROM sessions WHERE user_id = (SELECT id FROM users WHERE login_id = '" + loginA + "') ORDER BY expires_at DESC LIMIT 1")[0];
sql("UPDATE sessions SET created_at = '2025-01-01 00:00:00', expires_at = '" + day(2) + "' WHERE user_id = (SELECT id FROM users WHERE login_id = '" + loginA + "')");
r = await call(her, 'GET', '/door');
ok('opening her space keeps her signed in: 90 more days, even long after she first signed in', r.s === 200 && sess().expires_at > day(85), sess());

// ---- she sees only her space
const mk = async (cid, extra = {}) => (await call(tab, 'POST', '/posts', { title: 'Space ' + run, body: 'Words for ' + cid, client_id: cid, ...extra })).j.id;
const pA = await mk(cA), pB = await mk(cB);
for (const p of [pA, pB]) await call(tab, 'PATCH', '/posts/' + p, { status: 'review' });
r = await call(her, 'GET', '/door');
ok('her space lists her posts and never another client\'s', JSON.stringify(r.j).includes(pA) && !JSON.stringify(r.j).includes(pB) && !JSON.stringify(r.j).includes('Other Client'), Object.keys(r.j));
r = await call(her, 'GET', '/door/posts/' + pB); ok("another client's post is not found", r.s === 404, r.s);
for (const path of ['/data', '/delivery', '/clients', '/analytics', '/posts/' + pA, '/calendar', '/leads', '/tasks', '/save-keys', '/linkedin/me', '/inspiration', '/admin/users']) {
  r = await call(her, 'GET', path); ok('a client cannot open ' + path, r.s === 403 || r.s === 404, r.s);
}
r = await call(her, 'PATCH', '/posts/' + pA, { body: 'sneaky' }); ok('a client cannot change a post the founders way', r.s === 403, r.s);
r = await call(her, 'POST', '/door/posts/' + pA + '/approve', { draft: 1 }); ok('she approves her post from her space', r.s === 200, r.j);
r = await call(her, 'POST', '/door/posts/' + pB + '/approve', { draft: 1 }); ok("she cannot approve another client's post", r.s === 404, r.s);
r = await call(her, 'POST', '/door/posts/' + pA + '/approve', { draft: 1 }, { origin: 'https://evil.example' }); ok('a foreign origin cannot act in her space', r.s === 403, r.s);
r = await call('', 'GET', '/door'); ok('no sign-in and no link: no space', r.s === 401 || r.s === 404, r.s);

// ---- she suggests a post on a day
r = await call(her, 'POST', '/door/suggest', { date: day(3), text: 'Open to <b>work</b> is not a strategy.\nHere is why.', time: '09:30' });
ok('she suggests a post on a day', r.s === 200 && r.j.id, r.j);
const sp = r.j.id;
let s = sqlRows("SELECT client_id, status, scheduled_date, post_time, title, body, version, suggested FROM posts WHERE id = '" + sp + "'")[0];
ok('it is her Draft 1, her own words, on that day', s.client_id === cA && s.status === 'draft' && s.scheduled_date === day(3) && s.post_time === '09:30' && s.version === 1 && s.suggested === 1 && s.body.startsWith('Open to <b>work</b>') && s.title === 'Open to <b>work</b> is not a strategy.', s);
ok('Draft 1 is marked as hers', sqlRows("SELECT source FROM post_versions WHERE post_id = '" + sp + "' AND n = 1")[0].source === 'client');
ok('we get an Inbox note', sqlRows("SELECT COUNT(*) AS n FROM inbox_items WHERE post_id = '" + sp + "' AND text LIKE '%suggested%'")[0].n === 1);
r = await call(her, 'GET', '/door'); ok('she sees her idea on her calendar', JSON.stringify(r.j.calendar || r.j).includes('Your idea'), r.j.calendar);
for (const [b, why] of [[{ date: day(-1), text: 'x' }, 'a past day'], [{ date: day(3), text: '' }, 'no words'], [{ date: day(3), text: 'x'.repeat(3001) }, 'too long'], [{ date: 'soon', text: 'x' }, 'not a day']]) {
  r = await call(her, 'POST', '/door/suggest', b); ok('suggestion refused: ' + why, r.s === 400, r.j);
}
r = await call(her, 'POST', '/door/suggest', undefined, {}, 'x'.repeat(150000)); ok('a 150 KB body is 413', r.s === 413, r.s);
r = await call(her, 'POST', '/door/suggest', { date: day(3), text: 'x' }, { 'x-uns': null }); ok('no x-uns header is refused', r.s === 403, r.s);
r = await call('', 'POST', '/door/suggest', { date: day(3), text: 'x' }); ok('no sign-in, no suggestion', r.s === 401 || r.s === 404, r.s);
const up = async (ck, pid, extra = {}) => { const h = { 'x-uns': '1', cookie: ck, 'content-type': 'application/octet-stream', 'x-file-name': 'idea.png', ...extra }; for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  const f = () => fetch(B + '/app/api/door/posts/' + pid + '/files', { method: 'POST', headers: h, body: PNG }); let x; try { x = await f(); } catch { x = await f(); } return x.status; };
ok('she adds a photo to her idea', (await up(her, sp)) === 200);
ok('not to a post she did not suggest', (await up(her, pA)) === 403);
ok("not to another client's post", (await up(her, pB)) === 404);
await call(tab, 'PATCH', '/posts/' + sp, { body: 'Our edit of her idea' });
ok('not once we have started editing it', (await up(her, sp)) === 409);
for (let i = 0; i < 20; i++) await call(her, 'POST', '/door/suggest', { date: day(4), text: 'idea ' + i });
r = await call(her, 'POST', '/door/suggest', { date: day(4), text: 'one too many' }); ok('20 ideas a day, then a polite stop', r.s === 429, r.j);

// ---- an approval link opens her space when she is signed in
await call(tab, 'PATCH', '/posts/' + pB, { status: 'draft' });
const pR = await mk(cA); await call(tab, 'PATCH', '/posts/' + pR, { status: 'review' });
const link = (await call(tab, 'POST', '/posts/' + pR + '/link', {})).j.url, lt = link.split('/app/r/')[1];
r = await call(her, 'GET', '/review/' + lt); ok('signed in, the approval link points to the post in her space', r.s === 200 && r.j.space === '/app/c/#post=' + pR, r.j.space);
r = await call('', 'GET', '/review/' + lt); ok('without her sign-in it is the normal approval page', r.s === 200 && !r.j.space, r.j.space);
const pBl = await mk(cB); await call(tab, 'PATCH', '/posts/' + pBl, { status: 'review' });
const lb = (await call(tab, 'POST', '/posts/' + pBl + '/link', {})).j.url.split('/app/r/')[1];
r = await call(her, 'GET', '/review/' + lb); ok("another client's link never points into her space", r.s === 200 && !r.j.space, r.j.space);

// ---- emailing an approval link
r = await call(tab, 'POST', '/posts/' + pR + '/link/email', { url: link }); ok('no email on file: a clear answer, nothing sent', r.s === 409 && /No email/.test(r.j.error), r.j);
sql("UPDATE users SET email = 'kasia@example.org' WHERE login_id = '" + loginA + "'");
r = await call(tab, 'POST', '/posts/' + pR + '/link/email', { url: link }); ok('with an email but no mail service here: a clear answer', r.s === 503 || r.s === 200, r.j);
const linkB = (await call(tab, 'POST', '/posts/' + pBl + '/link', {})).j.url;
r = await call(tab, 'POST', '/posts/' + pR + '/link/email', { url: linkB }); ok("another post's link is never sent", r.s === 409, r.j);
r = await call(tab, 'POST', '/posts/' + pR + '/link/email', { url: 'https://evil.example/app/r/pl_' + 'a'.repeat(64) }); ok('a made-up link is never sent', r.s === 409, r.j);
r = await call(tab, 'POST', '/posts/' + pR + '/link/email', { url: 'https://evil.example/app/r/' + link.split('/app/r/')[1] }); ok('a real code on a strange address is only ever sent as our own link', (r.s === 503 || r.s === 200) && !JSON.stringify(r.j).includes('evil'), r.j);
r = await call(tab, 'POST', '/posts/' + pR + '/link/email', { url: '<script>' }); ok('nonsense is refused', r.s === 400, r.j);
r = await call(her, 'POST', '/posts/' + pR + '/link/email', { url: link }); ok('a client cannot send links', r.s === 403, r.s);
r = await call('', 'POST', '/posts/' + pR + '/link/email', { url: link }); ok('signed out cannot send links', r.s === 401, r.s);

// ---- scheduled posts go out by themselves
const TICK = B + '/__scheduled?cron=' + encodeURIComponent('*/5 * * * *');
const tick = async () => { try { return (await fetch(TICK)).status; } catch { return (await fetch(TICK)).status; } };
const pick = (res, name) => (res.headers.getSetCookie ? res.headers.getSetCookie() : []).map((c) => c.split(';')[0]).find((c) => c.startsWith(name + '=') && c.length > name.length + 1) || '';
async function connectClient(cid, sub) {
  const x = await fetch(B + '/app/api/linkedin/clients/' + cid + '/connect', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', cookie: tab }, body: '{}' });
  const j = await x.json(), lis = pick(x, 'uns_lis'), u = new URL(j.url); u.searchParams.set('sub', sub); u.searchParams.set('name', 'Auto ' + sub);
  const cb = (await fetch(u, { redirect: 'manual' })).headers.get('location');
  return (await fetch(cb, { redirect: 'manual', headers: { cookie: [tab, lis].filter(Boolean).join('; ') } })).status;
}
const SUB = 'auto' + run;
ok('her LinkedIn connects', (await connectClient(cA, SUB)) === 302);
const fakePosts = async () => (await (await fetch(LI + '/_posts?sub=' + SUB)).json()).posts.length;
async function scheduled(time, dayOff = 0, approve = true) {
  const p = await mk(cA, { body: 'Auto ' + time + ' ' + Math.random() });
  await call(tab, 'PATCH', '/posts/' + p, { status: 'review' });
  if (approve) await call(tab, 'POST', '/posts/' + p + '/approve', { note: 'said yes on the call' });
  await call(tab, 'PATCH', '/posts/' + p, { scheduled_date: day(dayOff), post_time: time, tz: 'UTC' });
  if (approve) await call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' });
  return p;
}
const hhmm = (ms) => new Date(ms).toISOString().slice(11, 16);
const due = await scheduled(hhmm(Date.now() - 10 * 60000));
const later = await scheduled(hhmm(Date.now() + 3 * 3600000), Date.now() + 3 * 3600000 > Date.parse(today + 'T23:59:59Z') ? 1 : 0);
const noTime = await scheduled(null);
const before = await fakePosts();
ok('the timer runs', (await tick()) === 200);
const st = (p) => sqlRows("SELECT status, url, auto_tries FROM posts WHERE id = '" + p + "'")[0];
ok('an approved scheduled post whose time has come goes out by itself', st(due).status === 'published' && /linkedin\.com/.test(st(due).url), st(due));
ok('one later today waits', st(later).status === 'scheduled', st(later));
ok('one without a time waits for a person', st(noTime).status === 'scheduled', st(noTime));
await tick(); await Promise.all([tick(), tick()]);
ok('it went to LinkedIn once, whatever the timer does', (await fakePosts()) === before + 1, [before, await fakePosts()]);
ok('we hear that it went out', sqlRows("SELECT COUNT(*) AS n FROM inbox_items WHERE post_id = '" + due + "' AND text LIKE '%went out%'")[0].n === 1);

// ---- switching her sign-in off
r = await call(tab, 'POST', '/clients/' + cA + '/signin/off'); ok('a founder switches her sign-in off', r.s === 200, r.j);
r = await call(her, 'GET', '/door'); ok('she is signed out at once', r.s === 401 || r.s === 404, r.s);
r = await call(tab, 'POST', '/clients/' + cA + '/signin/link'); ok('a new setup link switches her back on', r.s === 200 && /reset\.html#/.test(r.j.path), r.j);

done('client space');
