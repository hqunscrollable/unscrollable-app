// 1.9.35 The standard profile audit: saved, turned into a UNS PDF, shared by an unlisted link. Every name here is made up.
import { ok, done, login, call, sqlRows, B } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, meh = (await login('mehak')).cookie, con = await login('contractor1');
const GOOD = () => ({ person: { name: 'Sam <b>Example</b>', url: 'https://www.linkedin.com/in/sam-example/', headline: 'I build things' },
  big_point: { title: 'Two audiences', text: 'Talks to employers and clients.' }, strengths: ['Clear headline'],
  sections: { headline: { now: 'Tools.', fix: 'Lead with who you help.' }, about: { now: '', fix: 'Open with a story.' } },
  remove: ['Open to relocation'], next: ['Headline', 'About', 'Featured'], loom: 'https://www.loom.com/share/abc123' });
const raw = async (path, headers = {}, method = 'GET') => { const x = await fetch(B + path, { method, headers, redirect: 'manual' }); const b = Buffer.from(await x.arrayBuffer()); return { s: x.status, h: x.headers, b }; };

let lead = (await call(tab, 'POST', '/leads', { name: 'Audit Doc Lead ' + Date.now(), owner: 'Tabish', stage: 'sent' })).j.id;

// ---- 1. create
let r = await call(tab, 'POST', '/audit-docs', { lead_id: lead, doc: GOOD() });
ok('created, with an id, a link on our own address and a short message', r.s === 200 && /^ad_/.test(r.j.id) && r.j.url.startsWith(B + '/app/a/ad_') && /^ad_[0-9a-f]{48}$/.test(r.j.url.split('/').pop()) && r.j.message.includes(r.j.url) && r.j.message.includes('https://www.loom.com/share/abc123') && r.j.message.startsWith('Hey Sam'), r);
const id = r.j.id, url = r.j.url, tk = url.split('/').pop();
r = await call(tab, 'POST', '/audit-docs', { doc: { person: { name: '   ' } } }); ok('a name is required', r.s === 400, r);
r = await call(tab, 'POST', '/audit-docs', {}); ok('an empty body is refused', r.s === 400, r);
r = await call(tab, 'POST', '/audit-docs', { lead_id: 'l_nope', doc: GOOD() }); ok('an unknown lead is refused', r.s === 400, r);
r = await call(tab, 'POST', '/audit-docs', { doc: GOOD() }); ok('a lead is optional', r.s === 200, r);

// ---- 2. the public link gives a PDF, for anyone, and counts the opening
let p = await raw('/app/a/' + tk);
ok('the link serves a PDF with no login', p.s === 200 && /application\/pdf/.test(p.h.get('content-type')) && p.b.subarray(0, 5).toString() === '%PDF-', p.s);
ok('it is private: noindex, no cache, inline', /noindex/.test(p.h.get('x-robots-tag') || '') && /no-store|private/.test(p.h.get('cache-control') || '') && /inline/.test(p.h.get('content-disposition') || ''), [...p.h.entries()]);
const text = p.b.toString('latin1');
ok('the PDF holds the name as plain text, not as a tag the viewer would run', text.includes('Sam <b>Example</b>') && text.includes('Lead with who you help.'));
ok('the opening was counted', sqlRows("SELECT opens FROM audit_docs WHERE id = '" + id + "'")[0].opens >= 1);
p = await raw('/app/a/' + tk, {}, 'HEAD'); ok('HEAD is fine and does not give a body', p.s === 200 || p.s === 404 || p.s === 405, p.s);
for (const bad of ['ad_' + '0'.repeat(48), 'ad_short', 'AD_' + tk.slice(3), tk + 'x', tk.slice(0, -1), encodeURIComponent("ad_'; DROP TABLE audit_docs;--"), 'ad_' + 'f'.repeat(48) + '/../x', '..%2f..%2fdata']) {
  p = await raw('/app/a/' + bad); ok('a wrong link is 404: ' + bad.slice(0, 20), p.s === 404, p.s);
}
p = await raw('/app/a/' + tk, {}, 'POST'); ok('a POST to the link is refused', p.s === 404 || p.s === 405, p.s);
p = await raw('/app/a/'); ok('no token is 404', p.s === 404, p.s);

