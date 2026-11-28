// Posts (1.8.3): client first, drafts with sources, references, approval gate, time and first comment, compare, calendar feed, attack list.
import { ok, done, login, call, battery } from '../helpers.mjs';
const tab = await battery('posts', { readPath: '/delivery', writePath: '/posts', sample: { title: 'Sample post', body: 'Body text', for_founder: 'Ali', owner: 'Ali', scheduled_date: '2030-01-15', post_time: '09:30', tz: 'Europe/Copenhagen', first_comment: 'Link in comments', post_type: 'text', source: 'us' }, delPath: (id) => '/posts/' + id });
const ali = (await login('ali')).cookie;
const get = async (id) => (await call(tab, 'GET', '/delivery')).j.posts.find(p => p.id === id);
const move = (id, status, extra = {}) => call(tab, 'PATCH', '/posts/' + id, { status, ...extra });
let r = await call(tab, 'GET', '/delivery'); const today = r.j.today;
const D = (n) => { const x = new Date(today + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
r = await call(tab, 'POST', '/clients', { name: 'Post client ' + Date.now(), owner: 'Ali' }); const cid = r.j.id;

// ---- client first: a post must belong to a client or to one founder
r = await call(tab, 'POST', '/posts', { title: 'x', body: 'x' }); ok('a post with no client and no founder is refused', r.s === 400, r);
r = await call(tab, 'POST', '/posts', { title: 'x', body: 'x', client_id: cid, for_founder: 'Ali' }); ok('a post for a client AND a founder is refused', r.s === 400, r);
r = await call(tab, 'POST', '/posts', { title: 'x', body: 'x', for_founder: 'Bob' }); ok('unknown founder refused', r.s === 400);
r = await call(tab, 'POST', '/posts', { title: 'x', body: 'x', client_id: 'c_nope' }); ok('unknown client refused', r.s === 400);
r = await call(tab, 'POST', '/posts', { title: '', body: 'x', client_id: cid }); ok('empty title refused', r.s === 400);
for (const f of ['Tabish', 'Ali', 'Mehak']) { r = await call(tab, 'POST', '/posts', { title: 'Own ' + f, body: 'x', for_founder: f }); ok('each founder has their own posts: ' + f, r.s === 200); const p = await get(r.j.id); ok('founder post is saved with that founder and no client', p.for_founder === f && !p.client_id, p); await call(tab, 'DELETE', '/posts/' + r.j.id); }

// ---- create from the client's draft
r = await call(tab, 'POST', '/posts', { title: '  Press release  ', body: 'Client words here', client_id: cid, source: 'client', scheduled_date: D(3), post_time: '09:30', tz: 'Europe/Copenhagen', first_comment: 'Playbook link below', post_type: 'carousel' }); const id = r.j.id;
ok('post created with a reference', r.s === 200 && /^po_/.test(id) && /^PO-\d{4,}$/.test(r.j.ref), r);
let p = await get(id);
ok('saved after reload: client, title, time, zone, first comment, type, version 1', p && p.client_id === cid && !p.for_founder && p.title === 'Press release' && p.post_time === '09:30' && p.tz === 'Europe/Copenhagen' && p.first_comment === 'Playbook link below' && p.post_type === 'carousel' && p.version === 1 && p.status === 'draft' && p.ref === r.j.ref, p);
r = await call(tab, 'GET', '/posts/' + id); ok('Draft 1 is labelled from the client', r.j.versions.length === 1 && r.j.versions[0].source === 'client' && r.j.versions[0].body === 'Client words here', r.j);
ok('the post carries its reference in the single post view too', r.j.post.ref === p.ref);
const r2 = await call(tab, 'POST', '/posts', { title: 'Second', body: 'x', client_id: cid }); const id2 = r2.j.id; const n1 = +p.ref.slice(3), n2 = +r2.j.ref.slice(3);
ok('references go up by one and never repeat', n2 > n1, [p.ref, r2.j.ref]);
const par = await Promise.all([1, 2, 3, 4, 5].map(i => call(tab, 'POST', '/posts', { title: 'Par ' + i, body: 'x', client_id: cid }))); const refs = par.map(x => x.j.ref);
ok('five posts created at once get five different references', new Set(refs).size === 5, refs); for (const x of par) await call(tab, 'DELETE', '/posts/' + x.j.id);
await call(tab, 'DELETE', '/posts/' + id2);
r = await call(tab, 'POST', '/posts', { title: 'Default source', body: 'x', client_id: cid }); let q = await call(tab, 'GET', '/posts/' + r.j.id); ok('for a client post, Draft 1 defaults to from the client', q.j.versions[0].source === 'client'); await call(tab, 'DELETE', '/posts/' + r.j.id);
r = await call(tab, 'POST', '/posts', { title: 'Own default', body: 'x', for_founder: 'Mehak' }); q = await call(tab, 'GET', '/posts/' + r.j.id); ok('for a founder post, Draft 1 defaults to us', q.j.versions[0].source === 'us'); await call(tab, 'DELETE', '/posts/' + r.j.id);

// ---- validation of the new fields
for (const [k, v, name] of [['post_time', '25:00', 'bad time'], ['post_time', '9:30', 'time without a leading zero'], ['tz', 'Mars/Base', 'unknown time zone'], ['tz', 'Asia/Karachi; DROP TABLE posts', 'injected time zone'], ['post_type', 'reel', 'unknown type'], ['source', 'robot', 'unknown source'], ['scheduled_date', '2026-02-31', 'impossible date']]) {
  r = await call(tab, 'POST', '/posts', { title: 'x', body: 'x', client_id: cid, [k]: v }); ok(name + ' refused', r.s === 400, r);
}
r = await call(tab, 'POST', '/posts', { title: 'x', body: 'b'.repeat(20000), client_id: cid, first_comment: 'c'.repeat(5000) }); const bigId = r.j.id; p = await get(bigId);
ok('long text is cut to 3000 and the first comment to 1250', p.body.length === 3000 && p.first_comment.length === 1250); await call(tab, 'DELETE', '/posts/' + bigId);
r = await call(tab, 'POST', '/posts', { title: 'x', body: 'x', client_id: cid, post_time: '09:30' }); const ntz = r.j.id; p = await get(ntz); ok('a time without a zone is allowed (uses the app zone)', r.s === 200 && p.post_time === '09:30'); await call(tab, 'DELETE', '/posts/' + ntz);

// ---- drafts and compare
r = await call(tab, 'PATCH', '/posts/' + id, { body: 'Client words here, and our fix' }); ok('editing the text makes Draft 2', r.s === 200); p = await get(id); ok('version is now 2', p.version === 2);
r = await call(tab, 'GET', '/posts/' + id); ok('Draft 2 is labelled our edit, Draft 1 is untouched', r.j.versions[0].n === 2 && r.j.versions[0].source === 'us' && r.j.versions[0].by === 'Tabish' && r.j.versions[1].source === 'client' && r.j.versions[1].body === 'Client words here');
r = await call(tab, 'GET', '/posts/' + id + '/compare?from=1&to=2'); ok('compare marks what we added', r.s === 200 && r.j.ops.some(o => o.t === 'add' && /fix/.test(o.s)) && r.j.ops.filter(o => o.t !== 'del').map(o => o.s).join('') === 'Client words here, and our fix', r);
r = await call(tab, 'GET', '/posts/' + id + '/compare?from=1&to=9'); ok('compare with a missing draft is 404', r.s === 404);
for (const q of ['from=x&to=2', 'from=1', 'from=-1&to=2', 'from=1&to=2;DROP', 'from[]=1&to=2']) { r = await call(tab, 'GET', '/posts/' + id + '/compare?' + q); ok('compare with odd query "' + q + '" is 400 or 404, never 500', r.s === 400 || r.s === 404, r.s); }
r = await call(tab, 'GET', '/posts/po_nope/compare?from=1&to=2'); ok('compare on a missing post is 404', r.s === 404);
r = await call(tab, 'PATCH', '/posts/' + id, { title: 'Press release v2', scheduled_date: D(4), post_time: '10:15' }); p = await get(id); ok('title, date and time changes make no new draft', r.s === 200 && p.version === 2 && p.post_time === '10:15');
r = await call(tab, 'PATCH', '/posts/' + id, { client_id: null }); ok('a post cannot lose its owner (client and founder both empty)', r.s === 400, r);
r = await call(tab, 'PATCH', '/posts/' + id, { for_founder: 'Mehak' }); p = await get(id); ok('moving a post to a founder clears the client', r.s === 200 && p.for_founder === 'Mehak' && !p.client_id, p);
r = await call(tab, 'PATCH', '/posts/' + id, { client_id: cid }); p = await get(id); ok('and back to a client clears the founder', r.s === 200 && p.client_id === cid && !p.for_founder, p);

// ---- the approval gate
r = await move(id, 'approved'); ok('draft cannot jump to approved', r.s === 409, r);
r = await move(id, 'review'); ok('draft to sent for approval', r.s === 200);
p = await get(id); ok('the sent draft is remembered', p.sent_version === 2 && !!p.sent_at, p);
r = await move(id, 'approved'); ok('status cannot be moved to approved by hand, it needs the approval step', r.s === 409, r);
r = await call(tab, 'POST', '/posts/' + id + '/approve', {}); ok('approving needs a note saying how the client said yes', r.s === 400, r);
r = await call(tab, 'POST', '/posts/' + id + '/approve', { note: 'ok' }); ok('a one-word note is too short', r.s === 400);
r = await call(tab, 'POST', '/posts/' + id + '/approve', { note: { a: 1 } }); ok('a non-text note is refused', r.s === 400);
r = await call(tab, 'POST', '/posts/po_nope/approve', { note: 'Said yes on the call' }); ok('approving a missing post is 404', r.s === 404);
r = await call(tab, 'POST', '/posts/' + id + '/approve', { note: 'Nora said yes on the Thursday call' }); ok('approve with a note', r.s === 200, r);
p = await get(id); ok('approval is recorded: draft, who, when, note', p.status === 'approved' && p.approved_version === 2 && p.approved_by === 'Tabish' && !!p.approved_at && p.approved_note === 'Nora said yes on the Thursday call', p);
r = await call(tab, 'GET', '/delivery'); ok('approval made an inbox item naming the reference', r.j.inbox.some(i => i.post_id === id && i.kind === 'approved' && i.text.includes(p.ref)), r.j.inbox.filter(i => i.post_id === id));
r = await call(tab, 'POST', '/posts/' + id + '/approve', { note: 'Again please' }); ok('a post already approved cannot be approved twice', r.s === 409);
const dbl = await Promise.all([1, 2, 3].map(() => call(tab, 'POST', '/posts/' + (par[0].j.id) + '/approve', { note: 'Race test note' }))); ok('approving a deleted post in parallel never gives 500', dbl.every(x => x.s === 404), dbl.map(x => x.s));
r = await call(tab, 'PATCH', '/posts/' + id, { body: 'Changed after the client said yes' }); p = await get(id);
ok('editing after approval sends it back to draft and clears the approval', r.s === 200 && p.status === 'draft' && p.version === 3 && !p.approved_version && !p.approved_by && !p.approved_at, p);
r = await move(id, 'scheduled'); ok('a draft cannot be scheduled', r.s === 409);
await move(id, 'review'); await call(tab, 'POST', '/posts/' + id + '/approve', { note: 'Approved Draft 3 by message' }); p = await get(id); ok('Draft 3 approved', p.approved_version === 3);
r = await call(tab, 'PATCH', '/posts/' + id, { scheduled_date: null }); r = await move(id, 'scheduled'); ok('scheduling needs a date', r.s === 400);
r = await call(tab, 'PATCH', '/posts/' + id, { scheduled_date: D(2) }); r = await move(id, 'scheduled'); ok('approved to scheduled', r.s === 200);
r = await call(tab, 'PATCH', '/posts/' + id, { scheduled_date: null }); ok('a scheduled post cannot lose its date', r.s === 400);

// ---- calendar shows the post with its time
r = await call(tab, 'GET', '/calendar?from=' + D(1) + '&to=' + D(4)); const ci = r.j.items.find(i => i.kind === 'post' && i.ref === id);
ok('scheduled post is on the calendar on its day, with its time', ci && ci.date === D(2) && /10:15/.test(ci.sub), r.j.items.filter(i => i.kind === 'post'));

// ---- publishing
for (const [u, name] of [['http://www.linkedin.com/posts/x', 'http link'], ['https://evil.example/https://linkedin.com/x', 'non LinkedIn link'], ['javascript:alert(1)', 'javascript link']]) { r = await move(id, 'published', { url: u }); ok(name + ' refused', r.s === 400); }
r = await move(id, 'published'); ok('published needs a link', r.s === 400);
r = await move(id, 'published', { url: 'https://www.linkedin.com/posts/live-1' }); ok('scheduled to published with a link', r.s === 200, r);
p = await get(id); ok('published post keeps its link and has a published time', p.status === 'published' && p.url === 'https://www.linkedin.com/posts/live-1' && !!p.published_at);
r = await call(tab, 'GET', '/calendar?from=' + D(1) + '&to=' + D(4)); ok('1.9.7: a published post stays on the calendar, marked live', r.j.items.some(i => i.kind === 'post' && i.ref === id && i.status === 'published'));
for (const [b, name] of [[{ post_time: '11:00' }, 'time'], [{ for_founder: 'Ali' }, 'owner'], [{ url: 'https://www.linkedin.com/posts/other' }, 'link']]) { r = await call(tab, 'PATCH', '/posts/' + id, b); ok('published post is locked for ' + name, r.s === 409); }
r = await call(tab, 'PATCH', '/posts/' + id, { title: 'Finished after', body: 'Words added after' }); ok('1.9.8: a published post still takes its title and text', r.s === 200, r);
r = await move(id, 'draft'); ok('published cannot go back', r.s === 409);
r = await call(tab, 'POST', '/posts/' + id + '/approve', { note: 'Approve a published post' }); ok('a published post cannot be approved again', r.s === 409);
r = await call(tab, 'DELETE', '/posts/' + id); ok('published post cannot be deleted', r.s === 409);

// ---- the gate holds even for odd paths: a post whose current draft is not the approved one
r = await call(tab, 'POST', '/posts', { title: 'Gate test', body: 'one', client_id: cid }); const gid = r.j.id; await move(gid, 'review'); await call(tab, 'POST', '/posts/' + gid + '/approve', { note: 'Approved by phone call' });
await move(gid, 'draft'); r = await call(tab, 'PATCH', '/posts/' + gid, { body: 'two' }); await move(gid, 'review');
r = await move(gid, 'scheduled'); ok('from sent for approval a post cannot be scheduled', r.s === 409);
r = await move(gid, 'feedback'); ok('changes asked is allowed from sent for approval', r.s === 200);
r = await call(tab, 'GET', '/delivery'); ok('changes asked made an inbox item', r.j.inbox.some(i => i.post_id === gid && i.kind === 'feedback'));
await move(gid, 'draft'); await call(tab, 'DELETE', '/posts/' + gid);

// ---- other founders, ids, injection
r = await call(ali, 'POST', '/posts', { title: 'Ali post', body: 'x', for_founder: 'Ali' }); const aid = r.j.id; p = await get(aid); ok('another founder can add a post, writer is theirs', r.s === 200 && p.owner === 'Ali');
r = await call(ali, 'PATCH', '/posts/' + aid, { title: 'Ali edited' }); ok('founders share posts', r.s === 200);
r = await call(tab, 'PATCH', '/posts/po_nope', { title: 'x' }); ok('PATCH missing post is 404', r.s === 404);
r = await call(tab, 'GET', '/posts/po_nope'); ok('GET missing post is 404', r.s === 404);
r = await call(tab, 'POST', '/leads', { name: 'Inj lead ' + Date.now(), owner: 'Tabish' }); const lid = r.j.id;
for (const other of [lid, cid, "po_1' OR '1'='1"]) { r = await call(tab, 'PATCH', '/posts/' + encodeURIComponent(other), { title: 'hijack' }); ok('PATCH /posts/<other id> is 404', r.s === 404, r.s); r = await call(tab, 'DELETE', '/posts/' + encodeURIComponent(other)); ok('DELETE /posts/<other id> is 404', r.s === 404, r.s); r = await call(tab, 'POST', '/posts/' + encodeURIComponent(other) + '/approve', { note: 'hijack approve' }); ok('approve on a non-post id is 404', r.s === 404, r.s); }
const XSS = '<img src=x onerror=alert(1)><script>1</script>';
r = await call(tab, 'POST', '/posts', { title: XSS, body: XSS, first_comment: XSS, client_id: cid }); const xid = r.j.id; p = await get(xid); ok('HTML in a post comes back as plain text, unchanged', p.title === XSS.slice(0, 160) && p.body === XSS && p.first_comment === XSS);
r = await call(tab, 'PATCH', '/posts/' + xid, { id: 'po_stolen', version: 99, published_at: '2000-01-01', created_by: 'Mallory', ref_no: 1, approved_version: 1, approved_by: 'Mallory', sent_version: 5, status: 'draft' }); p = await get(xid);
ok('extra fields cannot rewrite the version, reference or approval', p && p.version === 1 && !p.published_at && !p.approved_version && !p.approved_by && p.ref !== 'PO-0001');
const dd = await Promise.all([1, 2, 3].map(i => call(tab, 'PATCH', '/posts/' + xid, { body: 'race ' + i }))); ok('parallel edits all answer, none crash', dd.every(x => x.s === 200), dd.map(x => x.s));
r = await call(tab, 'GET', '/posts/' + xid); ok('draft numbers stay unique and in order after parallel edits', new Set(r.j.versions.map(v => v.n)).size === r.j.versions.length, r.j.versions.map(v => v.n));
r = await call(tab, 'DELETE', '/posts/' + xid); ok('a draft can be deleted', r.s === 200); r = await call(tab, 'GET', '/posts/' + xid); ok('and its drafts go with it (404)', r.s === 404);
r = await call(tab, 'GET', '/analytics'); ok('analytics counts posts by status', r.j.posts && r.j.posts.total >= 1 && r.j.posts.by_status.published >= 1, r.j.posts);
await call(ali, 'DELETE', '/posts/' + aid);
done('posts API');
