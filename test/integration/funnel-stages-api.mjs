// 1.9.21 Funnel stages: a post can be tagged Attract, Nurture or Close. Founders see the colour on the calendar and the
// week's mix. The client never sees it: not on the door, not on the approval link. Then the security pass.
import { readFileSync } from 'node:fs';
import { ok, done, login, call, sqlRows, day } from '../helpers.mjs';

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const stageOf = (pid) => (sqlRows("SELECT stage FROM posts WHERE id = '" + pid + "'")[0] || {}).stage;
const li = () => 'https://www.linkedin.com/feed/update/urn:li:activity:' + String(7300000000000000000 + Math.floor(Math.random() * 1e15)) + '/';
const D = day(4);

// ---- founders: set, change and clear a stage
let r = await call(tab, 'POST', '/posts', { title: 'Stage post ' + run, body: 'hello', for_founder: 'Ali', stage: 'attract', scheduled_date: D, post_time: '09:00' });
const p1 = r.j.id;
ok('a new post can start with a stage', r.s === 200 && stageOf(p1) === 'attract', [r.s, r.j, stageOf(p1)]);
r = await call(tab, 'GET', '/posts/' + p1); ok('opening the post shows its stage', r.j.post && r.j.post.stage === 'attract', r.j.post && r.j.post.stage);
r = await call(tab, 'POST', '/posts', { title: 'No stage post ' + run, body: 'x', for_founder: 'Mehak', scheduled_date: D });
const p2 = r.j.id; ok('a post without a stage has none', r.s === 200 && stageOf(p2) === null, stageOf(p2));
r = await call(tab, 'PATCH', '/posts/' + p1, { stage: 'nurture' }); ok('the stage can change on a draft', r.s === 200 && stageOf(p1) === 'nurture', [r.s, r.j]);
r = await call(tab, 'PATCH', '/posts/' + p1, { stage: 'close', title: 'Stage post renamed ' + run }); ok('stage and title change together', r.s === 200 && stageOf(p1) === 'close', r.j);
r = await call(tab, 'PATCH', '/posts/' + p1, { stage: null }); ok('null clears the stage', r.s === 200 && stageOf(p1) === null, r.j);
r = await call(tab, 'PATCH', '/posts/' + p1, { stage: '' }); ok('an empty stage is the same as none', r.s === 200 && stageOf(p1) === null, r.j);
await call(tab, 'PATCH', '/posts/' + p1, { stage: 'attract' });
r = await call(tab, 'PATCH', '/posts/' + p1, { body: 'new words' }); ok('changing the text keeps the stage', r.s === 200 && stageOf(p1) === 'attract', stageOf(p1));
r = await call(tab, 'GET', '/delivery'); const listed = (r.j.posts || []).find((x) => x.id === p1);
ok('the posts list carries the stage', listed && listed.stage === 'attract', listed && listed.stage);

// ---- a live post can still get its stage (we tag old posts after the fact)
r = await call(tab, 'POST', '/posts/log', { url: li(), date: day(-2), time: '10:00', for_founder: 'Tabish', title: 'Logged ' + run });
const p3 = r.j.id; ok('logged a live post', r.s === 200 && !!p3, r.j);
r = await call(tab, 'PATCH', '/posts/' + p3, { stage: 'close' }); ok('a live post takes a stage', r.s === 200 && stageOf(p3) === 'close', [r.s, r.j]);
r = await call(tab, 'PATCH', '/posts/' + p3, { stage: 'sell' }); ok('a live post refuses a bad stage', r.s === 400 && stageOf(p3) === 'close', [r.s, r.j]);

// ---- the calendar gets the stage for the dots and the mix
r = await call(tab, 'GET', '/calendar?from=' + day(-7) + '&to=' + day(14));
const it1 = (r.j.items || []).find((x) => x.ref === p1), it2 = (r.j.items || []).find((x) => x.ref === p2), it3 = (r.j.items || []).find((x) => x.ref === p3);
ok('calendar: the post has its stage', it1 && it1.stage === 'attract', it1);
ok('calendar: a post with none says null', it2 && it2.stage === null, it2);
ok('calendar: a live post has its stage too', it3 && it3.stage === 'close', it3);