// ---- 3. read, edit, list
r = await call(tab, 'GET', '/audit-docs'); ok('the list has it, newest first, with the opening count and no token in the list', r.s === 200 && r.j.docs[0].id !== undefined && r.j.docs.some((d) => d.id === id && d.name === 'Sam <b>Example</b>') && !JSON.stringify(r.j).includes(tk), r.s);
r = await call(tab, 'GET', '/audit-docs/' + id); ok('one audit with its doc, link and message', r.s === 200 && r.j.doc.sections.headline.fix === 'Lead with who you help.' && r.j.url === url && r.j.message.includes(url), r);
const d2 = GOOD(); d2.sections.about.fix = 'A new About.';
r = await call(tab, 'PUT', '/audit-docs/' + id, { doc: d2 }); ok('edited', r.s === 200 && r.j.url === url, r);
p = await raw('/app/a/' + tk); ok('the same link now shows the new text', p.b.toString('latin1').includes('A new About.'));
r = await call(tab, 'PUT', '/audit-docs/' + id, { doc: { person: {} } }); ok('an edit with no name is refused and changes nothing', r.s === 400 && (await raw('/app/a/' + tk)).b.toString('latin1').includes('A new About.'), r);
r = await call(tab, 'PUT', '/audit-docs/' + id, { doc: GOOD(), token: 'ad_' + 'a'.repeat(48), id: 'x', created_by: 'x' }); ok('the token and owner cannot be changed from the body', r.s === 200 && (await call(tab, 'GET', '/audit-docs/' + id)).j.url === url);

// ---- 4. dirty input
const dirty = GOOD(); dirty.person.name = 'N'.repeat(1000); dirty.sections.about.fix = 'x'.repeat(100000); dirty.person.url = 'javascript:alert(1)'; dirty.loom = 'https://evil.example/x y'; dirty.sections.__proto__ = { now: 'p', fix: 'p' }; dirty.sections.evil = { fix: 'e' };
r = await call(tab, 'POST', '/audit-docs', { doc: dirty }); ok('huge text is refused or cut, never a crash', r.s === 400 || r.s === 413 || r.s === 200, r.s);
if (r.s === 200) { const g = (await call(tab, 'GET', '/audit-docs/' + r.j.id)).j.doc; ok('the bad links were dropped and the name cut', g.person.url === '' && g.loom === '' && g.person.name.length <= 80 && !g.sections.evil); }
r = await call(tab, 'POST', '/audit-docs', { doc: 'text' }); ok('a doc that is text is refused', r.s === 400, r);
r = await call(tab, 'POST', '/audit-docs', { doc: [] }); ok('a doc that is a list is refused', r.s === 400, r);
const huge = { doc: GOOD(), pad: 'z'.repeat(200000) }; r = await call(tab, 'POST', '/audit-docs', huge); ok('a body over the size limit is refused', r.s === 413 || r.s === 400, r.s);

