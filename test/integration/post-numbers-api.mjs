// 1.9.7: log a past post, numbers typed or read from LinkedIn's export file, the 24 hour reminder, posts on the calendar.
import { readFileSync } from 'node:fs';
import { ok, done, login, call, sql, sqlRows, B } from '../helpers.mjs';

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const file = readFileSync(new URL('../fixtures/li-export-sample.xlsx', import.meta.url)).toString('base64');
const TICK = B + '/__scheduled?cron=' + encodeURIComponent('*/5 * * * *');
const tick = async () => (await fetch(TICK).catch(() => fetch(TICK))).status;
const again = async (f) => { try { return await f(); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return f(); throw e; } };
const rnd = () => String(7300000000000000000 + Math.floor(Math.random() * 1e15));
const li = (n) => 'https://www.linkedin.com/feed/update/urn:li:activity:' + n + '/';
const statRow = (pid) => sqlRows("SELECT * FROM post_stats WHERE post_id = '" + pid + "'")[0];
const cid = (await call(tab, 'POST', '/clients', { name: 'Numbers client ' + run, owner: 'Ali' })).j.id;

// ---- log a past post
const n1 = rnd();
let r = await call(tab, 'POST', '/posts/log', { for_founder: 'Tabish', url: li(n1), date: '2026-11-20', time: '20:15', tz: 'Asia/Karachi', title: '<img src=x onerror=alert(1)>', body: 'What I said' });
ok('a past own post is logged', r.s === 200 && r.j.id, r.j);
const p1 = r.j.id;
let row = sqlRows("SELECT status, published_at, scheduled_date, post_time, title, url, for_founder, numbers_nudged_at FROM posts WHERE id = '" + p1 + "'")[0];
ok('it is Published at 20:15 Pakistan time', row.status === 'published' && row.published_at === '2026-11-20T15:15:00.000Z' && row.scheduled_date === '2026-11-20' && row.post_time === '20:15', row);
ok('the title is kept as plain text', row.title === '<img src=x onerror=alert(1)>');
ok('a logged post never sends a 24 hour reminder', !!row.numbers_nudged_at, row);
r = await call(tab, 'POST', '/posts/log', { for_founder: 'Ali', url: 'https://www.linkedin.com/posts/someone-else_x-activity-' + n1 + '-AbCd', date: '2026-11-20' });
ok('the same LinkedIn post cannot be logged twice', r.s === 409 && r.j.post_id === p1, r.j);
r = await call(tab, 'POST', '/posts/log', { client_id: cid, url: li(rnd()), date: '2026-11-21' });
ok('a past client post is logged too, no approval needed', r.s === 200 && sqlRows("SELECT status FROM posts WHERE id = '" + r.j.id + "'")[0].status === 'published', r.j);
for (const [b, why] of [[{ for_founder: 'Tabish', url: 'https://evil.example/x', date: '2026-11-20' }, 'not a LinkedIn link'], [{ for_founder: 'Tabish', url: 'https://www.linkedin.com/in/someone', date: '2026-11-20' }, 'a profile, not a post'],
  [{ url: li(rnd()), date: '2026-11-20' }, 'nobody owns it'], [{ for_founder: 'Tabish', client_id: cid, url: li(rnd()), date: '2026-11-20' }, 'two owners'], [{ for_founder: 'Nobody', url: li(rnd()), date: '2026-11-20' }, 'unknown founder'],
  [{ for_founder: 'Tabish', url: li(rnd()), date: '2099-01-01' }, 'a date in the future'], [{ for_founder: 'Tabish', url: li(rnd()), date: '2026-02-30' }, 'no such day'], [{ for_founder: 'Tabish', url: li(rnd()), date: '2026-11-20', time: '25:00' }, 'bad time'],
  [{ client_id: 'cl_not_real', url: li(rnd()), date: '2026-11-20' }, 'a client that does not exist']]) {
  r = await call(tab, 'POST', '/posts/log', b); ok('log refused: ' + why, r.s === 400 || r.s === 404, [r.s, r.j]);
}

r = await call(tab, 'POST', '/posts/log', { for_founder: 'Tabish', url: li(rnd()), date: '2026-11-20', title: 'x'.repeat(5000) });
ok('a huge title is cut to 160 characters', r.s === 200 && sqlRows("SELECT length(title) AS n FROM posts WHERE id = '" + r.j.id + "'")[0].n === 160, r.j);

