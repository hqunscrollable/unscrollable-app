// 1.9.30 Content pillars: 3 to 5 per person or client, one per post, the week and month mix, and which pillar performs.
// Founders only. The client never sees it. Then the security pass.
import { readFileSync } from 'node:fs';
import { ok, done, login, call, sqlRows, battery, day } from '../helpers.mjs';

const run = Date.now().toString(36);
const C = ['#4A5BD6', '#0F9D8A', '#D9822B', '#C2417A', '#7A52C7', '#2F8F46', '#C4473A', '#2E7FA8'];
const one = (q) => sqlRows(q)[0] || {};
const tagOf = (pid) => one("SELECT pillar_id FROM posts WHERE id = '" + pid + "'").pillar_id;
const countFor = (key) => one("SELECT COUNT(*) AS n FROM content_pillars WHERE owner_key = '" + key + "'").n;
const li = () => 'https://www.linkedin.com/feed/update/urn:li:activity:' + String(7300000000000000000 + Math.floor(Math.random() * 1e15)) + '/';
const made = [];

// ---- the standard attack list on the new door
const tab = await battery('pillars', { readPath: '/pillars', writePath: '/pillars', sample: { who: 'f:Mehak', name: 'Battery ' + run, covers: 'x', color: C[0] }, delPath: (id) => '/pillars/' + id });
const post = async (b) => { const r = await call(tab, 'POST', '/posts', b); if (r.j && r.j.id) made.push(r.j.id); return r; };
const add = (who, name, color, covers) => call(tab, 'POST', '/pillars', { who, name, color, covers });

// ---- make pillars
let r = await add('f:Ali', 'How we work ' + run, C[0], 'Our process');
const a1 = r.j && r.j.id; ok('a founder adds a pillar', r.s === 200 && /^pl_/.test(a1), r.j);
const a2 = (await add('f:Ali', 'Proof ' + run, C[1])).j.id;
const a3 = (await add('f:Ali', 'Lessons ' + run, C[2])).j.id;
r = await add('f:Ali', 'how we work ' + run, C[3]); ok('the same name twice for one person is refused', r.s === 400 && countFor('f:Ali') === 3, r.j);
const t1 = (await add('f:Tabish', 'How we work ' + run, C[0])).j.id; ok('another person may use the same name', !!t1);
await add('f:Ali', 'Four ' + run, C[3]); await add('f:Ali', 'Five ' + run, C[4]);
r = await add('f:Ali', 'Six ' + run, C[5]); ok('a sixth pillar is refused', r.s === 400 && countFor('f:Ali') === 5, [r.s, countFor('f:Ali')]);
r = await call(tab, 'GET', '/pillars?who=f:Ali');
ok('the screen gets five pillars in the order they were made', r.s === 200 && r.j.pillars.length === 5 && r.j.pillars[0].id === a1 && r.j.pillars[0].covers === 'Our process' && r.j.max === 5, r.j && r.j.pillars);
ok('and the list of people, with us in it', ['f:Tabish', 'f:Ali', 'f:Mehak'].every((k) => r.j.owners.some((o) => o.who === k)), r.j.owners);
r = await call(tab, 'GET', '/pillars'); ok('with nobody picked it opens on your own', r.j.who === 'f:Tabish', r.j && r.j.who);
r = await call(tab, 'PATCH', '/pillars/' + a1, { name: 'Our way ' + run, color: C[6] });
ok('a pillar can be renamed and recoloured', r.s === 200 && one("SELECT name, color, covers FROM content_pillars WHERE id = '" + a1 + "'").color === C[6], r.j);
r = await call(tab, 'PATCH', '/pillars/' + a1, { name: 'Proof ' + run }); ok('renaming onto another of their pillars is refused', r.s === 400, r.j);
r = await call(tab, 'PATCH', '/pillars/' + a1, { name: 'OUR WAY ' + run }); ok('changing only the capitals of its own name is fine', r.s === 200, r.j);

