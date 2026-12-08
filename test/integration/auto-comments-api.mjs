// 1.9.17: planned comments are posted by the app itself when LinkedIn lets it, and fall back to the reminder when not.
// Runs against the fake LinkedIn (test/run.mjs). The timer is triggered through the dev server's test route.
import { ok, done, login, call as call0, sql, sqlRows, B } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };
const LI = process.env.UNS_FAKE_LI;
if (!LI) { console.log('FAIL auto-comments-api needs the fake LinkedIn (run through npm test)'); process.exit(1); }
const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie;
const TICK = B + '/__scheduled?cron=' + encodeURIComponent('*/5 * * * *');
const tick = async () => { try { return (await fetch(TICK)).status; } catch { return (await fetch(TICK)).status; } };
const pick = (res, name) => (res.headers.getSetCookie ? res.headers.getSetCookie() : []).map((c) => c.split(';')[0]).find((c) => c.startsWith(name + '=') && c.length > name.length + 1) || '';
async function connect(path, sub) {
  const x = await fetch(B + '/app/api' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', cookie: tab }, body: '{}' });
  const j = await x.json(), lis = pick(x, 'uns_lis'), u = new URL(j.url); u.searchParams.set('sub', sub); u.searchParams.set('name', 'Cm ' + sub);
  const cb = (await fetch(u, { redirect: 'manual' })).headers.get('location');
  return (await fetch(cb, { redirect: 'manual', headers: { cookie: [tab, lis].filter(Boolean).join('; ') } })).status;
}
const fakeComments = async (sub) => (await (await fetch(LI + '/_comments?sub=' + sub)).json()).comments;
const plan = (p) => sqlRows("SELECT n, done_at, done_by, reminded_at FROM post_comment_plan WHERE post_id = '" + p + "' ORDER BY n");
const notes = (p) => sqlRows("SELECT text FROM inbox_items WHERE post_id = '" + p + "' ORDER BY created_at").map((n) => n.text);

// a client whose LinkedIn takes comments, and a post that went out through Publish now
const mkClient = async (label) => (await call(tab, 'POST', '/clients', { name: 'Cm ' + label + ' ' + run, owner: 'Tabish' })).j.id;
async function livePost(cid, sub, comments, auto = true) {
  ok('LinkedIn connects for ' + sub, (await connect('/linkedin/clients/' + cid + '/connect', sub)) === 302);
  const p = (await call(tab, 'POST', '/posts', { title: 'Cm ' + run, body: 'Post for comments ' + Math.random(), client_id: cid })).j.id;
  if (comments) { const r = await call(tab, 'PUT', '/posts/' + p + '/comment-plan', { comments, auto }); if (r.s !== 200) throw new Error('plan: ' + JSON.stringify(r.j)); }
  await call(tab, 'PATCH', '/posts/' + p, { status: 'review' });
  await call(tab, 'POST', '/posts/' + p + '/approve', { note: 'said yes on the call' });
  const r = await call(tab, 'POST', '/posts/' + p + '/publish', {});
  if (r.s !== 200) throw new Error('publish: ' + JSON.stringify(r.j));
  return p;
}

// ---- 1. the happy path: due comments are posted by the app, once
const S1 = 'cmok' + run, c1 = await mkClient('ok');
const p1 = await livePost(c1, S1, [{ text: 'First comment, posted by itself', after_min: 0 }, { text: 'Pinned one <b>x</b> & more', after_min: 0, pin: true }, { text: 'Much later', after_min: 600 }]);
ok('the timer runs', (await tick()) === 200);
let got = await fakeComments(S1);
ok('the two due comments reached LinkedIn, the later one did not', got.length === 2 && got.some((g) => g.text === 'First comment, posted by itself') && got.some((g) => g.text === 'Pinned one <b>x</b> & more'), got.map((g) => g.text));
ok('each went on the client\'s own post, as the client', got.every((g) => /^urn:li:share:\d+$/.test(g.post)), got);
let pl = plan(p1);
ok('they are ticked done, by the app', pl[0].done_by === 'auto' && pl[1].done_by === 'auto' && pl[0].done_at && pl[2].done_at === null, pl);
ok('we hear it, and the pinned one says to pin it by hand', notes(p1).some((t) => /posted by itself/.test(t) && /comment 1/.test(t)) && notes(p1).some((t) => /comment 2/.test(t) && /pin/i.test(t)), notes(p1));
await tick(); await Promise.all([tick(), tick(), tick()]);
ok('whatever the timer does, each comment goes once', (await fakeComments(S1)).length === 2, (await fakeComments(S1)).length);
ok('the later comment still waits for its time', plan(p1)[2].done_at === null, plan(p1)[2]);

// ---- 2. LinkedIn says no (no permission): the reminder goes out instead, and the app does not keep trying
const S2 = 'cmcommentblocked' + run, c2 = await mkClient('blocked');
const p2 = await livePost(c2, S2, [{ text: 'Blocked one', after_min: 0 }, { text: 'Second blocked', after_min: 0 }]);
await tick();
ok('nothing was posted', (await fakeComments(S2)).length === 0);
ok('the comments stay open, so a person does them', plan(p2).every((x) => x.done_at === null), plan(p2));
ok('both comments got the normal reminder', plan(p2).every((x) => x.reminded_at) && notes(p2).filter((t) => /is due now/.test(t)).length === 2, notes(p2));
ok('the app remembers that LinkedIn said no', sqlRows("SELECT last_run_at FROM integrations WHERE key = 'li_comments_blocked'").length === 1);

// 1.9.29.1: LinkedIn's own words are kept, so we know why
const said = 'Not enough permissions to create a comment';
ok('the reminder says what LinkedIn answered, for both comments', notes(p2).filter((t) => t.includes(said) && t.includes('403')).length === 2, notes(p2));
let kept = sqlRows("SELECT last_error FROM integrations WHERE key = 'li_comments_blocked'")[0].last_error;
ok('the answer is kept with the block', kept.includes('403') && kept.includes(said), kept);
let logged = sqlRows("SELECT actor, detail FROM activity_log WHERE action = 'comment_refused' AND entity_id = '" + p2 + "'");
ok('and written in the log once, for the one real try', logged.length === 1 && logged[0].detail.includes(said), logged);

// ---- 3. LinkedIn throttles or refuses one comment: the reminder goes out for that one
const S3 = 'cmcommentfail' + run, c3 = await mkClient('fail');
const p3 = await livePost(c3, S3, [{ text: 'Refused', after_min: 0 }]);
sql("DELETE FROM integrations WHERE key = 'li_comments_blocked'");
await tick();
ok('a refused comment falls back to the reminder', plan(p3)[0].done_at === null && notes(p3).some((t) => /is due now/.test(t)), [plan(p3), notes(p3)]);
ok('a refusal of one comment is not remembered as "LinkedIn blocks comments"', sqlRows("SELECT * FROM integrations WHERE key = 'li_comments_blocked'").length === 0);

ok('a refusal of one comment keeps the words too, without the LinkedIn key', notes(p3).some((t) => t.includes('422') && t.includes('Comment rejected') && t.includes('[hidden]')), notes(p3));
logged = sqlRows("SELECT detail FROM activity_log WHERE action = 'comment_refused' AND entity_id = '" + p3 + "'");
ok('no LinkedIn key in the log either', logged.length === 1 && logged[0].detail.includes('[hidden]') && logged[0].detail.includes('seen with [hidden]'), logged);

// ---- 4. the connection drops after the comment may have gone out: never post twice, tell the person to look first
const S4 = 'cmcommentlost' + run, c4 = await mkClient('drop');
const p4 = await livePost(c4, S4, [{ text: 'Dropped', after_min: 0 }]);
await tick(); await tick();
ok('only one try was made', (await fakeComments(S4)).length === 1, (await fakeComments(S4)).length);
ok('the person is told to check LinkedIn first', notes(p4).some((t) => /check LinkedIn/i.test(t)), notes(p4));

// ---- 5. no automatic comment without a LinkedIn post id or without a connection: the reminder only
const c5 = await mkClient('manual');
const p5 = (await call(tab, 'POST', '/posts', { title: 'Cm manual ' + run, body: 'Marked live by hand', client_id: c5 })).j.id;
await call(tab, 'PUT', '/posts/' + p5 + '/comment-plan', { comments: [{ text: 'Manual', after_min: 0 }] });
await call(tab, 'PATCH', '/posts/' + p5, { status: 'review' }); await call(tab, 'POST', '/posts/' + p5 + '/approve', { note: 'said yes on the call' });
await call(tab, 'PATCH', '/posts/' + p5, { status: 'published', url: 'https://www.linkedin.com/feed/update/urn:li:share:7100000000000000099/' });
await tick();
ok('a post marked live by hand gets the reminder, no automatic comment', plan(p5)[0].done_at === null && notes(p5).some((t) => /is due now/.test(t)), [plan(p5), notes(p5)]);

// ---- 6. our own post goes on the founder's own LinkedIn
const S6 = 'cmown' + run;
ok('Tabish connects his LinkedIn', (await connect('/linkedin/me/connect', S6)) === 302);
const p6 = (await call(tab, 'POST', '/posts', { title: 'Cm own ' + run, body: 'My own post ' + Math.random(), for_founder: 'Tabish' })).j.id;
await call(tab, 'PUT', '/posts/' + p6 + '/comment-plan', { comments: [{ text: 'My own first comment', after_min: 0 }], auto: true });
const pr = await call(tab, 'POST', '/posts/' + p6 + '/publish', {}); ok('his post goes out', pr.s === 200, pr.j);
await tick();
ok('his comment goes on his own LinkedIn', (await fakeComments(S6)).length === 1 && plan(p6)[0].done_by === 'auto', [await fakeComments(S6), plan(p6)]);

// ---- 7. NOT approved for automatic posting: the plan alone is never enough (the rule for every post)
const S7 = 'cmoff' + run, c7 = await mkClient('off');
const p7 = await livePost(c7, S7, [{ text: 'Plan only, not switched on', after_min: 0 }], false);
await tick();
ok('a plan that is not switched on gets the reminder and nothing is posted', (await fakeComments(S7)).length === 0 && plan(p7)[0].done_at === null && notes(p7).some((t) => /is due now/.test(t)), [plan(p7), notes(p7)]);
const p7b = (await call(tab, 'POST', '/posts', { title: 'Cm own off ' + run, body: 'Own post, comments not switched on ' + Math.random(), for_founder: 'Tabish' })).j.id;
await call(tab, 'PUT', '/posts/' + p7b + '/comment-plan', { comments: [{ text: 'Own plan only', after_min: 0 }] });
ok('Tabish post goes out', (await call(tab, 'POST', '/posts/' + p7b + '/publish', {})).s === 200);
await tick();
ok('his comment is not posted by itself either: it is the reminder only', (await fakeComments(S6)).length === 1 && plan(p7b)[0].done_at === null, plan(p7b));

// ---- 8. a client post is switched on but the approval is not of the current draft: the reminder only
const S8 = 'cmstale' + run, c8 = await mkClient('stale');
const p8 = await livePost(c8, S8, [{ text: 'Approved draft was another one', after_min: 600 }]);
sql("UPDATE posts SET approved_version = 0 WHERE id = '" + p8 + "'");
sql("UPDATE post_comment_plan SET after_min = 0 WHERE post_id = '" + p8 + "'");
await tick();
ok('without her approval of the current draft nothing is posted by itself', (await fakeComments(S8)).length === 0 && plan(p8)[0].done_at === null, plan(p8));

// ---- 9. the switch is a yes or no, and the client sees it
let r = await call(tab, 'PUT', '/posts/' + (await call(tab, 'POST', '/posts', { title: 'Cm sw ' + run, body: 'x', client_id: c8 })).j.id + '/comment-plan', { comments: [], auto: 'yes' });
ok('the switch must be yes or no', r.s === 400, r);
const p9 = (await call(tab, 'POST', '/posts', { title: 'Cm link ' + run, body: 'Link post ' + Math.random(), client_id: c8 })).j.id;
await call(tab, 'PUT', '/posts/' + p9 + '/comment-plan', { comments: [{ text: 'Hello', after_min: 5 }], auto: true });
await call(tab, 'PATCH', '/posts/' + p9, { status: 'review' });
const lk = await call(tab, 'POST', '/posts/' + p9 + '/link', {});
const token = String(lk.j.url || lk.j.path || '').split('/').pop();
r = await call('', 'GET', '/review/' + token);
ok('the approval link tells the client the comments may be posted by themselves', r.s === 200 && r.j.comments_auto === true, r.j && Object.keys(r.j));
r = await call(tab, 'GET', '/posts/' + p9); ok('the editor knows the switch is on', r.s === 200 && Number(r.j.post.auto_comments) === 1, r.j.post && r.j.post.auto_comments);

// leave the shared test database as we found it: later test files expect Tabish's LinkedIn not connected
r = await call(tab, 'DELETE', '/linkedin/me'); r = await call(tab, 'GET', '/linkedin/me');
ok('cleanup: Tabish\'s LinkedIn is disconnected again', r.s === 200 && r.j.connected === false, r.j);

done('auto comments');
