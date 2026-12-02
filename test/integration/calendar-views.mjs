// Calendar views (1.9.14): Month, Week and Agenda for the founders and for the client page.
// Layout and UI only: no API or database change. This file checks the wiring, then runs the real calendar rules on real door data,
// then attacks the client side (other clients, bad tokens, bad dates, HTML in titles, founder words in a draft).
import { runInNewContext } from 'node:vm';
import { ok, done, login, call, B, day } from '../helpers.mjs';

const tab = (await login('tabish')).cookie, con = await login('contractor1');
const get = async (p, h = {}) => { const r = await fetch(B + p, { headers: h }); return { s: r.status, t: await r.text(), h: r.headers }; };
const getF = (p) => get(p, { cookie: tab });   // the founders app files need a founder sign-in
const door = (token, method = 'GET', path = '', body, extra = {}) => call('', method, '/door' + path, body, { 'x-door': token, ...extra });
const tokenOf = (url) => url.split('#')[1];

// ---- wiring: the rules file is public (the client page needs it), loaded in the right order, and cached for offline
const cv = await get('/app/js/calview.js');
ok('calview.js is served with no sign-in (the client page needs it)', cv.s === 200 && /UNSCal/.test(cv.t), cv.s);
const dh = await get('/app/c/');
ok('the client page loads calview.js before door.js', dh.t.indexOf('/app/js/calview.js') > 0 && dh.t.indexOf('/app/js/calview.js') < dh.t.indexOf('/app/door.js'));
const boot = await getF('/app/js/boot.js');
ok('the founders app loads calview.js before calendar.js', boot.t.indexOf("'calview.js'") > 0 && boot.t.indexOf("'calview.js'") < boot.t.indexOf("'calendar.js'"));
const sw = await getF('/app/sw.js');
ok('the offline cache lists calview.js', /\/app\/js\/calview\.js/.test(sw.t));
ok('calview.js builds no HTML and holds no secrets', !/innerHTML|insertAdjacentHTML|document\.write|eval\(|fetch\(|localStorage|cookie/i.test(cv.t));
const dj = await get('/app/door.js');
ok('the client page script adds server text with textContent only', !/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(dj.t.replace(/insertAdjacentElement/g, '')));
ok('the client page has Month, Week and Agenda', /'Month'/.test(dj.t) && /'Week'/.test(dj.t) && /'Agenda'/.test(dj.t));
ok('the client page has the yes banner and Suggest a post', /needs your yes/.test(dj.t) && /Suggest a post/.test(dj.t));
const cj = await getF('/app/js/calendar.js');
ok('the founders calendar has Month, Week and Agenda', cj.t.includes("['month', 'Month'], ['week', 'Week'], ['agenda', 'Agenda']") && /data-act="calview"/.test(cj.t));
ok('the founders calendar builds dots through UNSCal.founderDot only', /UNSCal\.founderDot/.test(cj.t));
ok('1.9.21: the founders calendar has the funnel stages and the week mix; the client page has neither', /This week(&#39;|')s mix/.test(cj.t) && /K\.STAGES/.test(cj.t) && !/This week's mix|Attract|Nurture|funnel/i.test(dj.t));
const css = await get('/app/door.css');
ok('the client page styles have the three views in dark and light', /\.cv-seg/.test(css.t) && /prefers-color-scheme:\s*light/.test(css.t));

// ---- the rules on real data
const ctx = { window: {} }; runInNewContext(cv.t, ctx); const K = ctx.window.UNSCal;
const stamp = Date.now();
let r = await call(tab, 'POST', '/clients', { name: 'Views Client ' + stamp, company: 'Co', owner: 'Tabish' }); const cid = r.j.id;
r = await call(tab, 'POST', '/clients', { name: 'Views Other ' + stamp, owner: 'Ali' }); const other = r.j.id;
const mk = async (client, body, extra = {}) => (await call(tab, 'POST', '/posts', { title: 'Founder title ' + body, body, client_id: client, ...extra })).j.id;
const move = (id, status, extra = {}) => call(tab, 'PATCH', '/posts/' + id, { status, ...extra });
const d1 = day(3), d2 = day(5), d3 = day(9), d4 = day(12);
const pYes = await mk(cid, 'Needs the yes post', { scheduled_date: d1, post_time: '09:00', tz: 'Europe/Warsaw' }); await move(pYes, 'review');
const pWrite = await mk(cid, 'SECRET words still being written', { scheduled_date: d2, post_time: '11:00', tz: 'Europe/Warsaw' });
const pUp = await mk(cid, 'Coming up post', { scheduled_date: d3, post_time: '10:30', tz: 'Europe/Warsaw' }); await move(pUp, 'review');
await call(tab, 'POST', '/posts/' + pUp + '/approve', { note: 'yes on a call' }); await move(pUp, 'scheduled');
const pLive = await mk(cid, 'Already live post'); await move(pLive, 'review'); await call(tab, 'POST', '/posts/' + pLive + '/approve', { note: 'yes' }); await move(pLive, 'published', { url: 'https://www.linkedin.com/posts/views-1' });
const pOther = await mk(other, 'Other client secret post', { scheduled_date: d1 }); await move(pOther, 'review');
await call(tab, 'POST', '/calendar', { title: 'Shared call <b>x</b>', kind: 'call', date: d4, start_time: '15:00', client_id: cid, visible_to_client: true, owner: 'Ali', notes: 'FOUNDER NOTE do not show' });
await call(tab, 'POST', '/calendar', { title: 'Internal prep', kind: 'meeting', date: d4, client_id: cid, owner: 'Mehak' });
r = await call(tab, 'POST', '/clients/' + cid + '/door', {}); const t1 = tokenOf(r.j.url);
r = await call(tab, 'POST', '/clients/' + other + '/door', {}); const t2 = tokenOf(r.j.url);

r = await door(t1); const raw = JSON.stringify(r.j), E = K.clientEntries(r.j), by = (id) => E.find((x) => x.id === id);
ok('door data loads', r.s === 200, r.s);
ok('needs your yes: one post, from the waiting list', K.needsYes(r.j).length === 1 && K.needsYes(r.j)[0].id === pYes);
ok('status: waiting post is "yes", on its date', by(pYes) && by(pYes).status === 'yes' && by(pYes).date === d1, E);
ok('status: draft is "writing" and shows only "Being written"', by(pWrite) && by(pWrite).status === 'writing' && by(pWrite).label === 'Being written', by(pWrite));
ok('status: scheduled post is "up"', by(pUp) && by(pUp).status === 'up' && by(pUp).date === d3, by(pUp));
ok('status: published post is "live"', by(pLive) && by(pLive).status === 'live', by(pLive));
ok('the shared call is there as a call, the internal one is not', E.some((x) => x.status === 'call' && /Shared call/.test(x.label)) && !JSON.stringify(E).includes('Internal prep'));
const seen = JSON.stringify(E);
ok('no founder words reach the client views: draft words, founder title, owner names, notes, stage', !/SECRET words|Founder title|FOUNDER NOTE|Tabish|Ali|Mehak|owner|stage|funnel/.test(seen), seen);
ok('no other client in her entries', !seen.includes('Other client secret') && !seen.includes(pOther) && !seen.includes(other));
ok('her whole door data (not only the calendar) has none of the founder fields or the words of a draft we are writing', !/FOUNDER NOTE|Founder title|SECRET words|"owner"|"stage"/.test(raw), raw.slice(0, 300));
r = await door(t1, 'GET', '/posts/' + pWrite); ok('opening a draft we are writing shows no words', r.s !== 200 || !JSON.stringify(r.j).includes('SECRET words'), r.s);
r = await door(t2); const E2 = K.clientEntries(r.j);
ok('the other client sees only her own post, and none of the first client\'s', r.s === 200 && E2.some((x) => x.id === pOther) && !JSON.stringify(E2).includes(pYes) && !JSON.stringify(r.j).includes('Needs the yes post'));
const agenda = K.agendaGroups(K.clientEntries((await door(t1)).j), day(0));
ok('agenda: days in order, nothing before today', agenda.every((g, i) => g.date >= day(0) && (i === 0 || agenda[i - 1].date < g.date)));
ok('week cards cover Monday to Sunday', K.weekCards(E, d1).length === 7 && K.weekCards(E, d1)[0].iso === K.weekStart(d1));

// ---- the security pass on the client side
r = await door(''); ok('no door token and no sign-in: nothing (401)', r.s === 401 && !r.j.calendar, r.s);
r = await door('cd_' + '0'.repeat(64)); ok('made-up door token: 404 and nothing', r.s === 404 && !r.j.calendar, r.s);
r = await door('cd_' + 'a'.repeat(63)); ok('short door token: not accepted', r.s === 404 || r.s === 401, r.s);
r = await door("cd_'; DROP TABLE posts;--"); ok('injected token: not accepted', (r.s === 404 || r.s === 401) && !r.j.calendar, r.s);
r = await call(tab, 'GET', '/door'); ok('a founder session alone does not open a door', (r.s === 401 || r.s === 404) && !r.j.calendar, r.s);
r = await call('', 'GET', '/calendar?from=' + day(0) + '&to=' + day(30), undefined, { 'x-door': t1 }); ok('a door token cannot read the founders calendar', r.s === 401 || r.s === 403, r.s);
r = await call('', 'POST', '/calendar', { title: 'x', date: day(1) }, { 'x-door': t1 }); ok('a door token cannot add a founders event', r.s === 401 || r.s === 403, r.s);
r = await call(con.cookie, 'GET', '/calendar?from=' + day(0) + '&to=' + day(30)); ok('a contractor cannot read the founders calendar', r.s === 403, r.s);
r = await door(t1, 'GET', '/posts/' + pOther); ok('a client cannot open another client\'s post by id', r.s === 404 || r.s === 403, r.s);
r = await door(t1, 'GET', '/posts/' + encodeURIComponent('po_1 OR 1=1')); ok('a bad post id is refused', r.s === 404 || r.s === 400, r.s);

// suggest a post for a day: still works exactly as before, and is checked
r = await door(t1, 'POST', '/suggest', { date: day(20), text: 'My idea <img src=x onerror=alert(1)>', time: '10:00' });
ok('suggest a post still works', r.s === 200 && r.j.id, r);
const sid = r.j && r.j.id;
r = await door(t1); const sug = r.j.calendar.find((x) => x.id === sid);
ok('her idea shows on that day as hers, in the client entries', sug && sug.date === day(20) && /Your idea/.test(sug.label), sug);
ok('the HTML in her idea is kept as plain text (the page uses textContent)', /<img src=x/.test(sug.label));
for (const [n, b] of [['a past day', { date: day(-3), text: 'x' }], ['a day that is not real', { date: '2026-02-31', text: 'x' }], ['no date', { text: 'x' }], ['a number for a date', { date: 20261201, text: 'x' }], ['empty text', { date: day(4), text: '   ' }], ['huge text', { date: day(4), text: 'y'.repeat(20000) }], ['a bad time', { date: day(4), text: 'x', time: '99:99' }]]) {
  r = await door(t1, 'POST', '/suggest', b); ok('suggest with ' + n + ' is refused', r.s >= 400 && r.s < 500, r.s);
}
r = await door(t1, 'POST', '/suggest', { date: day(6), text: 'x' }, { 'x-uns': null }); ok('suggest with no x-uns header is refused', r.s === 403, r.s);
r = await door(t1, 'POST', '/suggest', { date: day(6), text: 'x' }, { origin: 'https://evil.example' }); ok('suggest from a foreign origin is refused', r.s === 403, r.s);
r = await call('', 'POST', '/door/suggest', { date: day(6), text: 'x' }, {}); ok('suggest with no token and no sign-in is refused', r.s === 401, r.s);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'GET', '/door', undefined, { authorization: 'Bearer ' + cl }); ok('a Claude token alone opens no client space', (r.s === 401 || r.s === 403) && !r.j.calendar, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
// replay: two identical suggestions in a row are two ideas, not a crash, and never touch another client
const before = (await door(t1)).j.calendar.length;
const a = await door(t1, 'POST', '/suggest', { date: day(7), text: 'same idea' }), b = await door(t1, 'POST', '/suggest', { date: day(7), text: 'same idea' });
ok('a replayed suggestion does not crash or leak', a.s === 200 && (b.s === 200 || b.s === 429 || b.s === 409), [a.s, b.s]);
ok('a replay does not show up on another client', !JSON.stringify((await door(t2)).j).includes('same idea'));
void before;
done('calendar views');
