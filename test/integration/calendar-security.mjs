// Security pass on the Phase 1 calendar (written for 1.8.1, after the fact). Tries to break /calendar.
import { ok, done, login, call, day } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie, con = await login('contractor1');
ok('founder and contractor can sign in', tab && ali && con.cookie, con.status);
const D = day(7);
const mk = async (b) => call(tab, 'POST', '/calendar', { title: 'Sec ' + Date.now(), date: D, ...b });

// --- login and roles
for (const [m, p, b] of [['GET', '/calendar'], ['POST', '/calendar', { title: 'x', date: D }], ['PATCH', '/calendar/e_x', { title: 'x' }], ['DELETE', '/calendar/e_x']]) {
  const r = await call('', m, p, b); ok('signed out: ' + m + ' ' + p + ' is 401', r.s === 401, r.s);
  const r2 = await call('uns_app=' + 'a'.repeat(64), m, p, b); ok('made-up session cookie: ' + m + ' is 401', r2.s === 401, r2.s);
}
for (const [m, p, b] of [['GET', '/calendar'], ['POST', '/calendar', { title: 'x', date: D }], ['DELETE', '/calendar/e_x']]) {
  const r = await call(con.cookie, m, p, b); ok('contractor role: ' + m + ' is 403', r.s === 403, r.s);
}
// --- Claude tokens (never allowed on the calendar)
let r = await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true }); const tw = r.j && r.j.token;
r = await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: false }); const tr = r.j && r.j.token;
ok('got Claude tokens to test with', !!tw && !!tr);
for (const t of [tw, tr]) {
  const h = { authorization: 'Bearer ' + t };
  r = await call('', 'GET', '/calendar', undefined, h); ok('Claude token cannot read the calendar', r.s === 403, r.s);
  r = await call('', 'POST', '/calendar', { title: 'x', date: D }, h); ok('Claude token cannot write the calendar', r.s === 403, r.s);
  r = await call('', 'DELETE', '/calendar/e_x', undefined, h); ok('Claude token cannot delete on the calendar', r.s === 403, r.s);
}
r = await call('', 'GET', '/calendar', undefined, { authorization: 'Bearer cl_' + '0'.repeat(64) }); ok('bad Claude token is 401', r.s === 401, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');

// --- CSRF: header and origin
const ev = await mk({}); const eid = ev.j && ev.j.id; ok('test event created', ev.s === 200 && eid, ev);
for (const [m, p, b] of [['POST', '/calendar', { title: 'csrf', date: D }], ['PATCH', '/calendar/' + eid, { title: 'csrf' }], ['DELETE', '/calendar/' + eid]]) {
  r = await call(tab, m, p, b, { 'x-uns': null }); ok('no x-uns header: ' + m + ' is 403', r.s === 403, r.s);
  r = await call(tab, m, p, b, { origin: 'https://evil.example' }); ok('foreign origin: ' + m + ' is 403', r.s === 403, r.s);
}
r = await call(tab, 'GET', '/calendar?from=' + D + '&to=' + D); ok('event survived the CSRF attempts untouched', r.j.events.some(e => e.id === eid && !/csrf/.test(e.title)));

// --- injected text is stored as plain text and served as JSON, never as HTML
const XSS = '<img src=x onerror=alert(1)><script>alert(2)</script>"\'&';
r = await mk({ title: XSS, location: XSS, notes: XSS }); const xid = r.j && r.j.id;
r = await call(tab, 'GET', '/calendar?from=' + D + '&to=' + D);
const xe = r.j.events.find(e => e.id === xid);
ok('HTML in title, place and notes comes back as the same text', xe && xe.title === XSS.slice(0, 160) && xe.location === XSS && xe.notes === XSS, xe);
ok('answer is JSON with nosniff', /application\/json/.test(r.h.get('content-type')) && r.h.get('x-content-type-options') === 'nosniff');
ok('page script policy blocks inline script', /script-src 'self'/.test(r.h.get('content-security-policy') || ''));

// --- bad and huge input
r = await call(tab, 'POST', '/calendar', undefined, {}, 'x'.repeat(150000)); ok('body over 100 KB is refused (413)', r.s === 413, r.s);
r = await call(tab, 'POST', '/calendar', undefined, {}, '{bad json'); ok('broken JSON is 400', r.s === 400, r.s);
r = await mk({ notes: 'n'.repeat(50000) }); const nid = r.j && r.j.id; ok('50 KB of notes is cut, not an error', r.s === 200, r.s);
r = await call(tab, 'GET', '/calendar?from=' + D + '&to=' + D); ok('notes were cut to 1000', ((r.j.events.find(e => e.id === nid) || {}).notes || '').length === 1000);
for (const body of ['null', '[]', '"text"', '12', 'true']) {
  r = await call(tab, 'POST', '/calendar', undefined, {}, body); ok('body ' + body + ' is refused without a crash', r.s === 400, r.s);
  r = await call(tab, 'PATCH', '/calendar/' + eid, undefined, {}, body); ok('PATCH body ' + body + ' is refused without a crash', r.s === 400, r.s);
}
const types = { title: [123, ['a'], { a: 1 }, true], date: [[D], 20261119, { a: 1 }, true], kind: [['event'], { a: 1 }, 7], start_time: [['10:00'], 1000, { a: 1 }], owner: [['Ali'], { a: 1 }, 7], lead_id: [{ a: 1 }, ['x'], 5], client_id: [{ a: 1 }, ['x'], 5], location: [{ a: 1 }, ['x']], notes: [{ a: 1 }] };
for (const [k, vals] of Object.entries(types)) for (const v of vals) {
  r = await call(tab, 'POST', '/calendar', { title: 'T', date: D, [k]: v });
  ok('wrong type for ' + k + ' (' + JSON.stringify(v) + ') gives 200 or 400, never 500', r.s === 200 || r.s === 400, r.s);
  if (r.s === 200 && r.j.id) await call(tab, 'DELETE', '/calendar/' + r.j.id);
}
for (const d of ['2026-02-31', '2026-13-01', '2026-00-10', '0000-00-00', '9999-99-99', '2026-11-31']) {
  r = await mk({ date: d }); ok('impossible date ' + d + ' is refused', r.s === 400, r);
  if (r.s === 200) await call(tab, 'DELETE', '/calendar/' + r.j.id);
}
for (const q of ["from=2026-01-01'%20OR%201=1--&to=2026-01-02", 'from=%00&to=x', 'from[]=1&to[]=2', 'from=' + 'a'.repeat(5000)]) {
  r = await call(tab, 'GET', '/calendar?' + q); ok('odd query "' + q.slice(0, 30) + '" gives 200 or 400, never 500', r.s === 200 || r.s === 400, r.s);
}
r = await call(tab, 'GET', '/calendar?from=2026-02-31&to=2026-03-01'); ok('impossible from date does not give 500', r.s !== 500, r.s);

// --- ids that belong to something else
r = await call(tab, 'POST', '/leads', { name: 'Sec lead ' + Date.now(), company: 'Sec Co', owner: 'Tabish', stage: 'dm' }); const lid = r.j && r.j.id;
r = await call(tab, 'POST', '/tasks', { title: 'Sec task ' + Date.now(), owner: 'Tabish' }); const tid = r.j && r.j.id;
for (const other of [lid, tid, 'c_1', '../etc', '%27%20OR%201=1']) {
  r = await call(tab, 'PATCH', '/calendar/' + other, { title: 'hijack' }); ok('PATCH /calendar/' + other + ' is 404, not a hijack', r.s === 404, r.s);
  r = await call(tab, 'DELETE', '/calendar/' + other); ok('DELETE /calendar/' + other + ' is 404', r.s === 404, r.s);
}
r = await call(tab, 'GET', '/data'); ok('lead and task were not touched by those calls', r.j.leads.some(l => l.id === lid && !/hijack/.test(l.name)) && r.j.tasks.some(t => t.id === tid && !/hijack/.test(t.title)));
r = await call(tab, 'PATCH', '/calendar/' + eid, { id: 'e_stolen', created_by: 'Mallory', created_at: '2000-01-01', visible_to_client: 1 }); ok('extra fields are ignored', r.s === 200);
r = await call(tab, 'GET', '/calendar?from=' + D + '&to=' + D); ok('id did not change', r.j.events.some(e => e.id === eid) && !r.j.events.some(e => e.id === 'e_stolen'));

// --- replays and doubles
const a = await Promise.all([1, 2, 3, 4, 5].map(() => call(tab, 'DELETE', '/calendar/' + eid)));
ok('five parallel deletes: at least one 200, the rest 404, no 500', a.filter(x => x.s === 200).length >= 1 && a.every(x => x.s === 200 || x.s === 404), a.map(x => x.s));
const pa = await Promise.all([1, 2, 3].map(i => call(ali, 'PATCH', '/calendar/' + xid, { title: 'race ' + i }))); ok('parallel edits all answer 200', pa.every(x => x.s === 200), pa.map(x => x.s));
r = await call(ali, 'PATCH', '/calendar/' + xid, { owner: 'Mehak' }); ok('another founder may edit a shared event (events are shared by design)', r.s === 200);

for (const id of [xid, nid]) await call(tab, 'DELETE', '/calendar/' + id);
// 1.9.0: an event with no client can never be shown on a client door, and the flag takes only yes or no
{ const v = await call(tab, 'POST', '/calendar', { title: 'No client event', date: day(3), visible_to_client: true }); const vid = v.j && v.j.id;
  r = await call(tab, 'GET', '/calendar?from=' + day(0) + '&to=' + day(10)); const ve = (r.j.events || []).find(e => e.id === vid);
  ok('an event with no client stays off every client door, even when asked', v.s === 200 && ve && !ve.visible_to_client, ve);
  for (const x of ['yes', 2, ['x'], { a: 1 }]) { r = await call(tab, 'PATCH', '/calendar/' + vid, { visible_to_client: x }); ok('visible_to_client = ' + JSON.stringify(x) + ' is refused', r.s === 400, r.s); }
  await call(tab, 'DELETE', '/calendar/' + vid); }
done('calendar security');