// ---- numbers from the export file
r = await call(tab, 'POST', '/posts/log-file', { file, for_founder: 'Mehak' });
ok('a post is logged straight from the export file', r.s === 200 && r.j.id, r.j);
const pf = r.j.id;
row = sqlRows("SELECT status, published_at, scheduled_date, post_time, url FROM posts WHERE id = '" + pf + "'")[0];
ok('with the link, date and time from the file', row.status === 'published' && /7400000000000000001/.test(row.url) && row.scheduled_date === '2026-11-20' && row.post_time === '20:15', row);
let st = statRow(pf);
ok('and every number from the file', st && st.impressions === 1234 && st.members_reached === 567 && st.reactions === 45 && st.comments === 12 && st.reposts === 3 && st.saves === 2 && st.sends === 1 && st.video_views === 89 && st.watch_seconds === 3725 && st.profile_views === 5 && st.followers_gained === 1 && st.link_clicks === 3 && st.source === 'file', st);
ok('who saw it is kept', JSON.parse(st.viewers)[0].value === 'Karachi', st.viewers);
r = await call(tab, 'POST', '/posts/log-file', { file, for_founder: 'Mehak' });
ok('the same file cannot log the post twice', r.s === 409 && r.j.post_id === pf, r.j);
r = await call(tab, 'POST', '/posts/' + pf + '/stats/file', { file });
ok('the file can be read again on its own post (numbers refresh)', r.s === 200 && r.j.numbers.impressions === 1234, r.j);
r = await call(tab, 'POST', '/posts/' + p1 + '/stats/file', { file });
ok('a file for a different post is refused', r.s === 409 && /different post/i.test(r.j.error) && !statRow(p1), r.j);
const draft = (await call(tab, 'POST', '/posts', { title: 'Not live ' + run, body: 'x', for_founder: 'Tabish' })).j.id;
r = await call(tab, 'POST', '/posts/' + draft + '/stats/file', { file });
ok('a post that is not live cannot take numbers', r.s === 409, r.j);
for (const [f, why] of [['', 'empty'], ['bm90IGEgemlw', 'not a zip'], ['@@@', 'not base64'], [12, 'a number'], [['a'], 'a list'], ['A'.repeat(90000), 'too big']]) {
  r = await call(tab, 'POST', '/posts/' + pf + '/stats/file', { file: f }); ok('file refused: ' + why, r.s === 400 || r.s === 413, [r.s, r.j]);
}
r = await call(tab, 'POST', '/posts/log-file', { file: 'bm90IGEgemlw', for_founder: 'Tabish' });
ok('a bad file logs nothing', r.s === 400, r.j);

// ---- typed numbers, one gate
r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', { impressions: 900, reactions: 30, comments: 8, reposts: 1, saves: 4 });
ok('numbers can be typed by hand, saves included', r.s === 200 && statRow(p1).saves === 4 && statRow(p1).source === 'typed', r.j);
r = await call(tab, 'PUT', '/posts/' + pf + '/stats', { impressions: 1300 });
st = statRow(pf);
ok('typing over a file keeps the file-only numbers', st.impressions === 1300 && st.members_reached === 567 && st.watch_seconds === 3725, st);
r = await call(tab, 'GET', '/posts/' + pf);
ok('the post shows its numbers and who saw it', r.s === 200 && r.j.numbers && r.j.numbers.impressions === 1300 && r.j.numbers.members_reached === 567 && r.j.numbers.viewers.length > 5, r.j && r.j.numbers);

// ---- who may do it
for (const [label, ck, extra] of [['signed out', '', {}], ['a contractor', con, {}], ['no x-uns header', tab, { 'x-uns': null }], ['a foreign origin', tab, { origin: 'https://evil.example' }]]) {
  const a = await call(ck, 'POST', '/posts/log', { for_founder: 'Tabish', url: li(rnd()), date: '2026-11-20' }, extra);
  const b = await call(ck, 'POST', '/posts/' + pf + '/stats/file', { file }, extra);
  const c = await call(ck, 'POST', '/posts/log-file', { file, for_founder: 'Tabish' }, extra);
  ok(label + ' is refused everywhere', [a.s, b.s, c.s].every((s) => s === 401 || s === 403), [a.s, b.s, c.s]);
}
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/posts/log', { for_founder: 'Tabish', url: li(rnd()), date: '2026-11-20' }, { authorization: 'Bearer ' + tk });
ok('a Claude token cannot log posts', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
const n2 = rnd();
const [d1, d2] = await Promise.all([1, 2].map(() => call(tab, 'POST', '/posts/log', { for_founder: 'Ali', url: li(n2), date: '2026-11-22' })));
ok('a double press logs the post once', sqlRows("SELECT COUNT(*) AS n FROM posts WHERE url = '" + li(n2) + "'")[0].n === 1, [d1.s, d2.s]);

// ---- the calendar shows everyone's posts, past ones too
r = await call(tab, 'GET', '/calendar?from=2026-11-16&to=2026-11-22');
const items = (r.j && r.j.items || []).filter((i) => i.kind === 'post');
const mine = items.find((i) => i.ref === p1), meh = items.find((i) => i.ref === pf);
ok('logged posts show on their day with whose they are', mine && mine.date === '2026-11-20' && mine.owner === 'Tabish' && mine.time === '20:15' && meh && meh.owner === 'Mehak', items.slice(0, 5));

// ---- the 24 hour reminder
const mkLive = async (hoursAgo) => {
  const id = (await call(tab, 'POST', '/posts', { title: 'Nudge ' + run, body: 'x', for_founder: 'Tabish' })).j.id;
  await call(tab, 'PATCH', '/posts/' + id, { status: 'published', url: li(rnd()) });
  sql("UPDATE posts SET published_at = '" + new Date(Date.now() - hoursAgo * 3600000).toISOString() + "' WHERE id = '" + id + "'");
  return id;
};
const old = await mkLive(25), fresh = await mkLive(2), done1 = await mkLive(30);
await call(tab, 'PUT', '/posts/' + done1 + '/stats', { impressions: 10 });
ok('the reminder run answers', (await again(tick)) === 200);
const notes = (pid) => sqlRows("SELECT COUNT(*) AS n FROM inbox_items WHERE post_id = '" + pid + "' AND text LIKE '%numbers%'")[0].n;
ok('a post live for 25 hours with no numbers gets one reminder', notes(old) === 1, notes(old));
ok('a post live for 2 hours gets none yet', notes(fresh) === 0);
ok('a post that has numbers gets none', notes(done1) === 0);
await again(tick); await Promise.all([again(tick), again(tick)]);
ok('more runs never remind twice', notes(old) === 1, notes(old));

done('post numbers');
