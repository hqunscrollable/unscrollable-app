// 1.9.16: our own scheduled posts (Tabish, Ali, Mehak) go out on the founder's own LinkedIn by themselves at their time, with no approval.
// Runs against the fake LinkedIn that test/run.mjs starts. The timer is triggered through the dev server's test route.
import { ok, done, login, call as call0, sql, sqlRows, B } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };
const LI = process.env.UNS_FAKE_LI;
if (!LI) { console.log('FAIL own-autopost-api needs the fake LinkedIn (run through npm test)'); process.exit(1); }
const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie, con = (await login('contractor1')).cookie;
const TICK = B + '/__scheduled?cron=' + encodeURIComponent('*/5 * * * *');
const tick = async () => { try { return (await fetch(TICK)).status; } catch { return (await fetch(TICK)).status; } };
const pick = (res, name) => (res.headers.getSetCookie ? res.headers.getSetCookie() : []).map((c) => c.split(';')[0]).find((c) => c.startsWith(name + '=') && c.length > name.length + 1) || '';
async function connectMe(cookie, sub) {
  const x = await fetch(B + '/app/api/linkedin/me/connect', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', cookie }, body: '{}' });
  const j = await x.json(), lis = pick(x, 'uns_lis'), u = new URL(j.url); u.searchParams.set('sub', sub); u.searchParams.set('name', 'Own ' + sub);
  const cb = (await fetch(u, { redirect: 'manual' })).headers.get('location');
  return (await fetch(cb, { redirect: 'manual', headers: { cookie: [cookie, lis].filter(Boolean).join('; ') } })).status;
}
const SUB = 'ownauto' + run;
ok('Tabish connects his own LinkedIn', (await connectMe(tab, SUB)) === 302);
const fakePosts = async () => (await (await fetch(LI + '/_posts?sub=' + SUB)).json()).posts;
const row = (p) => sqlRows("SELECT status, url, auto_tries, scheduled_date, post_time, updated_at FROM posts WHERE id = '" + p + "'")[0];
const hhmm = (ms) => new Date(ms).toISOString().slice(11, 16), dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
// An own post set up properly: scheduled for a time that is a few minutes ago. We write the row's "last changed" stamp back to before that time,
// the way it would be if the founder had scheduled it yesterday.
async function own(who, ms, extra = {}) {
  const r = await call(who === 'Ali' ? ali : tab, 'POST', '/posts', { title: 'Own auto ' + run, body: 'Own post ' + Math.random(), for_founder: who, tz: 'UTC', scheduled_date: dayOf(ms), post_time: hhmm(ms), ...extra });
  const p = r.j.id; const s = await call(who === 'Ali' ? ali : tab, 'PATCH', '/posts/' + p, { status: 'scheduled' });
  if (s.s !== 200) throw new Error('could not schedule: ' + JSON.stringify(s.j));
  sql("UPDATE posts SET updated_at = '" + new Date(ms - 86400000).toISOString() + "' WHERE id = '" + p + "'");
  return p;
}
const before = (await fakePosts()).length;

// ---- the happy path
const due = await own('Tabish', Date.now() - 10 * 60000);
const later = await own('Tabish', Date.now() + 3 * 3600000);
const noLinkedIn = await own('Ali', Date.now() - 10 * 60000);                       // Ali has not connected LinkedIn
const draft = (await call(tab, 'POST', '/posts', { title: 'Own draft ' + run, body: 'Still a draft', for_founder: 'Tabish', tz: 'UTC', scheduled_date: dayOf(Date.now() - 600000), post_time: hhmm(Date.now() - 600000) })).j.id;
const afterTime = await own('Tabish', Date.now() - 10 * 60000);                      // scheduled AFTER its time: a person decides
sql("UPDATE posts SET updated_at = '" + new Date(Date.now() - 2 * 60000).toISOString() + "' WHERE id = '" + afterTime + "'");
const noTime = (await call(tab, 'POST', '/posts', { title: 'Own no time ' + run, body: 'No time set', for_founder: 'Tabish', tz: 'UTC', scheduled_date: dayOf(Date.now()) })).j.id;
await call(tab, 'PATCH', '/posts/' + noTime, { status: 'scheduled' }).catch(() => {});
const tooLate = await own('Tabish', Date.now() - 30 * 3600000);                      // more than a day late: never by surprise

ok('the timer runs', (await tick()) === 200);
let x = row(due);
ok('an own scheduled post whose time has come goes out on its own LinkedIn', x.status === 'published' && /linkedin\.com/.test(x.url), x);
ok('exactly one post reached Tabish\'s LinkedIn', (await fakePosts()).length === before + 1, [before, (await fakePosts()).length]);
ok('one for later today waits', row(later).status === 'scheduled', row(later));
ok('a draft is never posted', row(draft).status === 'draft', row(draft));
ok('one scheduled after its time waits for a person', row(afterTime).status === 'scheduled' && row(afterTime).auto_tries >= 3, row(afterTime));
ok('one more than a day late is not posted by surprise', row(tooLate).status === 'scheduled' && row(tooLate).auto_tries >= 3, row(tooLate));
ok('one without a time waits', row(noTime).status !== 'published', row(noTime));
ok('Ali has no LinkedIn: it stays scheduled and says why, once per try', row(noLinkedIn).status === 'scheduled' && row(noLinkedIn).auto_tries === 1, row(noLinkedIn));
const notes = (p) => sqlRows("SELECT text FROM inbox_items WHERE post_id = '" + p + "'").map((n) => n.text);
ok('we hear that Tabish\'s post went out by itself', notes(due).some((t) => /went out/.test(t) && /Tabish/.test(t)), notes(due));
ok('we hear that Ali\'s could not go out, with the reason', notes(noLinkedIn).some((t) => /could not go out by itself/.test(t)), notes(noLinkedIn));
ok('we hear that the day-late one did not go out', notes(tooLate).some((t) => /missed its time/.test(t)), notes(tooLate));
ok('we hear once that the one scheduled after its time did not go out', notes(afterTime).filter((t) => /scheduled after its own time/.test(t)).length === 1, notes(afterTime));

// ---- once, whatever the timer does
await tick(); await Promise.all([tick(), tick(), tick()]);
ok('it went to LinkedIn once, whatever the timer does', (await fakePosts()).length === before + 1, [before, (await fakePosts()).length]);
ok('Ali\'s failed tries stop at three', row(noLinkedIn).auto_tries === 3 && row(noLinkedIn).status === 'scheduled', row(noLinkedIn));

// ---- the other doors are unchanged
const cl = (await call(tab, 'POST', '/clients', { name: 'Own auto client ' + run, owner: 'Tabish' })).j.id;
const cp = (await call(tab, 'POST', '/posts', { title: 'Client post ' + run, body: 'Client', client_id: cl, tz: 'UTC', scheduled_date: dayOf(Date.now() - 600000), post_time: hhmm(Date.now() - 600000) })).j.id;
await call(tab, 'PATCH', '/posts/' + cp, { status: 'review' }); await tick();
ok('a client post still waits for her approval and her LinkedIn', row(cp).status === 'review', row(cp));
let r = await call(con, 'PATCH', '/posts/' + later, { status: 'draft' }); ok('a contractor still cannot touch posts', r.s === 401 || r.s === 403, r.s);
r = await call(tab, 'PATCH', '/posts/' + later, { status: 'draft' }); ok('moving a scheduled own post back to draft stops it', r.s === 200 && row(later).status === 'draft', r.j);

done('own posts going out by themselves');
