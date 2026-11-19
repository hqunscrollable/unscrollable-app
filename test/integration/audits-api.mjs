// Audits (1.8.2): the pre-call profile audit. Built on the server, logged on the lead.
import { ok, done, login, call, battery } from '../helpers.mjs';
let tab0 = (await login('tabish')).cookie;
let r = await call(tab0, 'POST', '/leads', { name: 'Audit lead ' + Date.now(), company: 'Audit Co', owner: 'Tabish', stage: 'sent' }); const lid = r.j.id;
const tab = await battery('audits', { readPath: '/delivery', writePath: '/audits', sample: { lead_id: lid, fixes: ['Banner', 'Headline', 'About'], angle: 'Open with the price page' }, delPath: (id) => '/audits/' + id });
const get = async (id) => (await call(tab, 'GET', '/delivery')).j.audits.find(a => a.id === id);

r = await call(tab, 'POST', '/audits', { lead_id: lid, fixes: ['  Banner  ', 'Headline', ''], angle: 'Open with the price page' }); const id = r.j.id;
ok('audit created, one-pager returned', r.s === 200 && /^au_/.test(id) && /^Profile audit for Audit lead \d+ \(Audit Co\)/.test(r.j.out), r);
let a = await get(id);
ok('saved and listed after a reload', a && a.lead_id === lid && a.fixes.length === 3 && a.fixes[0] === 'Banner' && a.fixes[2] === '' && a.angle === 'Open with the price page' && !a.logged && a.out.includes('3. [add]') && a.created_by === 'Tabish', a);
r = await call(tab, 'POST', '/audits', { fixes: ['a'], angle: 'x' }); ok('a lead is required', r.s === 400);
r = await call(tab, 'POST', '/audits', { lead_id: 'l_nope', fixes: ['a'], angle: 'x' }); ok('unknown lead refused', r.s === 400);
r = await call(tab, 'POST', '/audits', { lead_id: lid, fixes: ['a', 'b', 'c', 'd', 'e'], angle: 'x' }); const mid = r.j.id; a = await get(mid); ok('extra fixes are dropped, only three kept', r.s === 200 && a.fixes.length === 3); await call(tab, 'DELETE', '/audits/' + mid);
r = await call(tab, 'POST', '/audits', { lead_id: lid, fixes: ['x'.repeat(5000)], angle: 'y'.repeat(9000) }); const bid = r.j.id; a = await get(bid); ok('very long text is cut', r.s === 200 && a.fixes[0].length === 300 && a.angle.length === 1000); await call(tab, 'DELETE', '/audits/' + bid);

// logging sets the lead's stage
let d = (await call(tab, 'GET', '/data')).j; let lead = d.leads.find(l => l.id === lid); ok('lead starts at Connection sent', lead.stage === 'sent');
r = await call(tab, 'POST', '/audits/' + id + '/log', {}); ok('log on lead', r.s === 200, r);
d = (await call(tab, 'GET', '/data')).j; lead = d.leads.find(l => l.id === lid);
ok('lead moved to Audit', lead.stage === 'audit', lead.stage);
ok('the lead history says so, in the stage format analytics reads', d.events.some(e => e.lead_id === lid && e.kind === 'stage' && /^sent to audit$/.test(e.detail)), d.events.filter(e => e.lead_id === lid));
a = await get(id); ok('audit is marked logged', a.logged === 1 || a.logged === true, a);
r = await call(tab, 'POST', '/audits/' + id + '/log', {}); ok('logging twice is refused, not a second move', r.s === 409, r);
d = (await call(tab, 'GET', '/data')).j; ok('no second stage event was written', d.events.filter(e => e.lead_id === lid && e.kind === 'stage').length === 1);
r = await call(tab, 'POST', '/audits/au_nope/log', {}); ok('logging a missing audit is 404', r.s === 404);
// away and booked leads cannot be dragged back by an audit
r = await call(tab, 'POST', '/leads', { name: 'Away lead ' + Date.now(), owner: 'Tabish', stage: 'sent' }); const awayId = r.j.id; await call(tab, 'PATCH', '/leads/' + awayId, { stage: 'away', away_reason: 'timing' });
r = await call(tab, 'POST', '/audits', { lead_id: awayId, fixes: ['a'], angle: 'x' }); const aa = r.j.id;
r = await call(tab, 'POST', '/audits/' + aa + '/log', {}); ok('an Away lead is not moved by an audit', r.s === 409, r);
d = (await call(tab, 'GET', '/data')).j; ok('and stays Away', d.leads.find(l => l.id === awayId).stage === 'away');
// analytics
r = await call(tab, 'GET', '/analytics'); ok('analytics counts audits, logged ones and how many booked', r.j.audits.total >= 2 && r.j.audits.logged >= 1 && typeof r.j.audits.booked_after === 'number', r.j.audits);

const XSS = '<img src=x onerror=alert(1)>';
r = await call(tab, 'POST', '/audits', { lead_id: lid, fixes: [XSS, XSS, XSS], angle: XSS }); const xid = r.j.id; a = await get(xid); ok('HTML in an audit comes back as plain text', a.angle === XSS && a.fixes[0] === XSS && a.out.includes(XSS));
r = await call(tab, 'PATCH', '/audits/' + xid, { logged: 1 }); ok('there is no PATCH on audits (404)', r.s === 404);
for (const other of [lid, awayId, "au_1' OR '1'='1"]) { r = await call(tab, 'DELETE', '/audits/' + encodeURIComponent(other)); ok('DELETE /audits/<other id> is 404', r.s === 404, r.s); r = await call(tab, 'POST', '/audits/' + encodeURIComponent(other) + '/log', {}); ok('log on a non-audit id is 404', r.s === 404, r.s); }
const dbl = await Promise.all([1, 2, 3, 4].map(() => call(tab, 'POST', '/audits/' + aa + '/log', {}))); ok('parallel logs never answer 500', dbl.every(x => x.s === 409 || x.s === 200), dbl.map(x => x.s));
r = await call(tab, 'DELETE', '/audits/' + xid); ok('delete an audit', r.s === 200);
for (const x of [id, aa]) await call(tab, 'DELETE', '/audits/' + x);
done('audits API');
