// Client door (1.9.0): one private link per client. No sign-in: the long random token is the credential.
// The token never goes in a page address the server sees: the page reads it from the # part and sends it in the x-door header.
import { ok, done, login, call, sql, B } from '../helpers.mjs';
sql('DELETE FROM public_hits');
const tab = (await login('tabish')).cookie, con = await login('contractor1');
const door = (token, method = 'GET', path = '', body, extra = {}) => call('', method, '/door' + path, body, { 'x-door': token, ...extra });
const tokenOf = (url) => url.split('#')[1];
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);

let r = await call(tab, 'POST', '/clients', { name: 'Katarzyna Door ' + Date.now(), company: 'Hired Abroad', owner: 'Tabish' }); const cid = r.j.id;
r = await call(tab, 'POST', '/clients', { name: 'Other Client ' + Date.now(), owner: 'Ali' }); const other = r.j.id;
const mk = async (client, body, extra = {}) => (await call(tab, 'POST', '/posts', { title: 'Internal title ' + body, body, client_id: client, ...extra })).j.id;
const move = (id, status, extra = {}) => call(tab, 'PATCH', '/posts/' + id, { status, ...extra });

// her posts in every state, and one for another client
const pWait = await mk(cid, 'Waiting for Katarzyna\nsecond line', { scheduled_date: '2030-03-01', post_time: '09:00', tz: 'Europe/Warsaw' }); await move(pWait, 'review');
const pDraft = await mk(cid, 'Still with us');
const pLive = await mk(cid, 'Live post');
await move(pLive, 'review'); await call(tab, 'POST', '/posts/' + pLive + '/approve', { note: 'She said yes on a call' });
await move(pLive, 'published', { url: 'https://www.linkedin.com/posts/door-1' });
await call(tab, 'PUT', '/posts/' + pLive + '/stats', { impressions: 1500, reactions: 40, comments: 12 });
const pOther = await mk(other, 'Other client secret'); await move(pOther, 'review');
// a file on her waiting post and one on the other client's post
const upf = async (pid) => { await move(pid, 'draft'); const x = await fetch(B + '/app/api/posts/' + pid + '/files', { method: 'POST', headers: { 'x-uns': '1', cookie: tab, 'content-type': 'application/octet-stream', 'x-file-name': 'a.png' }, body: PNG }); const j = await x.json(); await move(pid, 'review'); return j.id; };
const fMine = await upf(pWait), fOther = await upf(pOther);
// a call that she may see, and one that is internal
await call(tab, 'POST', '/calendar', { title: 'Strategy call', kind: 'call', date: '2030-03-05', start_time: '14:00', client_id: cid, visible_to_client: true });
await call(tab, 'POST', '/calendar', { title: 'Internal prep', kind: 'meeting', date: '2030-03-04', client_id: cid });

