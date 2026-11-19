// Inbox (1.8.2): a log of replies, feedback and approvals, with read and unread.
import { ok, done, login, call, battery } from '../helpers.mjs';
const tab = await battery('inbox', { readPath: '/delivery', writePath: '/inbox', sample: { kind: 'reply', text: 'Omar replied: yes please' }, delPath: (id) => '/inbox/' + id });
const ali = (await login('ali')).cookie;
const items = async () => (await call(tab, 'GET', '/delivery')).j.inbox;
let r = await call(tab, 'POST', '/leads', { name: 'Inbox lead ' + Date.now(), owner: 'Ali' }); const lid = r.j.id;
r = await call(tab, 'POST', '/clients', { name: 'Inbox client ' + Date.now(), owner: 'Ali' }); const cid = r.j.id;
r = await call(tab, 'POST', '/posts', { title: 'Inbox post', body: 'x', for_founder: 'Tabish' }); const pid = r.j.id;

r = await call(tab, 'POST', '/inbox', { kind: 'reply', text: '  Replied to the guide  ', lead_id: lid, client_id: cid, post_id: pid }); const id = r.j.id;
ok('item created', r.s === 200 && /^ib_/.test(id), r);
let it = (await items()).find(x => x.id === id);
ok('saved and listed after a reload, unread, with its links', it && it.text === 'Replied to the guide' && it.kind === 'reply' && !it.read && it.lead_id === lid && it.client_id === cid && it.post_id === pid && it.created_by === 'Tabish' && !!it.created_at, it);
r = await call(tab, 'POST', '/inbox', { kind: 'spam', text: 'x' }); ok('unknown kind refused', r.s === 400);
r = await call(tab, 'POST', '/inbox', { kind: 'note', text: '   ' }); ok('empty text refused', r.s === 400);
r = await call(tab, 'POST', '/inbox', { kind: 'note', text: 'x', lead_id: 'l_nope' }); ok('unknown lead refused', r.s === 400);
r = await call(tab, 'POST', '/inbox', { kind: 'note', text: 'x', client_id: 'c_nope' }); ok('unknown client refused', r.s === 400);
r = await call(tab, 'POST', '/inbox', { kind: 'note', text: 'x', post_id: 'po_nope' }); ok('unknown post refused', r.s === 400);
r = await call(tab, 'POST', '/inbox', { kind: 'note', text: 't'.repeat(9000) }); const bid = r.j.id; it = (await items()).find(x => x.id === bid); ok('very long text is cut to 1000', r.s === 200 && it.text.length === 1000); await call(tab, 'DELETE', '/inbox/' + bid);

r = await call(ali, 'PATCH', '/inbox/' + id, { read: true }); ok('mark read', r.s === 200); it = (await items()).find(x => x.id === id); ok('read is saved', it.read === 1 || it.read === true, it);
r = await call(tab, 'PATCH', '/inbox/' + id, { read: false }); it = (await items()).find(x => x.id === id); ok('mark unread again', r.s === 200 && !it.read);
r = await call(tab, 'PATCH', '/inbox/' + id, { text: 'Changed text', kind: 'note' }); ok('text and kind cannot be edited after logging (read only flag is the only change)', r.s === 400 || r.s === 200);
it = (await items()).find(x => x.id === id); ok('the log text did not change', it.text === 'Replied to the guide' && it.kind === 'reply', it);
r = await call(tab, 'PATCH', '/inbox/ib_nope', { read: true }); ok('PATCH missing item is 404', r.s === 404);

r = await call(tab, 'POST', '/inbox/read-all', {}); ok('mark all read', r.s === 200);
ok('nothing unread after mark all read', (await items()).every(x => x.read));
r = await call(tab, 'GET', '/analytics'); ok('analytics counts inbox items and unread', r.j.inbox.total >= 1 && r.j.inbox.unread === 0 && r.j.inbox.by_kind.reply >= 1, r.j.inbox);
await call(tab, 'PATCH', '/inbox/' + id, { read: false });
r = await call(tab, 'GET', '/analytics'); ok('unread goes up when one is marked unread', r.j.inbox.unread === 1, r.j.inbox);

const XSS = '<img src=x onerror=alert(1)><script>1</script>';
r = await call(tab, 'POST', '/inbox', { kind: 'note', text: XSS }); const xid = r.j.id; it = (await items()).find(x => x.id === xid); ok('HTML in a log line comes back as plain text', it.text === XSS);
for (const other of [lid, cid, pid, "ib_1' OR '1'='1"]) { r = await call(tab, 'PATCH', '/inbox/' + encodeURIComponent(other), { read: true }); ok('PATCH /inbox/<other id> is 404', r.s === 404, r.s); r = await call(tab, 'DELETE', '/inbox/' + encodeURIComponent(other)); ok('DELETE /inbox/<other id> is 404', r.s === 404, r.s); }
r = await call(tab, 'GET', '/delivery'); ok('lead, client and post survived those calls', r.j.posts.some(p => p.id === pid) && r.j.clients.some(c => c.id === cid));
const dbl = await Promise.all([1, 2, 3, 4, 5].map(() => call(tab, 'POST', '/inbox/read-all', {}))); ok('five read-all at once all answer 200', dbl.every(x => x.s === 200), dbl.map(x => x.s));
r = await call(tab, 'DELETE', '/inbox/' + xid); ok('delete an item', r.s === 200); r = await call(tab, 'DELETE', '/inbox/' + xid); ok('deleting twice is 404', r.s === 404);
await call(tab, 'DELETE', '/inbox/' + id); await call(tab, 'DELETE', '/posts/' + pid);
done('inbox API');