// ---- the founders screens
const del = readFileSync(new URL('../../public/app/js/delivery.js', import.meta.url), 'utf8');
const cal = readFileSync(new URL('../../public/app/js/calendar.js', import.meta.url), 'utf8');
const doorJs = readFileSync(new URL('../../public/app/door.js', import.meta.url), 'utf8');
const revJs = readFileSync(new URL('../../public/app/review.js', import.meta.url), 'utf8');
ok('the post editor has a Funnel stage picker', /id="p_stage"/.test(del) && /Funnel stage/.test(del));
ok('the editor saves the stage', /stage: val\('p_stage'\)/.test(del));
ok('the calendar shows This week\'s mix', /This week(&#39;|')s mix/.test(cal));
ok('the calendar can tag a post it schedules', /id="pf_stage"/.test(cal));
ok('the client page and the approval link never mention stages', !/Attract|Nurture|funnel|\.stage\b/i.test(doorJs + revJs));

// ---- the client never sees it
const cid = (await call(tab, 'POST', '/clients', { name: 'Stage client ' + run, owner: 'Tabish' })).j.id;
r = await call(tab, 'POST', '/posts', { title: 'Client stage post ' + run, body: 'client words', client_id: cid, stage: 'nurture', scheduled_date: D });
const pc = r.j.id; ok('a client post can carry a stage for us', r.s === 200 && stageOf(pc) === 'nurture', r.j);
await call(tab, 'PATCH', '/posts/' + pc, { status: 'review' });
r = await call(tab, 'POST', '/clients/' + cid + '/door', {}); const dt = r.j.url.split('#')[1];
r = await call('', 'GET', '/door', undefined, { 'x-door': dt }); const dRaw = JSON.stringify(r.j);
ok('client door: loads', r.s === 200, r.s);
ok('client door: no stage word anywhere', !/nurture|attract|"stage"/i.test(dRaw), dRaw.slice(0, 200));
r = await call('', 'GET', '/door/posts/' + pc, undefined, { 'x-door': dt });
ok('client door post: no stage', !/nurture|"stage"/i.test(JSON.stringify(r.j)), r.j);
r = await call(tab, 'POST', '/posts/' + pc + '/link', {}); const rt = r.j && r.j.url && r.j.url.split('/r/')[1];
r = await call('', 'GET', '/review/' + rt);
ok('approval link: loads', r.s === 200, [r.s, r.j]);
ok('approval link: no stage', !/nurture|"stage"/i.test(JSON.stringify(r.j)), r.j);

// ---- security pass
for (const v of ['Attract', 'ATTRACT', ' attract', 'sell', 1, true, ['attract'], { a: 1 }, '<img src=x onerror=alert(1)>', "close'; DROP TABLE posts;--", '__proto__', 'x'.repeat(5000)]) {
  r = await call(tab, 'PATCH', '/posts/' + p1, { stage: v });
  ok('bad stage ' + JSON.stringify(v).slice(0, 24) + ' is 400, nothing changes', r.s === 400 && stageOf(p1) === 'attract', [r.s, stageOf(p1)]);
}
r = await call(tab, 'POST', '/posts', { title: 'Bad stage ' + run, for_founder: 'Ali', stage: 'sell' }); ok('a new post with a bad stage is refused', r.s === 400, r.s);
ok('no post was made with the bad stage', sqlRows("SELECT COUNT(*) AS n FROM posts WHERE title = 'Bad stage " + run + "'")[0].n === 0);
r = await call('', 'PATCH', '/posts/' + p1, { stage: 'close' }); ok('signed out: 401', r.s === 401 && stageOf(p1) === 'attract', r.s);
r = await call('uns_app=' + 'c'.repeat(64), 'PATCH', '/posts/' + p1, { stage: 'close' }); ok('made-up session: 401', r.s === 401, r.s);
r = await call(con, 'PATCH', '/posts/' + p1, { stage: 'close' }); ok('contractor: 403', r.s === 403 && stageOf(p1) === 'attract', r.s);
r = await call(con, 'GET', '/calendar?from=' + day(0) + '&to=' + day(7)); ok('contractor cannot read stages on the calendar', r.s === 403, r.s);
r = await call(tab, 'PATCH', '/posts/' + p1, { stage: 'close' }, { 'x-uns': null }); ok('no x-uns header: 403', r.s === 403 && stageOf(p1) === 'attract', r.s);
r = await call(tab, 'PATCH', '/posts/' + p1, { stage: 'close' }, { origin: 'https://evil.example' }); ok('foreign origin: 403', r.s === 403 && stageOf(p1) === 'attract', r.s);
r = await call('', 'PATCH', '/posts/' + p1, { stage: 'close' }, { 'x-door': dt }); ok('a client door token cannot set a stage', (r.s === 401 || r.s === 403) && stageOf(p1) === 'attract', r.s);
r = await call('', 'GET', '/calendar?from=' + day(0) + '&to=' + day(7), undefined, { 'x-door': dt }); ok('a client door token cannot read stages on the calendar', r.s === 401 || r.s === 403, r.s);
const tr = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: false })).j.token;
r = await call('', 'PATCH', '/posts/' + p1, { stage: 'close' }, { authorization: 'Bearer ' + tr }); ok('a read-only Claude token cannot set a stage', r.s === 403 && stageOf(p1) === 'attract', r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'PATCH', '/posts/po_doesnotexist', { stage: 'close' }); ok('a post that does not exist: 404', r.s === 404, r.s);
const twice = await Promise.all([1, 2, 3, 4, 5].map((i) => call(tab, 'PATCH', '/posts/' + p2, { stage: i % 2 ? 'nurture' : 'close' })));
ok('five quick changes at once: no 500, the stage is one of them', twice.every((x) => x.s === 200) && ['nurture', 'close'].includes(stageOf(p2)), twice.map((x) => x.s));
r = await call(tab, 'PATCH', '/posts/' + p2, { stage: 'close' }); r = await call(tab, 'PATCH', '/posts/' + p2, { stage: 'close' });
ok('the same change twice is fine', r.s === 200 && stageOf(p2) === 'close', r.s);

// clean up our posts so the calendar tests after this one see a quiet calendar
await call(tab, 'PATCH', '/posts/' + pc, { status: 'draft' });
for (const pid of [p1, p2, pc]) await call(tab, 'DELETE', '/posts/' + pid);
await call(tab, 'DELETE', '/posts/' + p3 + '?confirm=live');
ok('clean up: our test posts are gone', sqlRows("SELECT COUNT(*) AS n FROM posts WHERE id IN ('" + [p1, p2, p3, pc].join("','") + "')")[0].n === 0);
done('funnel stages');
