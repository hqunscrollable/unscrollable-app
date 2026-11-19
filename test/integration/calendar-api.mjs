// Calendar API test (1.8.0). Plain Node, no browser. Run with the local server up:
//   node test/calendar-api.mjs            (default http://localhost:8787, user tabish / test-pass-123456)
const B = process.env.UNS_BASE || 'http://localhost:8787', PW = 'test-pass-123456';
let fails = 0;
const ok = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + (x || ''))); if (!c) { fails++; process.exitCode = 1; } };
let cookie = '';
async function call(method, path, body, extra = {}) {
  const r = await fetch(B + '/app/api' + path, { method, headers: { 'content-type': 'application/json', 'x-uns': '1', cookie, ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  return { s: r.status, j };
}
const lg = await fetch(B + '/app/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: JSON.stringify({ login_id: 'tabish', password: PW }) });
cookie = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : [lg.headers.get('set-cookie') || '']).map(c => c.split(';')[0]).join('; ');
ok('login works', lg.status === 200 && cookie.length > 0, 'status ' + lg.status);

const day = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const D1 = day(3), D2 = day(4), D3 = day(5), D4 = day(6);

let r = await call('GET', '/calendar?from=' + day(-10) + '&to=' + day(40));
ok('GET /calendar answers with events, items, clients, today', r.s === 200 && Array.isArray(r.j.events) && Array.isArray(r.j.items) && Array.isArray(r.j.clients) && /^\d{4}-\d{2}-\d{2}$/.test(r.j.today), JSON.stringify(r.j));
r = await call('GET', '/calendar?from=' + day(10) + '&to=' + day(1));
ok('range with from after to is refused', r.s === 400);
r = await call('GET', '/calendar?from=' + day(-300) + '&to=' + day(300));
ok('range longer than 400 days is refused', r.s === 400);
r = await call('GET', '/calendar');
ok('no range uses a default window', r.s === 200 && r.j.from && r.j.to);

r = await call('POST', '/calendar', { title: 'x', date: D1 }, { 'x-uns': '' });
ok('write without x-uns header refused', r.s >= 400);
r = await call('POST', '/calendar', { title: '  ', date: D1 }); ok('empty title refused', r.s === 400 && /Title/.test(r.j.error), JSON.stringify(r));
r = await call('POST', '/calendar', { title: 'A' }); ok('missing date refused', r.s === 400 && /Date/.test(r.j.error));
r = await call('POST', '/calendar', { title: 'A', date: '19-11-2026' }); ok('bad date format refused', r.s === 400);
r = await call('POST', '/calendar', { title: 'A', date: D1, kind: 'party' }); ok('bad kind refused', r.s === 400 && /kind/i.test(r.j.error));
r = await call('POST', '/calendar', { title: 'A', date: D1, start_time: '25:00' }); ok('bad time refused', r.s === 400);
r = await call('POST', '/calendar', { title: 'A', date: D1, end_time: '10:00' }); ok('end without start refused', r.s === 400);
r = await call('POST', '/calendar', { title: 'A', date: D1, start_time: '10:00', end_time: '09:00' }); ok('end before start refused', r.s === 400);
r = await call('POST', '/calendar', { title: 'A', date: D1, owner: 'Bob' }); ok('unknown owner refused', r.s === 400);
r = await call('POST', '/calendar', { title: 'A', date: D1, lead_id: 'l_nope' }); ok('unknown lead refused', r.s === 400 && r.s !== 500);
r = await call('POST', '/calendar', { title: 'A', date: D1, client_id: 'c_nope' }); ok('unknown client refused', r.s === 400);
r = await call('POST', '/calendar', { title: 'A'.repeat(400), date: D1 }); ok('long title is cut, not an error', r.s === 200);
const longId = r.j && r.j.id;

const T = 'Cal test ' + Date.now();
r = await call('POST', '/calendar', { title: T, kind: 'call', date: D1, start_time: '10:30', end_time: '11:00', owner: 'Ali', location: 'Zoom', notes: 'Intro call' });
ok('event created', r.s === 200 && /^e_/.test(r.j.id), JSON.stringify(r));
const eid = r.j.id;
r = await call('GET', '/calendar?from=' + D1 + '&to=' + D1);
let ev = r.j.events.filter(e => e.id === eid)[0];
ok('event listed on its day with all fields', ev && ev.title === T && ev.kind === 'call' && ev.start_time === '10:30' && ev.end_time === '11:00' && ev.owner === 'Ali' && ev.location === 'Zoom' && ev.notes === 'Intro call', JSON.stringify(ev));
const long = r.j.events.filter(e => e.id === longId)[0];
ok('long title was cut to 160', long && long.title.length === 160);
r = await call('GET', '/calendar?from=' + D2 + '&to=' + D3);
ok('event is not listed outside its range', !r.j.events.some(e => e.id === eid));

r = await call('PATCH', '/calendar/' + eid, { title: T + ' moved', date: D2, start_time: '', end_time: '' });
ok('event edited', r.s === 200);
r = await call('GET', '/calendar?from=' + D2 + '&to=' + D2);
ev = r.j.events.filter(e => e.id === eid)[0];
ok('edit kept the fields not sent and cleared the times', ev && ev.title === T + ' moved' && ev.kind === 'call' && ev.owner === 'Ali' && ev.start_time === null && ev.end_time === null, JSON.stringify(ev));
r = await call('PATCH', '/calendar/' + eid, { date: 'nope' }); ok('edit with a bad date refused', r.s === 400);
r = await call('PATCH', '/calendar/e_missing', { title: 'x' }); ok('edit of a missing event is 404', r.s === 404);

// dates that already live elsewhere
const LN = 'Cal lead ' + Date.now();
r = await call('POST', '/leads', { name: LN, company: 'Cal Co', owner: 'Tabish', stage: 'dm', next_action: 'Send the guide', next_due: D3 });
const lid = r.j && r.j.id; ok('lead created', r.s === 200 && lid, JSON.stringify(r));
r = await call('PATCH', '/leads/' + lid, { next_action: 'Send the guide', next_due: D3 }); ok('lead due date and next action saved', r.s === 200, JSON.stringify(r));
r = await call('POST', '/tasks', { title: 'Cal task ' + Date.now(), owner: 'Mehak', due: D3, area: 'Test' });
const tid = r.j && r.j.id; ok('task with a due date created', r.s === 200 && tid, JSON.stringify(r));
r = await call('POST', '/clients', { name: 'Cal client ' + Date.now(), owner: 'Ali' });
const cid = r.j && r.j.id; ok('client created', r.s === 200 && cid);
r = await call('PATCH', '/clients/' + cid, { next_checkin: D3, next_step: 'Check-in call', pilot_end: D4 }); ok('client dates saved', r.s === 200, JSON.stringify(r));
r = await call('GET', '/calendar?from=' + D3 + '&to=' + D4);
const kinds = r.j.items.map(i => i.kind + ':' + i.ref + ':' + i.date);
ok('lead due date appears', kinds.includes('lead:' + lid + ':' + D3), kinds.join(' '));
ok('task due date appears', kinds.includes('task:' + tid + ':' + D3));
ok('client check-in appears', kinds.includes('client:' + cid + ':' + D3));
ok('pilot end appears', kinds.includes('pilot:' + cid + ':' + D4));
ok('client list for linking includes the client', r.j.clients.some(c => c.id === cid));
const li = r.j.items.filter(i => i.kind === 'lead' && i.ref === lid)[0];
ok('lead item carries name, next action, owner', li && li.title === LN && li.sub === 'Send the guide' && li.owner === 'Tabish');

r = await call('POST', '/calendar', { title: 'Linked', date: D3, lead_id: lid, client_id: cid });
const linked = r.j && r.j.id; ok('event can link a real lead and client', r.s === 200 && linked, JSON.stringify(r));

r = await call('PATCH', '/tasks/' + tid, { status: 'done' });
r = await call('GET', '/calendar?from=' + D3 + '&to=' + D3);
ok('a done task leaves the calendar', !r.j.items.some(i => i.kind === 'task' && i.ref === tid));
r = await call('PATCH', '/leads/' + lid, { stage: 'away', away_reason: 'timing' });
r = await call('GET', '/calendar?from=' + D3 + '&to=' + D3);
ok('a lead moved to Away leaves the calendar', !r.j.items.some(i => i.kind === 'lead' && i.ref === lid));
r = await call('PATCH', '/clients/' + cid, { stage: 'ended' });
r = await call('GET', '/calendar?from=' + D3 + '&to=' + D4);
ok('an ended client leaves the calendar', !r.j.items.some(i => i.kind === 'client' && i.ref === cid) && !r.j.clients.some(c => c.id === cid));

for (const id of [eid, longId, linked]) { r = await call('DELETE', '/calendar/' + id); ok('event deleted ' + id, r.s === 200); }
r = await call('DELETE', '/calendar/' + eid); ok('deleting twice is 404', r.s === 404);
r = await call('GET', '/calendar?from=' + D1 + '&to=' + D4);
ok('deleted events are gone', !r.j.events.some(e => [eid, longId, linked].includes(e.id)));
r = await call('GET', '/calendar', undefined, { cookie: '' });
ok('signed-out request is refused', r.s === 401);
console.log(fails ? '\n' + fails + ' check(s) failed' : '\nAll calendar API checks passed');