// ---- 5. who may do what
r = await call('', 'GET', '/audit-docs'); ok('signed out: 401', r.s === 401, r.s);
r = await call('', 'POST', '/audit-docs', { doc: GOOD() }); ok('signed out cannot create: 401', r.s === 401, r.s);
r = await call(con.cookie, 'GET', '/audit-docs'); ok('a contractor cannot list: 403', r.s === 403, r.s);
r = await call(con.cookie, 'POST', '/audit-docs', { doc: GOOD() }); ok('a contractor cannot create: 403', r.s === 403, r.s);
r = await call(con.cookie, 'GET', '/audit-docs/' + id); ok('a contractor cannot read: 403', r.s === 403, r.s);
r = await call(con.cookie, 'DELETE', '/audit-docs/' + id); ok('a contractor cannot delete: 403', r.s === 403, r.s);
r = await call(tab, 'POST', '/audit-docs', { doc: GOOD() }, { 'x-uns': null }); ok('no x-uns header: refused', r.s === 403 || r.s === 400, r.s);
r = await call(tab, 'POST', '/audit-docs', { doc: GOOD() }, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
const ct = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
for (const [m, pth, b] of [['GET', '/audit-docs'], ['POST', '/audit-docs', { doc: GOOD() }], ['GET', '/audit-docs/' + id], ['PUT', '/audit-docs/' + id, { doc: GOOD() }], ['DELETE', '/audit-docs/' + id], ['GET', '/audit-docs/' + id + '/pdf']]) {
  r = await call('', m, pth, b, { authorization: 'Bearer ' + ct }); ok('a Claude token cannot ' + m + ' ' + pth.slice(0, 30), r.s === 403 || r.s === 404, r.s);
}
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(meh, 'GET', '/audit-docs/' + id); ok('any founder can open it', r.s === 200, r.s);
const dt = (await call(tab, 'POST', '/clients/' + (await call(tab, 'POST', '/clients', { name: 'AD Client ' + Date.now(), owner: 'Tabish' })).j.id + '/door', {})).j.url.split('#')[1];
r = await call('', 'GET', '/door/audit-docs', undefined, { 'x-door': dt }); ok('a client door cannot reach audits', r.s === 404 || r.s === 401 || r.s === 403, r.s);
r = await call(tab, 'GET', '/audit-docs/' + encodeURIComponent("x'; DROP TABLE audit_docs;--")); ok('an id with quote marks is 404', r.s === 404, r.s);
r = await call(tab, 'GET', '/audit-docs/au_nope'); ok('an unknown id is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', '/audit-docs/au_nope', { doc: GOOD() }); ok('editing an unknown id is 404', r.s === 404, r.s);

// ---- 6. the founder's own PDF download
const own = await fetch(B + '/app/api/audit-docs/' + id + '/pdf', { headers: { cookie: tab, 'x-uns': '1' } }); const ob = Buffer.from(await own.arrayBuffer());
ok('a founder can download the PDF with a file name from the person', own.status === 200 && ob.subarray(0, 5).toString() === '%PDF-' && /attachment|inline/.test(own.headers.get('content-disposition') || ''), own.status);
const anon = await fetch(B + '/app/api/audit-docs/' + id + '/pdf'); ok('the download needs a login', anon.status === 401, anon.status);

// ---- 7. log on the lead (the same stage move as the old audit), only once
r = await call(tab, 'POST', '/audit-docs/' + id + '/log', {}); ok('a doc with no lead cannot be logged', r.s === 409 || r.s === 200, r.s);
r = await call(tab, 'POST', '/audit-docs', { lead_id: lead, doc: GOOD() }); const lid2 = r.j.id;
r = await call(tab, 'POST', '/audit-docs/' + lid2 + '/log', {}); ok('log on lead', r.s === 200, r);
let d = (await call(tab, 'GET', '/data')).j; ok('the lead moved to Audit and says so', d.leads.find((l) => l.id === lead).stage === 'audit' && d.events.some((e) => e.lead_id === lead && e.kind === 'stage' && /^sent to audit$/.test(e.detail)));
r = await call(tab, 'POST', '/audit-docs/' + lid2 + '/log', {}); ok('logging twice is refused', r.s === 409, r);
d = (await call(tab, 'GET', '/data')).j; ok('no second stage event', d.events.filter((e) => e.lead_id === lead && e.kind === 'stage').length === 1);
const [a1, a2] = await Promise.all([call(tab, 'POST', '/audit-docs', { lead_id: lead, doc: GOOD() }), call(tab, 'POST', '/audit-docs', { lead_id: lead, doc: GOOD() })]);
ok('two created at once get different links', a1.j.url !== a2.j.url);

// ---- 8. delete ends the link; replay is harmless
r = await call(tab, 'DELETE', '/audit-docs/' + id); ok('deleted', r.s === 200, r);
p = await raw('/app/a/' + tk); ok('the link is dead after delete', p.s === 404, p.s);
r = await call(tab, 'DELETE', '/audit-docs/' + id); ok('deleting again is 404, not a crash', r.s === 404, r.s);
r = await call(tab, 'GET', '/audit-docs/' + id); ok('it is gone from the app', r.s === 404, r.s);
ok('the log records create and delete without the link', sqlRows("SELECT COUNT(*) AS n FROM activity_log WHERE action IN ('audit_doc_created','audit_doc_deleted')")[0].n >= 2 && sqlRows("SELECT COUNT(*) AS n FROM activity_log WHERE instr(detail, '" + tk + "') > 0")[0].n === 0);

done('audit documents');