// ---- making the door link: founders only
r = await call('', 'POST', '/clients/' + cid + '/door', {}); ok('signed out cannot make a door link', r.s === 401, r.s);
r = await call(con.cookie, 'POST', '/clients/' + cid + '/door', {}); ok('contractor cannot make a door link', r.s === 403, r.s);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/clients/' + cid + '/door', {}, { authorization: 'Bearer ' + cl }); ok('Claude token cannot make a door link', r.s === 403, r.s);
r = await call('', 'GET', '/clients', undefined, { authorization: 'Bearer ' + cl }); ok('Claude token cannot list clients', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'POST', '/clients/' + cid + '/door', {}, { 'x-uns': null }); ok('no x-uns header is 403', r.s === 403, r.s);
r = await call(tab, 'POST', '/clients/' + cid + '/door', {}, { origin: 'https://evil.example' }); ok('foreign origin is 403', r.s === 403, r.s);
r = await call(tab, 'POST', '/clients/c_nope/door', {}); ok('door for a missing client is 404', r.s === 404, r.s);
r = await call(tab, 'POST', '/clients/' + cid + '/door', {});
ok('door link made, token after the #', r.s === 200 && /\/app\/c\/#cd_[0-9a-f]{64}$/.test(r.j.url), r);
const t1 = tokenOf(r.j.url);
r = await call(tab, 'GET', '/clients'); let row = r.j.clients.find((c) => c.id === cid);
ok('founders see the door is on, without the token', row.door && row.door.active === true && !JSON.stringify(r.j).includes(t1), row.door);

// ---- the page itself
let rr = await fetch(B + '/app/c/');
const html = await rr.text();
ok('the door page opens with no sign-in', rr.status === 200 && /text\/html/.test(rr.headers.get('content-type')) && !/login/.test(rr.url), rr.status);
ok('the door page is not cached or indexed and keeps the strict policy', /no-store/.test(rr.headers.get('cache-control') || '') && /noindex/.test(rr.headers.get('x-robots-tag') || '') && /script-src 'self'/.test(rr.headers.get('content-security-policy') || '') && rr.headers.get('referrer-policy') === 'no-referrer');
ok('the page has no private data in it', !html.includes(t1) && !/Katarzyna Door/.test(html));
for (const f of ['/app/door.js', '/app/door.css']) { rr = await fetch(B + f); ok(f + ' is public', rr.status === 200, rr.status); }
rr = await fetch(B + '/app/c/' + t1, { redirect: 'manual' }); ok('a token in the page path is not served (it must stay after the #)', rr.status === 404, rr.status);

// ---- what she sees
r = await door(t1); const raw = JSON.stringify(r.j);
ok('door data loads with the token header', r.s === 200 && r.j.name.startsWith('Katarzyna Door') && r.j.company === 'Hired Abroad', r);
ok('waiting for her: the post in review', r.j.waiting.length === 1 && r.j.waiting[0].id === pWait && r.j.waiting[0].label === 'Waiting for Katarzyna', r.j.waiting);
ok('with us: the draft', r.j.with_us.some((x) => x.id === pDraft));
ok('live: her published post with its numbers', r.j.live.length === 1 && r.j.live[0].numbers.impressions === 1500 && r.j.numbers.impressions === 1500, r.j.live);
ok('calendar: her post date and the shared call, not the internal one', r.j.calendar.some((x) => x.kind === 'post' && x.date === '2030-03-01') && r.j.calendar.some((x) => x.label === 'Strategy call') && !raw.includes('Internal prep'), r.j.calendar);
ok('nothing from another client or inside the team leaks', !/Other client secret|Internal title|"owner"|"notes"|Tabish|Other Client/.test(raw) && !raw.includes(pOther) && !raw.includes(other), raw.slice(0, 300));
ok('answers are not cached and not indexed', /no-store/.test(r.h.get('cache-control') || '') && /noindex/.test(r.h.get('x-robots-tag') || ''));
r = await door(t1, 'GET', '/posts/' + pWait);
ok('she opens a waiting post: text, draft, files, plan', r.s === 200 && r.j.body.startsWith('Waiting for Katarzyna') && r.j.draft >= 1 && r.j.can_answer === true && r.j.files.length === 1 && r.j.planned.date === '2030-03-01', r.j);
const draftSeen = r.j.draft;
r = await door(t1, 'GET', '/posts/' + pLive); ok('she opens a live post with its link and numbers', r.s === 200 && r.j.url === 'https://www.linkedin.com/posts/door-1' && r.j.numbers.reactions === 40 && r.j.can_answer === false, r.j);

// ---- ids that belong to someone else
r = await door(t1, 'GET', '/posts/' + pOther); ok('another client\'s post is not found', r.s === 404, r.s);
r = await door(t1, 'GET', '/posts/po_nope'); ok('a made-up post is not found', r.s === 404, r.s);
let fr = await fetch(B + '/app/api/door/files/' + fMine, { headers: { 'x-door': t1 } }); const fb = new Uint8Array(await fr.arrayBuffer());
ok('her file loads with the token header', fr.status === 200 && fb.length === PNG.length && /no-store/.test(fr.headers.get('cache-control') || ''), fr.status);
fr = await fetch(B + '/app/api/door/files/' + fOther, { headers: { 'x-door': t1 } }); ok('another client\'s file is not found', fr.status === 404, fr.status);
fr = await fetch(B + '/app/api/door/files/' + fMine); ok('a file with no token is refused', fr.status === 404 || fr.status === 401, fr.status);
for (const [p, m] of [['/posts/' + pOther + '/approve', 'approve'], ['/posts/' + pOther + '/changes', 'changes'], ['/posts/' + pOther + '/comments', 'comment']]) {
  r = await door(t1, 'POST', p, { draft: 1, note: 'trying to touch another client', text: 'hello other' }); ok('she cannot ' + m + ' another client\'s post', r.s === 404, r.s);
}
r = await call(tab, 'GET', '/posts/' + pOther); ok('the other client\'s post is untouched', r.j.post.status === 'review' && !(r.j.comments || []).length, r.j.post && r.j.post.status);

// ---- bad tokens and headers
for (const bad of [null, '', 'cd_xyz', 'cd_' + 'a'.repeat(64), 'pl_' + 'a'.repeat(64), "cd_' OR 1=1 --", 'x'.repeat(5000)]) {
  r = await call('', 'GET', '/door', undefined, bad === null ? {} : { 'x-door': bad }); ok('door with token ' + JSON.stringify(bad).slice(0, 16) + ' opens nothing', (bad === null || bad === '' ? r.s === 401 : r.s === 404) && !r.j.waiting && !r.j.calendar, r.s);   // 1.9.13: no link at all means "sign in first"
}
r = await call(tab, 'GET', '/door'); ok('a founder session alone does not open a door', (r.s === 401 || r.s === 404) && !r.j.waiting && !r.j.calendar, r.s);   // only a client's own sign-in opens her space
r = await door(t1, 'POST', '/posts/' + pWait + '/comments', { text: 'hi' }, { 'x-uns': null }); ok('door write with no x-uns header is 403', r.s === 403, r.s);
r = await door(t1, 'POST', '/posts/' + pWait + '/comments', { text: 'hi' }, { origin: 'https://evil.example' }); ok('door write from a foreign origin is 403', r.s === 403, r.s);
r = await call('', 'POST', '/door/posts/' + pWait + '/comments', undefined, { 'x-door': t1 }, 'x'.repeat(150000)); ok('a 150 KB body is 413', r.s === 413, r.s);
for (const body of ['null', '[]', '"t"', '{bad']) { r = await call('', 'POST', '/door/posts/' + pWait + '/comments', undefined, { 'x-door': t1 }, body); ok('door body ' + body + ' is 400', r.s === 400, r.s); }

// ---- comments: plain text only, injected HTML stays text
r = await door(t1, 'POST', '/posts/' + pWait + '/comments', { text: '<img src=x onerror=alert(1)> please shorten', quote: 'second line' });
ok('she comments on a line', r.s === 200 && r.j.id, r);
r = await door(t1, 'GET', '/posts/' + pWait); const cm = r.j.comments.find((c) => c.text.includes('please shorten'));
ok('the comment is stored as plain text with her name and the quote', cm && cm.text.startsWith('<img') && cm.by.startsWith('Katarzyna Door') && cm.quote === 'second line' && cm.side === 'client', cm);
for (const [b, n] of [[{ text: '' }, 'empty'], [{ text: 5 }, 'number'], [{ text: ['a'] }, 'list'], [{ text: 'x'.repeat(501) }, 'over 500']]) { r = await door(t1, 'POST', '/posts/' + pWait + '/comments', b); ok('comment with ' + n + ' text is refused', r.s === 400, r.s); }
r = await call(tab, 'GET', '/delivery'); ok('her comment lands in our Inbox', r.s === 200 && JSON.stringify(r.j.inbox).includes('please shorten'));

// ---- answering: needs the draft she saw, and only once
r = await door(t1, 'POST', '/posts/' + pWait + '/approve', {}); ok('approve without the draft number is refused', r.s === 400, r.s);
r = await door(t1, 'POST', '/posts/' + pWait + '/approve', { draft: draftSeen + 5 }); ok('approve of a draft she did not see is refused', r.s === 409, r.s);
r = await door(t1, 'POST', '/posts/' + pWait + '/changes', { draft: draftSeen, note: 'x' }); ok('changes need a real note', r.s === 400, r.s);
const many = await Promise.all([1, 2, 3, 4].map(() => door(t1, 'POST', '/posts/' + pWait + '/approve', { draft: draftSeen })));
ok('four approvals at once: exactly one wins, the rest are 409', many.filter((x) => x.s === 200).length === 1 && many.every((x) => x.s === 200 || x.s === 409), many.map((x) => x.s));
r = await call(tab, 'GET', '/posts/' + pWait); ok('the post is approved, marked as from the client door', r.j.post.status === 'approved' && /client door/.test(r.j.post.approved_by) && r.j.post.approved_version === draftSeen, r.j.post);
r = await door(t1, 'POST', '/posts/' + pWait + '/approve', { draft: draftSeen }); ok('a replayed approval is 409', r.s === 409, r.s);
r = await door(t1, 'POST', '/posts/' + pDraft + '/approve', { draft: 1 }); ok('a draft that was not sent cannot be approved from the door', r.s === 409, r.s);
r = await door(t1, 'GET', '/posts/' + pDraft); ok('a draft still with us shows no text and no files yet', r.s === 200 && r.j.can_answer === false && r.j.body === null && r.j.files.length === 0, r.j);
{ const x = await fetch(B + '/app/api/posts/' + pDraft + '/files', { method: 'POST', headers: { 'x-uns': '1', cookie: tab, 'content-type': 'application/octet-stream', 'x-file-name': 'd.png' }, body: PNG }); const fd = (await x.json()).id;
  const y = await fetch(B + '/app/api/door/files/' + fd, { headers: { 'x-door': t1 } }); ok('a file on a draft still with us is not served on the door', y.status === 404, y.status); }
r = await door(t1, 'POST', '/posts/' + pDraft + '/comments', { text: 'early comment' }); ok('she cannot comment on a draft that is still with us', r.s === 409, r.s);
r = await door(t1, 'POST', '/posts/' + pLive + '/comments', { text: 'late comment' }); ok('she cannot comment on a post that is already live', r.s === 409, r.s);

// ask for changes on a second waiting post
const pW2 = await mk(cid, 'Second for review'); await move(pW2, 'review');
r = await door(t1, 'GET', '/posts/' + pW2); const d2 = r.j.draft;
r = await door(t1, 'POST', '/posts/' + pW2 + '/changes', { draft: d2, note: 'Make the opening shorter please' }); ok('she asks for changes', r.s === 200, r);
r = await call(tab, 'GET', '/posts/' + pW2); ok('the post moves to feedback', r.j.post.status === 'feedback');

// ---- a new link switches the old one off; switching off works
r = await call(tab, 'POST', '/clients/' + cid + '/door', {}); const t2 = tokenOf(r.j.url);
r = await door(t1); ok('the old link stops when a new one is made', r.s === 404, r.s);
r = await door(t2); ok('the new link works', r.s === 200);
r = await call(tab, 'DELETE', '/clients/' + cid + '/door'); ok('founder switches the door off', r.s === 200, r);
r = await door(t2); ok('a switched-off door is not found', r.s === 404, r.s);
r = await call(tab, 'GET', '/clients'); row = r.j.clients.find((c) => c.id === cid); ok('and founders see it is off', row.door && row.door.active === false, row.door);

// ---- guessing gets throttled
sql('DELETE FROM public_hits');
let blocked = 0; for (let i = 0; i < 80; i++) { const x = await door('cd_' + String(i).padStart(64, '0')); if (x.s === 429) { blocked++; break; } }
ok('guessing many door tokens gets throttled (429)', blocked === 1);
sql('DELETE FROM public_hits');
done('client door');
