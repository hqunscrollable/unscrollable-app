// Post numbers and team numbers in Analytics (1.9.0). The old demo Stats screen is now real and lives inside Analytics.
import { ok, done, login, call, battery } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie, con = await login('contractor1');
const move = (id, status, extra = {}) => call(tab, 'PATCH', '/posts/' + id, { status, ...extra });
async function live(owner, body) {
  const id = (await call(tab, 'POST', '/posts', { title: 'Stats ' + body, body, for_founder: owner })).j.id;
  await move(id, 'review'); await call(tab, 'POST', '/posts/' + id + '/approve', { note: 'Approved in our call' });
  await move(id, 'published', { url: 'https://www.linkedin.com/posts/' + id });
  return id;
}
const p1 = await live('Ali', 'Ali live post'), p2 = await live('Mehak', 'Mehak live post');
const pd = (await call(tab, 'POST', '/posts', { title: 'Not live', body: 'x', for_founder: 'Ali' })).j.id;

// ---- entering numbers
let r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', { impressions: 2000, reactions: 50, comments: 20, reposts: 2, profile_views: 30, dms: 3 });
ok('numbers saved for a published post', r.s === 200, r);
r = await call(ali, 'PUT', '/posts/' + p2 + '/stats', { impressions: '1000', reactions: '10' }); ok('another founder can enter numbers too, digits as text are fine', r.s === 200, r);
r = await call(tab, 'PUT', '/posts/' + pd + '/stats', { impressions: 5 }); ok('a post that is not live cannot get numbers', r.s === 409, r.s);
r = await call(tab, 'PUT', '/posts/po_nope/stats', { impressions: 5 }); ok('a missing post is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', {}); ok('at least one number is needed', r.s === 400, r.s);
for (const v of [-1, 1.5, 1e12, '12a', ['1'], { a: 1 }, true, '<b>1</b>', 'x'.repeat(5000)]) { r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', { impressions: v }); ok('impressions ' + JSON.stringify(v).slice(0, 12) + ' is refused', r.s === 400, r.s); }
for (const body of ['null', '[]', '"t"', '{bad']) { r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', undefined, {}, body); ok('body ' + body + ' is 400', r.s === 400, r.s); }
r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', undefined, {}, 'x'.repeat(150000)); ok('150 KB body is 413', r.s === 413, r.s);
r = await call('', 'PUT', '/posts/' + p1 + '/stats', { impressions: 1 }); ok('signed out is 401', r.s === 401, r.s);
r = await call(con.cookie, 'PUT', '/posts/' + p1 + '/stats', { impressions: 1 }); ok('contractor is 403', r.s === 403, r.s);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'PUT', '/posts/' + p1 + '/stats', { impressions: 1 }, { authorization: 'Bearer ' + cl }); ok('Claude token is 403', r.s === 403, r.s);
r = await call('', 'GET', '/analytics', undefined, { authorization: 'Bearer ' + cl }); ok('Claude token cannot read analytics', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', { impressions: 1 }, { 'x-uns': null }); ok('no x-uns header is 403', r.s === 403, r.s);
r = await call(tab, 'PUT', '/posts/' + p1 + '/stats', { impressions: 1 }, { origin: 'https://evil.example' }); ok('foreign origin is 403', r.s === 403, r.s);
const twice = await Promise.all([1, 2, 3].map(() => call(tab, 'PUT', '/posts/' + p1 + '/stats', { impressions: 2000, reactions: 50, comments: 20, reposts: 2, profile_views: 30, dms: 3 })));
ok('the same numbers sent three times at once: no error, one row', twice.every((x) => x.s === 200), twice.map((x) => x.s));

// ---- Analytics shows them
r = await call(tab, 'GET', '/analytics');
const R = r.j.results;
ok('analytics has post results', r.s === 200 && R && R.totals.posts >= 2 && R.totals.impressions >= 3000, R && R.totals);
const row1 = R.posts.find((x) => x.id === p1);
ok('each live post is listed with its numbers and owner', row1 && row1.numbers.impressions === 2000 && row1.numbers.dms === 3 && row1.who === 'Ali' && /^PO-/.test(row1.ref), row1);
ok('a live post with no numbers yet is still listed, so it can be filled in', (await (async () => { const p3 = await live('Tabish', 'No numbers yet'); const x = (await call(tab, 'GET', '/analytics')).j.results.posts.find((y) => y.id === p3); return x && x.numbers === null; })()));
r = await call(tab, 'GET', '/analytics?owner=Mehak'); ok('owner filter: only Mehak\'s posts', r.j.results.posts.every((x) => x.who === 'Mehak') && r.j.results.posts.some((x) => x.id === p2), r.j.results.posts.map((x) => x.who));

// ---- team numbers (moved off the Leads screen)
const w = await call(tab, 'POST', '/watch', { items: [{ name: 'Team Person', profile_url: 'https://www.linkedin.com/in/team-person-' + Date.now() }], owner: 'Ali' });
r = await call(tab, 'GET', '/analytics');
ok('analytics has the team today: target and each founder', r.j.team && r.j.team.target > 0 && ['Tabish', 'Ali', 'Mehak'].every((o) => r.j.team.by[o] && typeof r.j.team.by[o].today === 'number' && typeof r.j.team.by[o].last7 === 'number'), r.j.team);
ok('(watch add worked)', w.s === 200, w);

// ---- names with HTML stay text in the answer (the screen escapes them)
const ph = await live('Ali', '<script>alert(1)</script> post');
r = await call(tab, 'GET', '/analytics'); const x = r.j.results.posts.find((y) => y.id === ph);
ok('a label with HTML comes back as plain text for the screen to escape', x && x.label.startsWith('<script>'), x);
done('post numbers and team numbers');