// ---- tag posts
r = await post({ title: 'P1 ' + run, body: 'x', for_founder: 'Ali', scheduled_date: '2027-03-09', pillar_id: a1 });
const p1 = r.j.id; ok('a new post can start with a pillar', r.s === 200 && tagOf(p1) === a1, r.j);
const p2 = (await post({ title: 'P2 ' + run, body: 'x', for_founder: 'Ali', scheduled_date: '2027-03-10' })).j.id;
r = await call(tab, 'PATCH', '/posts/' + p2, { pillar_id: a2 }); ok('a post is tagged later', r.s === 200 && tagOf(p2) === a2, r.j);
const p3 = (await post({ title: 'P3 ' + run, body: 'x', for_founder: 'Ali', scheduled_date: '2027-03-24' })).j.id;
r = await post({ title: 'Wrong ' + run, for_founder: 'Ali', pillar_id: t1 }); ok('a new post cannot take someone else’s pillar', r.s === 400, r.j);
r = await call(tab, 'PATCH', '/posts/' + p1, { pillar_id: t1 }); ok('a post cannot take someone else’s pillar', r.s === 400 && tagOf(p1) === a1, r.j);
r = await call(tab, 'PATCH', '/posts/' + p1, { pillar_id: 'pl_doesnotexist' }); ok('a pillar that does not exist is refused', r.s === 400 && tagOf(p1) === a1, r.j);
r = await call(tab, 'PATCH', '/posts/' + p1, { body: 'new words' }); ok('changing the text keeps the pillar', r.s === 200 && tagOf(p1) === a1);
r = await call(tab, 'GET', '/delivery');
ok('the posts list carries the tag and the pillars to choose from', r.j.posts.find((x) => x.id === p1).pillar_id === a1 && r.j.pillars.some((x) => x.id === a1 && x.owner_key === 'f:Ali'), r.j.pillars);
r = await call(tab, 'GET', '/calendar?from=2027-03-01&to=2027-03-31'); ok('the calendar gets the pillars for the schedule form', (r.j.pillars || []).some((x) => x.id === a1), r.j.pillars);

// ---- the mix
r = await call(tab, 'GET', '/pillars?who=f:Ali&date=2027-03-11');
ok('week mix: Monday to Sunday', r.j.week.from === '2027-03-08' && r.j.week.to === '2027-03-14' && r.j.week.total === 2 && r.j.week.counts[a1] === 1 && r.j.week.counts[a2] === 1 && r.j.week.none === 0, r.j.week);
ok('month mix: the calendar month, untagged counted', r.j.month.total === 3 && r.j.month.none === 1 && r.j.month.counts[a3] === 0, r.j.month);
ok('untagged posts are listed so they can be tagged', r.j.untagged.some((x) => x.id === p3 && x.title === 'P3 ' + run) && !r.j.untagged.some((x) => x.id === p1), r.j.untagged);

// ---- live posts: tag them after, and the numbers count
const liveOf = async (pillar, impressions, reactions) => {
  const x = await call(tab, 'POST', '/posts/log', { url: li(), date: day(-3), time: '10:00', for_founder: 'Ali', title: 'Live ' + impressions + ' ' + run });
  made.push(x.j.id);
  await call(tab, 'PATCH', '/posts/' + x.j.id, { pillar_id: pillar });
  await call(tab, 'PUT', '/posts/' + x.j.id + '/stats', { impressions, reactions, comments: 2, reposts: 0 });
  return x.j.id;
};
const L1 = await liveOf(a1, 1000, 8);
ok('a live post takes a pillar', tagOf(L1) === a1, tagOf(L1));
await liveOf(a1, 1000, 8); await liveOf(a1, 1000, 8);
await liveOf(a2, 500, 48); await liveOf(a2, 500, 48); await liveOf(a2, 500, 48);
await liveOf(a3, 100, 1);
r = await call(tab, 'GET', '/pillars?who=f:Ali');
const perf = Object.fromEntries(r.j.performance.map((x) => [x.id, x]));
ok('performance: averages and engagement', perf[a1].with_numbers === 3 && perf[a1].avg_impressions === 1000 && perf[a1].engagement_rate === 1 && perf[a2].engagement_rate === 10, [perf[a1], perf[a2]]);
ok('performance: the best one is marked, a thin one says too few', perf[a2].best && !perf[a1].best && perf[a3].few, [perf[a2], perf[a3]]);

