// Templates (1.8.2): wording library. Only Tabish approves. Editing approved wording sends it back to draft.
import { ok, done, login, call, battery } from '../helpers.mjs';
const tab = await battery('templates', { readPath: '/delivery', writePath: '/templates', sample: { kind: 'Welcome', title: 'Welcome note', owner: 'Tabish', body: 'Hi {first}, thanks for connecting.' }, delPath: (id) => '/templates/' + id });
const ali = (await login('ali')).cookie;
const get = async (id) => (await call(tab, 'GET', '/delivery')).j.templates.find(t => t.id === id);
let r = await call(tab, 'POST', '/templates', { kind: 'Follow-up', title: 'Day 7', owner: 'Both', body: 'Circling back, {first}.' }); const id = r.j.id;
ok('template created', r.s === 200 && /^tp_/.test(id), r);
let t = await get(id); ok('saved and listed after a reload', t && t.title === 'Day 7' && t.kind === 'Follow-up' && t.owner === 'Both' && t.body === 'Circling back, {first}.' && t.status === 'draft', t);
r = await call(tab, 'POST', '/templates', { kind: 'Party', title: 'x', body: 'x' }); ok('unknown kind refused', r.s === 400);
r = await call(tab, 'POST', '/templates', { kind: 'Other', title: '', body: 'x' }); ok('empty title refused', r.s === 400);
r = await call(tab, 'POST', '/templates', { kind: 'Other', title: 'x', body: '   ' }); ok('empty wording refused', r.s === 400);
r = await call(tab, 'POST', '/templates', { kind: 'Other', title: 'x', body: 'x', owner: 'Bob' }); ok('unknown owner refused', r.s === 400);
r = await call(tab, 'POST', '/templates', { kind: 'Other', title: 'x', body: 'w'.repeat(20000) }); const bid = r.j.id; t = await get(bid); ok('very long wording is cut to 3000', r.s === 200 && t.body.length === 3000); await call(tab, 'DELETE', '/templates/' + bid);

r = await call(ali, 'PATCH', '/templates/' + id, { status: 'approved' }); ok('only Tabish can approve (Ali gets 403)', r.s === 403, r);
t = await get(id); ok('still a draft after Ali tried', t.status === 'draft');
r = await call(ali, 'POST', '/templates', { kind: 'Other', title: 'Ali tries', body: 'x', status: 'approved' }); const aid = r.j.id; t = await get(aid); ok('creating with status approved is ignored', r.s === 200 && t.status === 'draft');
r = await call(tab, 'PATCH', '/templates/' + id, { status: 'approved' }); ok('Tabish approves', r.s === 200); t = await get(id); ok('approved is saved, with who approved it', t.status === 'approved' && t.approved_by === 'Tabish', t);
r = await call(ali, 'PATCH', '/templates/' + id, { body: 'Ali rewrites an approved text' }); ok('another founder can edit', r.s === 200);
t = await get(id); ok('editing approved wording sends it back to draft and clears the approval', t.status === 'draft' && !t.approved_by, t);
r = await call(tab, 'PATCH', '/templates/' + id, { status: 'approved' }); r = await call(tab, 'PATCH', '/templates/' + id, { title: 'Day 7 renamed' }); t = await get(id); ok('a title-only edit keeps approval', t.status === 'approved' && t.title === 'Day 7 renamed');
r = await call(tab, 'PATCH', '/templates/' + id, { status: 'banana' }); ok('unknown status refused', r.s === 400);
r = await call(tab, 'PATCH', '/templates/' + id, { kind: 'Party' }); ok('PATCH with an unknown kind refused', r.s === 400);
r = await call(tab, 'PATCH', '/templates/tp_nope', { title: 'x' }); ok('PATCH missing template is 404', r.s === 404);
r = await call(tab, 'POST', '/leads', { name: 'T lead ' + Date.now(), owner: 'Tabish' }); const lid = r.j.id;
for (const other of [lid, "tp_1' OR '1'='1", '..%2F..']) { r = await call(tab, 'PATCH', '/templates/' + other, { title: 'hijack' }); ok('PATCH /templates/<other id> is 404', r.s === 404, r.s); r = await call(tab, 'DELETE', '/templates/' + other); ok('DELETE /templates/<other id> is 404', r.s === 404, r.s); }
const XSS = '<img src=x onerror=alert(1)>{first}';
r = await call(tab, 'POST', '/templates', { kind: 'Other', title: XSS, body: XSS }); const xid = r.j.id; t = await get(xid); ok('HTML in a template comes back as plain text', t.title === XSS && t.body === XSS);
r = await call(tab, 'PATCH', '/templates/' + xid, { approved_by: 'Mallory', id: 'tp_x', created_by: 'Mallory' }); t = await get(xid); ok('extra fields are ignored', t && !t.approved_by);
r = await call(ali, 'DELETE', '/templates/' + id); ok('a founder can delete a template', r.s === 200);
r = await call(tab, 'GET', '/analytics'); ok('analytics counts templates', r.j.templates && r.j.templates.total >= 1 && typeof r.j.templates.approved === 'number', r.j.templates);
for (const x of [xid, aid]) await call(tab, 'DELETE', '/templates/' + x);
done('templates API');
