// 1.9.5: Comments with set times. The plan on a post, the 5-minute reminder run, Done and Pinned ticks, and the client door.
// The reminder run is started through wrangler's test address (/__scheduled), like the real cron.
import { ok, done, login, call, sql, sqlRows, B } from '../helpers.mjs';

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const TICK = B + '/__scheduled?cron=' + encodeURIComponent('*/5 * * * *');
const tick = async () => (await fetch(TICK).catch(() => fetch(TICK))).status;
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const plan = (pid) => sqlRows("SELECT id, n, text, after_min, pin, reminded_at, nudged_at, done_at, done_by, pinned_at FROM post_comment_plan WHERE post_id = '" + pid + "' ORDER BY n");
const inboxFor = (pid) => sqlRows("SELECT text FROM inbox_items WHERE kind = 'comment' AND post_id = '" + pid + "'");
const put = (cookie, pid, comments, extra) => call(cookie, 'PUT', '/posts/' + pid + '/comment-plan', comments === undefined ? undefined : { comments }, extra);
// The database checks run as separate processes and can take a few seconds, so a kept-alive connection may be dropped meanwhile. Retry once then.
const again = async (f) => { try { return await f(); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return f(); throw e; } };
const tickDone = (cookie, pid, cid, body = {}) => again(() => call(cookie, 'POST', '/posts/' + pid + '/comment-plan/' + cid + '/done', body));

const client = async (name) => (await call(tab, 'POST', '/clients', { name: name + ' ' + run, owner: 'Tabish' })).j.id;
const cA = await client('Comments client'), cB = await client('Other client');
const mk = async (extra) => (await call(tab, 'POST', '/posts', { title: 'Cm ' + run, body: 'Post body', client_id: cA, ...extra })).j.id;
async function goLive(pid, minutesAgo = 0) {
  await call(tab, 'PATCH', '/posts/' + pid, { status: 'review' });
  await call(tab, 'POST', '/posts/' + pid + '/approve', { note: 'said yes on the call' });
  await call(tab, 'PATCH', '/posts/' + pid, { status: 'published', url: 'https://www.linkedin.com/feed/update/urn:li:share:' + (7000 + Math.floor(Math.random() * 1e6)) + '/' });
  if (minutesAgo) sql("UPDATE posts SET published_at = '" + iso(minutesAgo * 60000) + "' WHERE id = '" + pid + "'");
}

// ---- the plan
let p = await mk({ first_comment: 'First! (old box)' });
let r = await call(tab, 'GET', '/posts/' + p);
ok('the old first comment box becomes comment 1, 2 minutes after live', r.s === 200 && r.j.comment_plan.length === 1 && r.j.comment_plan[0].text === 'First! (old box)' && r.j.comment_plan[0].after_min === 2, r.j && r.j.comment_plan);
r = await put(tab, p, [{ text: 'First <b>bold</b> @everyone', after_min: 2 }, { text: 'Second', after_min: 60, pin: true }, { text: 'Third', after_min: 0 }]);
ok('a plan of three, one pinned, saves', r.s === 200, r.j);
let rows = plan(p);
ok('it is kept in order, text exactly as typed', rows.length === 3 && rows[0].text === 'First <b>bold</b> @everyone' && rows[1].pin === 1 && rows[2].after_min === 0, rows);
ok('comment 1 also feeds the old first comment field', sqlRows("SELECT first_comment FROM posts WHERE id = '" + p + "'")[0].first_comment === 'First <b>bold</b> @everyone');
r = await call(tab, 'PATCH', '/posts/' + p, { first_comment: 'Changed in the old box' });
ok('changing the old box changes comment 1, the rest stay', plan(p)[0].text === 'Changed in the old box' && plan(p).length === 3, plan(p));
for (const [bad, why] of [[new Array(6).fill({ text: 'a', after_min: 1 }), 'six'], [[{ text: 'x'.repeat(1251), after_min: 1 }], 'too long'], [[{ text: 'a', after_min: -1 }], 'minus'], [[{ text: 'a', after_min: '5' }], 'text minutes'],
  [[{ text: 'a', after_min: 1, pin: true }, { text: 'b', after_min: 1, pin: true }], 'two pins'], [[{ text: '', after_min: 1 }], 'empty'], ['nope', 'not a list']]) {
  r = await put(tab, p, bad); ok('refused: ' + why, r.s === 400, r.s);
}
r = await call(tab, 'PUT', '/posts/' + p + '/comment-plan', undefined, {}, '{"comments":'); ok('broken JSON is 400', r.s === 400, r.s);
r = await call(tab, 'PUT', '/posts/' + p + '/comment-plan', undefined, {}, 'x'.repeat(150000)); ok('a 150 KB body is 413', r.s === 413, r.s);
ok('none of the refused plans changed anything', plan(p).length === 3);
r = await put(tab, 'p_nothere', [{ text: 'a', after_min: 1 }]); ok('an unknown post is 404', r.s === 404, r.s);