// ---- owner change drops the tag
r = await call(tab, 'PATCH', '/posts/' + p2, { for_founder: 'Mehak' }); ok('moving a post to someone else drops the pillar', r.s === 200 && tagOf(p2) === null, [r.s, tagOf(p2)]);
r = await call(tab, 'PATCH', '/posts/' + p2, { for_founder: 'Ali', pillar_id: a2 }); ok('moving it and tagging in one go is fine', r.s === 200 && tagOf(p2) === a2, r.j);
r = await call(tab, 'PATCH', '/posts/' + p2, { for_founder: 'Mehak', pillar_id: a2 }); ok('moving it while keeping the old person’s pillar is refused', r.s === 400 && tagOf(p2) === a2, r.j);

// ---- delete a pillar: posts stay, untagged
r = await call(tab, 'DELETE', '/pillars/' + a2);
ok('deleting a pillar leaves its posts untagged', r.s === 200 && tagOf(p2) === null && one("SELECT COUNT(*) AS n FROM posts WHERE pillar_id = '" + a2 + "'").n === 0);
r = await call(tab, 'DELETE', '/pillars/' + a2); ok('deleting it again is 404', r.s === 404, r.s);

// ---- clients: they have pillars too, and never see them
const cid = (await call(tab, 'POST', '/clients', { name: 'Quiet client ' + run, owner: 'Tabish' })).j.id;
const SECRET = 'Secretpillar' + run;
const cp = (await add('c:' + cid, SECRET, C[1], 'Secretline' + run)).j.id; ok('a client has pillars of their own', !!cp);
const pc = (await post({ title: 'Client post ' + run, body: 'client words', client_id: cid, pillar_id: cp, scheduled_date: day(4) })).j.id;
r = await call(tab, 'PATCH', '/posts/' + p1, { pillar_id: cp }); ok('our post cannot take a client pillar', r.s === 400 && tagOf(p1) === a1, r.j);
await call(tab, 'PATCH', '/posts/' + pc, { status: 'review' });
const dt = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url.split('#')[1];
const leak = (x) => { const s = JSON.stringify(x); return s.includes(SECRET) || s.includes('Secretline') || s.includes(cp) || /pillar/i.test(s); };
r = await call('', 'GET', '/door', undefined, { 'x-door': dt }); ok('client door: nothing about pillars', r.s === 200 && !leak(r.j), r.s);
r = await call('', 'GET', '/door/posts/' + pc, undefined, { 'x-door': dt }); ok('client door post: nothing about pillars', r.s === 200 && !leak(r.j), r.s);
const rt = (await call(tab, 'POST', '/posts/' + pc + '/link', {})).j.url.split('/r/')[1];
r = await call('', 'GET', '/review/' + rt); ok('approval link: nothing about pillars', r.s === 200 && !leak(r.j), r.s);
for (const [m, p, b] of [['GET', '/pillars?who=c:' + cid], ['POST', '/pillars', { who: 'c:' + cid, name: 'x', color: C[0] }], ['DELETE', '/pillars/' + cp]]) {
  r = await call('', m, p, b, { 'x-door': dt }); ok('a client door token cannot ' + m + ' pillars', (r.s === 401 || r.s === 403) && !leak(r.j || ''), r.s);
}

