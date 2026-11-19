// Analytics API test (1.8.1): numbers match a hand count, and the endpoint holds up against abuse.
// Runs against the throw-away local server started by test/run.mjs (UNS_BASE). The whole file shares one database, so
// every number is a before-and-after difference for one person (Ali) instead of an absolute.
import { ok, done, login, call } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, con = await login('contractor1');
const A = async (q = '', cookie = tab, extra = {}) => call(cookie, 'GET', '/analytics' + q, undefined, extra);

// ---- shape and empty state
let r = await A();
ok('GET /analytics answers 200 with every block', r.s === 200 && ['leads', 'tasks', 'followups', 'calendar', 'clients'].every(k => r.j && r.j[k]), r);
ok('owner defaults to All and today is a date', r.j.owner === 'All' && /^\d{4}-\d{2}-\d{2}$/.test(r.j.today));
ok('calendar load has eight weeks', r.j.calendar.weeks.length === 8);
ok('answer is not cached', /no-store/.test(r.h.get('cache-control') || ''));
const base = (await A('?owner=Ali')).j;
ok('owner filter is echoed', base.owner === 'Ali');

// ---- seed a small known set for Ali, then count by hand
// The app's day is in its own time zone, so dates are counted from the server's "today", not from this computer's clock.
const t = (n) => { const x = new Date(base.today + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const mkLead = async (name, extra = {}) => (await call(tab, 'POST', '/leads', { name: name + ' ' + Date.now() + Math.random(), company: 'An Co', owner: 'Ali', stage: 'sent', ...extra })).j.id;
const l1 = await mkLead('An one');                 // stays at Connection sent (cold lead, sent today)
const l2 = await mkLead('An two');                 // sent, then accepted
const l3 = await mkLead('An three');               // sent, accepted, then booked
const l4 = await mkLead('An four');                // sent, then away
ok('seed leads created', [l1, l2, l3, l4].every(Boolean));
let s = (await call(tab, 'PATCH', '/leads/' + l2, { stage: 'accepted' })).s; ok('l2 accepted', s === 200);
s = (await call(tab, 'PATCH', '/leads/' + l3, { stage: 'accepted' })).s; ok('l3 accepted', s === 200);
s = (await call(tab, 'PATCH', '/leads/' + l3, { stage: 'booked' })).s; ok('l3 booked', s === 200);
s = (await call(tab, 'PATCH', '/leads/' + l4, { stage: 'away', away_reason: 'no reply' })).s; ok('l4 away', s === 200);
s = (await call(tab, 'PATCH', '/leads/' + l2, { next_due: t(1), next_action: 'x' })).s; ok('l2 gets a date tomorrow', s === 200);

const k1 = (await call(tab, 'POST', '/tasks', { title: 'An late ' + Date.now(), owner: 'Ali', due: t(-3) })).j.id;       // open and late
const k2 = (await call(tab, 'POST', '/tasks', { title: 'An done ' + Date.now(), owner: 'Ali', due: t(2) })).j.id;        // done on time
const k3 = (await call(tab, 'POST', '/tasks', { title: 'An blocked ' + Date.now(), owner: 'Ali' })).j.id;               // blocked
ok('seed tasks created', [k1, k2, k3].every(Boolean));
await call(tab, 'PATCH', '/tasks/' + k2, { status: 'done' });
await call(tab, 'PATCH', '/tasks/' + k3, { status: 'blocked' });
const ev1 = (await call(tab, 'POST', '/calendar', { title: 'An event', date: t(1), owner: 'Ali' })).j.id;

const now = (await A('?owner=Ali')).j, d = (a, b) => a - b;
ok('leads: 4 more', d(now.leads.total, base.leads.total) === 4, [now.leads.total, base.leads.total]);
ok('leads: open +2 (l1, l2), booked +1, away +1', d(now.leads.open, base.leads.open) === 2 && d(now.leads.booked, base.leads.booked) === 1 && d(now.leads.away, base.leads.away) === 1, now.leads);
ok('stage counts moved by hand count', d(now.leads.by_stage.sent, base.leads.by_stage.sent) === 1 && d(now.leads.by_stage.accepted, base.leads.by_stage.accepted) === 1 && d(now.leads.by_stage.booked, base.leads.by_stage.booked) === 1 && d(now.leads.by_stage.away, base.leads.by_stage.away) === 1, now.leads.by_stage);
ok('away reason counted', (now.leads.away_reasons['no reply'] || 0) - (base.leads.away_reasons['no reply'] || 0) === 1);
ok('requests sent +4, accepted +2 (l2, l3)', d(now.leads.sent_total, base.leads.sent_total) === 4 && d(now.leads.accepted_total, base.leads.accepted_total) === 2, [now.leads, base.leads]);
ok('accept rate is a percent', now.leads.accept_rate >= 0 && now.leads.accept_rate <= 100);
ok('funnel first row is Added with the lead total', now.leads.funnel[0].stage === 'added' && now.leads.funnel[0].reached === now.leads.total);
ok('a booked lead counts at every funnel step up to Call booked', d(now.leads.funnel.find(x => x.stage === 'booked').reached, base.leads.funnel.find(x => x.stage === 'booked').reached) === 1);
ok('tasks: open +2, done +1, late +1, blocked +1', d(now.tasks.open, base.tasks.open) === 2 && d(now.tasks.done, base.tasks.done) === 1 && d(now.tasks.late, base.tasks.late) === 1 && d(now.tasks.blocked, base.tasks.blocked) === 1, [now.tasks, base.tasks]);
ok('tasks: done in the last 7 days +1', d(now.tasks.done_7d, base.tasks.done_7d) === 1);
ok('tasks by owner shows Ali', now.tasks.by_owner.Ali && d(now.tasks.by_owner.Ali.late, base.tasks.by_owner.Ali.late) === 1);
ok('follow-ups: one more due in the next 7 days (l2)', d(now.followups.next_7, base.followups.next_7) === 1, [now.followups, base.followups]);
const w1 = (a) => a.calendar.weeks.reduce((n, w) => n + w.count, 0);
ok('calendar load: event and l2 date added (task k3 has no date, k1 is past)', d(w1(now), w1(base)) >= 2, [w1(now), w1(base)]);

// owner filter really filters: Mehak's numbers do not include Ali's leads
const meh = (await A('?owner=Mehak')).j, all = (await A()).j;
ok('Mehak does not see Ali\'s four leads', meh.leads.total <= all.leads.total - 4, [meh.leads.total, all.leads.total]);
ok('everyone total includes Ali\'s four', all.leads.total >= now.leads.total);

// a moved-on lead shows a time in stage (sent -> accepted happened today, so 0 days, but the average exists)
ok('days in Connection sent is a number once one lead has left it', typeof now.leads.days_in_stage.sent === 'number', now.leads.days_in_stage);

// ---- the abuse list
r = await A('', ''); ok('signed out is 401', r.s === 401, r.s);
r = await A('', 'uns_app=' + 'b'.repeat(64)); ok('made-up session cookie is 401', r.s === 401, r.s);
r = await A('', con.cookie); ok('contractor role is 403', r.s === 403, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await A('', '', { authorization: 'Bearer ' + tk }); ok('Claude token cannot read analytics', r.s === 403, r.s);
r = await A('', '', { authorization: 'Bearer cl_' + '1'.repeat(64) }); ok('bad Claude token is 401', r.s === 401, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
for (const q of ["?owner=Ali'%20OR%201=1--", '?owner=%3Cscript%3Ealert(1)%3C/script%3E', '?owner=' + 'A'.repeat(5000), '?owner=Bob', '?owner=all', '?owner=%00', '?owner[]=Ali&owner[]=Mehak', '?owner=Ali&owner=Mehak']) {
  r = await A(q); ok('odd owner "' + q.slice(0, 32) + '" gives 200 or 400, never 500', r.s === 200 || r.s === 400, r.s);
  if (r.s === 200) ok('  ...and echoes only a known owner', ['All', 'Tabish', 'Ali', 'Mehak'].includes(r.j.owner), r.j.owner);
}
r = await A('?owner=Bob'); ok('unknown owner is refused with 400', r.s === 400, r.s);
r = await A('?owner='); ok('empty owner means everyone', r.s === 200 && r.j.owner === 'All', r.s);
for (const m of ['POST', 'PATCH', 'DELETE', 'PUT']) {
  r = await call(tab, m, '/analytics', {}); ok(m + ' on /analytics is 404, not a write', r.s === 404 || r.s === 405, r.s);
}
r = await call(tab, 'POST', '/analytics', {}, { 'x-uns': null }); ok('write without x-uns header is 403', r.s === 403, r.s);
r = await call(tab, 'POST', '/analytics', {}, { origin: 'https://evil.example' }); ok('write from a foreign origin is 403', r.s === 403, r.s);
r = await call(tab, 'GET', '/analytics/extra'); ok('extra path is 404', r.s === 404, r.s);

// injected text never comes back: the answer holds numbers only, no names, notes or emails
const evil = '<img src=x onerror=alert(1)>EVIL';
await call(tab, 'POST', '/leads', { name: evil + Date.now(), company: evil, owner: 'Ali', stage: 'sent', why_fit: evil });
await call(tab, 'POST', '/tasks', { title: evil + Date.now(), owner: 'Ali' });
r = await call(tab, 'GET', '/analytics');
const text = JSON.stringify(r.j);
ok('stored HTML and names never appear in the analytics answer', !/EVIL|<img|script/i.test(text), text.slice(0, 200));
ok('no emails, hashes or notes leak', !/@|hash|password|notes|email/i.test(text.replace(/"no_date"/g, '')), text.slice(0, 200));
ok('answer is JSON with nosniff', /application\/json/.test(r.h.get('content-type')) && r.h.get('x-content-type-options') === 'nosniff');
ok('answer stays small', text.length < 6000, text.length);

// replays and doubles: 25 at once, all answer the same way
const many = await Promise.all(Array.from({ length: 25 }, () => A('?owner=Ali')));
ok('25 requests at once all answer 200 with the same totals', many.every(x => x.s === 200 && x.j.leads.total === many[0].j.leads.total), many.map(x => x.s));

// cleanup what this file made (events are removable; leads and tasks stay, like any real data)
await call(tab, 'DELETE', '/calendar/' + ev1);
done('analytics API');