// ---- who may change it
r = await put('', p, []); ok('signed out is 401', r.s === 401, r.s);
r = await put(con, p, []); ok('a contractor is refused', r.s === 403, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await put('', p, [], { authorization: 'Bearer ' + tk }); ok('a Claude token is refused', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await put(tab, p, [], { 'x-uns': null }); ok('no x-uns header is refused', r.s === 403, r.s);
r = await put(tab, p, [], { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
ok('still three comments', plan(p).length === 3);

// ---- frozen once sent, approved or live
await call(tab, 'PATCH', '/posts/' + p, { status: 'review' });
r = await put(tab, p, [{ text: 'Sneaky', after_min: 1 }]); ok('frozen while it waits for approval', r.s === 409 && /frozen/.test(r.j.error), r.j);
r = await call(tab, 'POST', '/posts/' + p + '/link', {});
const lk = await call('', 'GET', '/review/' + r.j.url.split('/').pop());
ok('the approval link shows the planned comments, text and timing only', lk.s === 200 && lk.j.comment_plan.length === 3 && lk.j.comment_plan[1].pin === true && !('id' in lk.j.comment_plan[0]) && !('done_by' in lk.j.comment_plan[0]), lk.j && lk.j.comment_plan);
r = await call(tab, 'PATCH', '/posts/' + p, { first_comment: 'Sneaky through the old box' }); ok('the old box cannot change it then either', r.s === 409 || plan(p)[0].text !== 'Sneaky through the old box', r.s);
await call(tab, 'POST', '/posts/' + p + '/approve', { note: 'said yes' });
r = await put(tab, p, []); ok('frozen once approved', r.s === 409, r.s);

// ---- the reminder run
await call(tab, 'PATCH', '/posts/' + p, { status: 'published', url: 'https://www.linkedin.com/feed/update/urn:li:share:99887766/' });
sql("UPDATE posts SET published_at = '" + iso(3 * 60000) + "' WHERE id = '" + p + "'");   // live 3 minutes ago
ok('the reminder run answers', (await tick()) === 200);
rows = plan(p);
ok('due comments (0 and 2 minutes) are reminded, the 60 minute one waits', rows[0].reminded_at && rows[2].reminded_at && !rows[1].reminded_at, rows);
let ib = inboxFor(p);
ok('one Inbox line per due comment, with the text and whose door it is on', ib.length === 2 && ib.some((i) => i.text.includes('Changed in the old box')) && ib.every((i) => i.text.includes('client door')), ib);
await tick(); await Promise.all([tick(), tick()]);
ok('more runs, even at the same moment, send nothing twice', inboxFor(p).length === 2, inboxFor(p).length);
r = await call(tab, 'GET', '/posts/' + p);
ok('the post editor shows Due and Waiting', r.j.comment_plan.map((c) => c.state).join() === 'due,waiting,due', r.j.comment_plan.map((c) => c.state));
r = await put(tab, p, []); ok('frozen once live', r.s === 409, r.s);

// ---- not live: nothing is sent
const q = await mk({ first_comment: 'Never live' });
await tick();
ok('a post that is not live gets no reminder', plan(q)[0].reminded_at === null && inboxFor(q).length === 0, plan(q));

// ---- ticks by a founder
rows = plan(p);
r = await tickDone(tab, p, rows[0].id); ok('a founder ticks Done', r.s === 200 && plan(p)[0].done_at && plan(p)[0].done_by === 'Tabish', plan(p)[0]);
r = await tickDone(tab, p, rows[0].id); ok('ticking twice is fine and changes nothing', r.s === 200, r.s);
r = await tickDone(tab, p, rows[1].id); ok('a comment not due yet cannot be ticked', r.s === 409, r.s);
r = await tickDone(tab, q, rows[2].id); ok("another post's comment through this post is 404", r.s === 404, r.s);
r = await tickDone(con, p, rows[2].id); ok('a contractor cannot tick', r.s === 403, r.s);

// ---- nudge after 30 minutes
sql("UPDATE post_comment_plan SET reminded_at = '" + iso(40 * 60000) + "' WHERE id = '" + rows[2].id + "'");
sql("UPDATE posts SET published_at = '" + iso(45 * 60000) + "' WHERE id = '" + p + "'");
await tick();
ib = inboxFor(p);
ok('an open comment is nudged once after 30 minutes, the done one is not', ib.length === 3 && ib.filter((i) => /still not done/.test(i.text)).length === 1, ib);
await tick(); ok('and only once', inboxFor(p).length === 3);

// ---- the client door
const door = async (cid) => (await call(tab, 'POST', '/clients/' + cid + '/door')).j.url.split('#')[1];
const tA = await door(cA), tB = await door(cB);
const dcall = (token, method, path, body, extra = {}) => again(() => dcall1(token, method, path, body, extra));
const dcall1 = async (token, method, path, body, extra = {}) => {
  const h = { 'content-type': 'application/json', 'x-uns': '1', 'x-door': token, ...extra };
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  const res = await fetch(B + '/app/api/door' + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await res.json(); } catch { /* none */ }
  return { s: res.status, j };
};
r = await dcall(tA, 'GET', '');
const due = (r.j && r.j.comments_due) || [];
ok('her door lists the comments due now, with the text and the post', due.length === 1 && due[0].id === rows[2].id && due[0].text === 'Third' && /^PO-/.test(due[0].ref), due);
r = await dcall(tB, 'GET', ''); ok("another client's door shows none of them", r.s === 200 && (r.j.comments_due || []).length === 0, r.j && r.j.comments_due);
r = await dcall(tA, 'GET', '/posts/' + p);
ok('her post view lists the whole comment plan with each state', r.s === 200 && r.j.comment_plan.length === 3 && r.j.comment_plan[1].pin === true, r.j && r.j.comment_plan);
r = await dcall(tB, 'POST', '/comments/' + rows[2].id + '/done', {}); ok("another client's door cannot tick it", r.s === 404, r.s);
r = await dcall('cd_' + 'a'.repeat(64), 'POST', '/comments/' + rows[2].id + '/done', {}); ok('a made-up door code cannot tick it', r.s === 404, r.s);
r = await dcall(tA, 'POST', '/comments/' + rows[2].id + '/done', {}, { 'x-uns': null }); ok('no x-uns header is refused', r.s === 403, r.s);
r = await dcall(tA, 'POST', '/comments/' + rows[1].id + '/done', {}); ok('she cannot tick one that is not due yet', r.s === 409, r.s);
r = await dcall(tA, 'POST', '/comments/' + rows[2].id + '/done', { text: 'Rewritten by the door', pinned: true });
ok('she ticks Done on her door', r.s === 200 && plan(p)[2].done_at && /door/.test(plan(p)[2].done_by), plan(p)[2]);
ok('her tick never changes the text, and a pin tick on an unpinned comment is ignored', plan(p)[2].text === 'Third' && !plan(p)[2].pinned_at, plan(p)[2]);
r = await dcall(tA, 'POST', '/comments/' + rows[2].id + '/done', {}); ok('a repeated tick is fine', r.s === 200, r.s);

// ---- the pinned one
sql("UPDATE posts SET published_at = '" + iso(70 * 60000) + "' WHERE id = '" + p + "'");
sql("UPDATE post_comment_plan SET reminded_at = NULL, nudged_at = NULL WHERE id = '" + rows[1].id + "'");
await tick();
ok('the pinned comment reminder says to pin it', inboxFor(p).some((i) => i.text.includes('Second') && /pin it/i.test(i.text)), inboxFor(p));
r = await dcall(tA, 'POST', '/comments/' + rows[1].id + '/done', {});
r = await dcall(tA, 'GET', '');
ok('done but not pinned: still on her door, asking to pin', (r.j.comments_due || []).some((c) => c.id === rows[1].id && c.needs_pin === true), r.j.comments_due);
r = await dcall(tA, 'POST', '/comments/' + rows[1].id + '/done', { pinned: true });
ok('pinned: off her list', r.s === 200 && plan(p)[1].pinned_at && !((await dcall(tA, 'GET', '')).j.comments_due || []).length);
r = await call(tab, 'GET', '/posts/' + p);
ok('the post editor shows all done', r.j.comment_plan.every((c) => c.state === 'done'), r.j.comment_plan.map((c) => c.state));
done('comment plan');