// ---- security pass
const con = (await login('contractor1')).cookie;
for (const [m, p, b] of [['PATCH', '/pillars/' + a1, { name: 'hacked' }], ['DELETE', '/pillars/' + a1], ['PATCH', '/posts/' + p1, { pillar_id: a3 }]]) {
  r = await call('', m, p, b); ok('signed out ' + m + ' ' + p.split('/')[1] + ': 401', r.s === 401, r.s);
  r = await call(con, m, p, b); ok('contractor ' + m + ': 403', r.s === 403, r.s);
  r = await call(tab, m, p, b, { 'x-uns': null }); ok('no x-uns ' + m + ': 403', r.s === 403, r.s);
  r = await call(tab, m, p, b, { origin: 'https://evil.example' }); ok('foreign origin ' + m + ': 403', r.s === 403, r.s);
}
ok('none of that changed anything', one("SELECT name FROM content_pillars WHERE id = '" + a1 + "'").name === 'OUR WAY ' + run && tagOf(p1) === a1);
const tr = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
for (const [m, p, b] of [['GET', '/pillars'], ['PATCH', '/pillars/' + a1, { name: 'c' }], ['DELETE', '/pillars/' + a1]]) {
  r = await call('', m, p, b, { authorization: 'Bearer ' + tr }); ok('Claude token ' + m + ' pillars: 403', r.s === 403, r.s);
}
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'PATCH', '/pillars/pl_doesnotexist', { name: 'x' }); ok('changing a pillar that does not exist: 404', r.s === 404, r.s);
r = await call(tab, 'PATCH', '/pillars/' + p1, { name: 'x' }); ok('a post id where a pillar id goes: 404', r.s === 404, r.s);
r = await call(tab, 'PATCH', '/pillars/' + a1, { owner_key: 'f:Tabish' }); ok('a pillar cannot be handed to someone else', r.s === 400 && one("SELECT owner_key FROM content_pillars WHERE id = '" + a1 + "'").owner_key === 'f:Ali', r.s);
r = await call(tab, 'PATCH', '/pillars/' + a1, { color: 'red;background:url(//evil)' }); ok('a made-up colour is refused', r.s === 400, r.s);
for (const who of ['f:Eve', 'c:cl_nobody', "c:x'--", 'f:__proto__', 'everyone', '', 7]) {
  r = await add(who, 'Bad who ' + run, C[0]); ok('owner ' + JSON.stringify(who) + ' is refused', r.s === 400 || r.s === 404, r.s);
}
ok('nothing was made for a bad owner', one("SELECT COUNT(*) AS n FROM content_pillars WHERE name = 'Bad who " + run + "'").n === 0);
r = await call(tab, 'GET', '/pillars?who=c:cl_nobody'); ok('reading a client that does not exist: 404', r.s === 404, r.s);
r = await call(tab, 'GET', '/pillars?who=f:Ali&date=2027-13-45'); ok('a date that does not exist: 400', r.s === 400, r.s);
const evil = '<img src=x onerror=alert(1)>';
r = await add('f:Mehak', evil, C[0], '"><script>'); const ev = r.j.id;
ok('markup in a name is stored as plain text (the screen escapes it)', r.s === 200 && one("SELECT name FROM content_pillars WHERE id = '" + ev + "'").name === evil);
await call(tab, 'DELETE', '/pillars/' + ev);
const race = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((i) => add('f:Mehak', 'Race ' + i + ' ' + run, C[i % 8])));
ok('eight adds at once: never more than five, no 500', countFor('f:Mehak') === 5 && race.every((x) => x.s === 200 || x.s === 400), [countFor('f:Mehak'), race.map((x) => x.s)]);
for (const x of race) if (x.j && x.j.id) await call(tab, 'DELETE', '/pillars/' + x.j.id);
const same = await Promise.all([1, 2, 3, 4].map(() => add('f:Mehak', 'Twin ' + run, C[0])));
ok('the same add four times at once makes one', countFor('f:Mehak') === 1 && same.every((x) => x.s === 200 || x.s === 400), [countFor('f:Mehak'), same.map((x) => x.s)]);
for (const x of same) if (x.j && x.j.id) await call(tab, 'DELETE', '/pillars/' + x.j.id);
const [d1] = await Promise.all([call(tab, 'DELETE', '/pillars/' + a3), call(tab, 'PATCH', '/posts/' + p3, { pillar_id: a3 })]);
ok('deleting while tagging leaves no tag pointing at nothing', d1.s === 200 && tagOf(p3) === null, tagOf(p3));

// ---- the screens
const read = (f) => readFileSync(new URL('../../public/app/' + f, import.meta.url), 'utf8');
ok('the post editor has a Pillar box', /id="p_pillar"/.test(read('js/delivery.js')) && /pillar_id: val\('p_pillar'\)/.test(read('js/delivery.js')));
ok('the schedule form has a Pillar box', /id="pf_pillar"/.test(read('js/calendar.js')));
ok('the client page and the approval link never mention pillars', !/pillar/i.test(read('door.js') + read('review.js')));

// ---- clean up
await call(tab, 'PATCH', '/posts/' + pc, { status: 'draft' });
for (const pid of made) await call(tab, 'DELETE', '/posts/' + pid + '?confirm=live');
for (const x of sqlRows("SELECT id FROM content_pillars")) await call(tab, 'DELETE', '/pillars/' + x.id);
ok('clean up: our test posts are gone', one("SELECT COUNT(*) AS n FROM posts WHERE id IN ('" + made.join("','") + "')").n === 0);
done('content pillars');
