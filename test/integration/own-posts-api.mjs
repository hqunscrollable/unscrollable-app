// 1.9.6: our own posts (Tabish, Ali, Mehak) skip approval. Client posts keep it, and nobody can sneak a client post past it.
import { ok, done, login, call, sql, sqlRows } from '../helpers.mjs';

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const url = () => 'https://www.linkedin.com/feed/update/urn:li:share:' + (8000 + Math.floor(Math.random() * 1e6)) + '/';
const row = (pid) => sqlRows("SELECT status, published_at, approved_version, version, client_id FROM posts WHERE id = '" + pid + "'")[0];
const mkOwn = async (who = 'Tabish') => (await call(tab, 'POST', '/posts', { title: 'Own ' + run, body: 'Our own words', for_founder: who })).j.id;
const cid = (await call(tab, 'POST', '/clients', { name: 'Own posts client ' + run, owner: 'Tabish' })).j.id;
const mkClient = async () => (await call(tab, 'POST', '/posts', { title: 'Client ' + run, body: 'Client words', client_id: cid })).j.id;

// ---- own posts go straight through
let p = await mkOwn();
let r = await call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' });
ok('an own draft without a date cannot be scheduled', r.s === 400 && /date/i.test(r.j.error), r.j);
r = await call(tab, 'PATCH', '/posts/' + p, { scheduled_date: '2026-12-02', post_time: '09:00' });
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' });
ok('an own draft goes straight to Scheduled, no approval', r.s === 200 && row(p).status === 'scheduled', r.j);
r = await call(tab, 'PATCH', '/posts/' + p, { body: 'Edited after scheduling' });
ok('editing a scheduled own post keeps it scheduled', r.s === 200 && row(p).status === 'scheduled', row(p));
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'review' });
ok('own posts are never sent for approval', r.s === 409, r.j);
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'published', url: url() });
ok('a scheduled own post can be marked published', r.s === 200 && row(p).status === 'published' && row(p).published_at, row(p));

p = await mkOwn('Mehak');
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'published', url: url() });
ok("Mehak's draft goes straight to Published with its link", r.s === 200 && row(p).status === 'published', r.j);
p = await mkOwn('Ali');
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'published' });
ok('published still needs the live link', r.s === 400 && /link/i.test(r.j.error), r.j);

// ---- the approval tools say no for own posts
p = await mkOwn();
sql("UPDATE posts SET status = 'review' WHERE id = '" + p + "'");   // an old own post stuck in review from before 1.9.6
r = await call(tab, 'POST', '/posts/' + p + '/approve', { note: 'said yes on the call' });
ok('"Client approved" is refused on an own post', r.s === 409 && /no approval/i.test(r.j.error), r.j);
r = await call(tab, 'POST', '/posts/' + p + '/link', {});
ok('no approval link for an own post', r.s === 409 && /no approval/i.test(r.j.error), r.j);
r = await call(tab, 'PATCH', '/posts/' + p, { scheduled_date: '2026-12-03' });
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' });
ok('an old own post stuck in review can be scheduled', r.s === 200 && row(p).status === 'scheduled', r.j);

// ---- client posts keep the gate
let c = await mkClient();
r = await call(tab, 'PATCH', '/posts/' + c, { scheduled_date: '2026-12-04' });
r = await call(tab, 'PATCH', '/posts/' + c, { status: 'scheduled' });
ok('a client draft cannot skip approval to Scheduled', r.s === 409 && row(c).status === 'draft', r.j);
r = await call(tab, 'PATCH', '/posts/' + c, { status: 'published', url: url() });
ok('a client draft cannot skip approval to Published', r.s === 409 && row(c).status === 'draft', r.j);

// ---- switching owner cannot carry a post past the gate
p = await mkOwn();
await call(tab, 'PATCH', '/posts/' + p, { scheduled_date: '2026-12-05' });
await call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' });
r = await call(tab, 'PATCH', '/posts/' + p, { client_id: cid });
ok('a scheduled own post cannot be handed to a client', r.s === 409 && row(p).client_id === null && row(p).status === 'scheduled', r.j);
p = await mkOwn();
r = await call(tab, 'PATCH', '/posts/' + p, { client_id: cid, status: 'scheduled', scheduled_date: '2026-12-05' });
ok('own to client and Scheduled in one go is refused', r.s === 409 && row(p).status === 'draft', r.j);
r = await call(tab, 'PATCH', '/posts/' + p, { client_id: cid });
ok('an own draft can still become a client draft', r.s === 200 && row(p).client_id === cid && row(p).status === 'draft', r.j);
c = await mkClient();
r = await call(tab, 'PATCH', '/posts/' + c, { for_founder: 'Tabish', status: 'scheduled', scheduled_date: '2026-12-05' });
ok('a client draft handed to us and scheduled in one go is refused', r.s === 409 && row(c).status === 'draft', r.j);

// ---- who may do it
p = await mkOwn();
await call(tab, 'PATCH', '/posts/' + p, { scheduled_date: '2026-12-06' });
r = await call(con, 'PATCH', '/posts/' + p, { status: 'scheduled' }); ok('a contractor is refused', r.s === 403, r.s);
r = await call('', 'PATCH', '/posts/' + p, { status: 'scheduled' }); ok('signed out is 401', r.s === 401, r.s);
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' }, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' }, { 'x-uns': null }); ok('no x-uns header is refused', r.s === 403, r.s);
ok('none of those moved it', row(p).status === 'draft');
const [a, b] = await Promise.all([call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' }), call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' })]);
ok('a double press leaves it scheduled once', row(p).status === 'scheduled' && (a.s === 200 || b.s === 200), [a.s, b.s]);

done("own posts");
