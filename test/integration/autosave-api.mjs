// 1.9.32: the post screen saves by itself. Auto-save writes into the open draft, so drafts are not counted per pause in typing.
import { ok, done, login, call } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie;
let r = await call(tab, 'POST', '/clients', { name: 'Autosave Client ' + Date.now(), owner: 'Tabish' }); const cid = r.j.id;
const ver = async (pid) => (await call(tab, 'GET', '/posts/' + pid)).j;
const pid = (await call(tab, 'POST', '/posts', { title: 'Autosave', body: 'one', client_id: cid, source: 'us' })).j.id;

r = await call(tab, 'PATCH', '/posts/' + pid, { body: 'one two', autosave: true }); ok('auto-save keeps draft 1', r.s === 200 && r.j.version === 1 && r.j.in_place === true, r);
r = await call(tab, 'PATCH', '/posts/' + pid, { body: 'one two three', autosave: true });
let v = await ver(pid); ok('typing more stays on draft 1, with the newest text', v.post.version === 1 && v.post.body === 'one two three' && v.versions.length === 1 && v.versions[0].body === 'one two three', { n: v.post.version, vs: v.versions.length });
r = await call(ali, 'PATCH', '/posts/' + pid, { body: 'Ali edits', autosave: true }); ok('another writer starts a new draft', r.s === 200 && r.j.version === 2 && r.j.in_place === false, r);
r = await call(tab, 'PATCH', '/posts/' + pid, { body: 'a save without autosave', title: 'Autosave' }); ok('a save without the auto-save mark still makes a new draft (as before)', r.j.version === 3, r);

// sent to the client: the next text change is a new draft, and the approval rules stay
await call(tab, 'PATCH', '/posts/' + pid, { status: 'review' });
r = await call(tab, 'PATCH', '/posts/' + pid, { body: 'after sending', autosave: true }); ok('a draft the client has seen is never written over', r.j.version === 4 && r.j.in_place === false, r);
v = await ver(pid); ok('and the post goes back to Draft, as any text change after sending', v.post.status === 'draft', v.post.status);
r = await call(tab, 'PATCH', '/posts/' + pid, { body: 'after sending, more', autosave: true }); ok('then it keeps that new draft open', r.j.version === 4 && r.j.in_place === true, r);
v = await ver(pid); ok('draft 3 (what the client saw) is kept as it was', v.versions.some((x) => x.n === 3 && x.body === 'a save without autosave'), v.versions.map((x) => x.n + ':' + x.body));

// the client's own draft is never written over
const cp = (await call(tab, 'POST', '/posts', { title: 'Their draft', body: 'client words', client_id: cid, source: 'client' })).j.id;
r = await call(tab, 'PATCH', '/posts/' + cp, { body: 'our edit', autosave: true }); ok('the client\'s own draft 1 stays, our edit is draft 2', r.j.version === 2 && r.j.in_place === false, r);

// odd values for the mark are just a normal save
r = await call(tab, 'PATCH', '/posts/' + cp, { body: 'x', autosave: 'true' }); ok('autosave must be exactly true', r.j.version === 3, r);
const con = (await login('contractor1')).cookie;
r = await call(con, 'PATCH', '/posts/' + pid, { body: 'hack', autosave: true }); ok('a contractor cannot auto-save a post', r.s === 403, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'PATCH', '/posts/' + pid, { body: 'claude', autosave: true }, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot auto-save a post', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'PATCH', '/posts/' + pid, { body: 'no header', autosave: true }, { 'x-uns': null }); ok('no x-uns header is 403', r.s === 403, r.s);
done('autosave');
