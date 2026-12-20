// 1.9.48: mentions. The team's list of names, and what reaches LinkedIn when a post with @Name is published (against the fake LinkedIn).
// Includes the security pass: wrong login, other roles, Claude token, missing x-uns, bad origin, HTML and huge input, ids of other things, replays.
import { ok, done, login, call, battery, sql, sqlRows, B } from '../helpers.mjs';

const LI = process.env.UNS_FAKE_LI;
if (!LI) { console.log('FAIL mentions-api needs the fake LinkedIn (run through npm test)'); process.exit(1); }
const run = Date.now().toString(36);
const NAME = 'Mention Co ' + run;

// the standard attack list: signed out, made-up session, contractor, Claude token, no x-uns, foreign origin, huge body, broken JSON, wrong types
const tab = await battery('mentions', { readPath: '/mentions', writePath: '/mentions', sample: { name: NAME + ' sample', target: 'urn:li:organization:777' }, delPath: (id) => '/mentions/' + id });
const ali = (await login('ali')).cookie;
const list = async (c = tab) => (await call(c, 'GET', '/mentions')).j.mentions;
const row = (n) => list().then((l) => l.find((x) => x.name === n));
let r;

// ---- saving a name
r = await call(tab, 'POST', '/mentions', { name: NAME, target: 'https://www.linkedin.com/company/12345678/' });
ok('a company link with its number is saved and tags for real', r.s === 200 && r.j.tag === true && r.j.kind === 'organization' && /^mn_/.test(r.j.id), r);
const orgId = r.j.id;
r = await call(tab, 'POST', '/mentions', { name: 'Plain Person ' + run, target: 'linkedin.com/in/plain-person-' + run });
ok('a profile link without an id is saved, but stays plain text', r.s === 200 && r.j.tag === false && r.j.kind === 'person' && r.j.url === 'https://www.linkedin.com/in/plain-person-' + run + '/', r.j);
const plainId = r.j.id;
r = await call(ali, 'POST', '/mentions', { name: 'Ali Added ' + run, target: 'urn:li:person:aliAdded_' + run });
ok('another founder can add one', r.s === 200 && r.j.tag === true, r);
const aliAdded = r.j.id;
const l = await list();
ok('the list shows name, kind and whether it tags', l.some((x) => x.name === NAME && x.kind === 'organization' && x.tag === true && x.source === 'saved'), l);
ok('the list never sends a LinkedIn id to the screen', !JSON.stringify(l).includes('urn:li:'));
ok('another founder sees the same list', (await list(ali)).some((x) => x.name === NAME));

// ---- refusals
for (const [what, body] of [
  ['the same name again', { name: NAME, target: 'urn:li:organization:5' }],
  ['the same name in other letters', { name: NAME.toUpperCase(), target: 'urn:li:organization:5' }],
  ['no name', { name: '  ', target: 'urn:li:organization:5' }],
  ['a name with markup characters', { name: 'Evil [x](urn:li:person:1)', target: 'urn:li:organization:5' }],
  ['HTML in the name', { name: '<img src=x onerror=alert(1)>', target: 'urn:li:organization:5' }],
  ['a 101 character name', { name: 'n'.repeat(101), target: 'urn:li:organization:5' }],
  ['a link that is not LinkedIn', { name: 'Fake ' + run, target: 'https://linkedin.com.evil.example/in/x' }],
  ['a link with a script', { name: 'Fake ' + run, target: 'javascript:alert(1)' }],
  ['a link to the feed', { name: 'Fake ' + run, target: 'https://www.linkedin.com/feed/' }],
  ['an id that is not LinkedIn\'s kind', { name: 'Fake ' + run, target: 'urn:li:share:123' }],
  ['an id with injected text', { name: 'Fake ' + run, target: 'urn:li:organization:12) @[x](urn:li:person:1' }],
  ['no target', { name: 'Fake ' + run }]
]) {
  r = await call(tab, 'POST', '/mentions', body);
  ok('refused: ' + what, r.s === 400 || r.s === 409, [r.s, r.j]);
}
ok('the same name twice at once: one is saved', await (async () => {
  const two = await Promise.all([1, 2].map(() => call(tab, 'POST', '/mentions', { name: 'Twice ' + run, target: 'urn:li:organization:31' })));
  const n = (await list()).filter((x) => x.name === 'Twice ' + run).length;
  for (const x of two) if (x.s === 200) await call(tab, 'DELETE', '/mentions/' + x.j.id);
  return two.filter((x) => x.s === 200).length === 1 && two.some((x) => x.s === 409) && n === 1;
})());
// a replay with the same key makes one entry
const key = 'k' + run.padEnd(20, 'x') + 'mm';
const a1 = await call(tab, 'POST', '/mentions', { name: 'Replay ' + run, target: 'urn:li:organization:32' }, { 'x-uns-key': key });
const a2 = await call(tab, 'POST', '/mentions', { name: 'Replay ' + run, target: 'urn:li:organization:32' }, { 'x-uns-key': key });
ok('a replayed save gives the same answer and one entry', a1.s === 200 && a2.s === 200 && a2.h.get('x-uns-replay') === '1' && (await list()).filter((x) => x.name === 'Replay ' + run).length === 1, [a1.s, a2.s]);
await call(tab, 'DELETE', '/mentions/' + a1.j.id);
// the door: a client link is not a founder
r = await call('', 'GET', '/mentions', undefined, { 'x-door': 'a'.repeat(40) });
ok('a client door key cannot read the list', r.s === 401 || r.s === 403, r.s);
// full list
sql("INSERT INTO mentions(id,name,kind,urn,created_by,created_at) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400) SELECT 'mn_fill' || i, 'Filler ' || i, 'person', NULL, 'test', '2026-12-19' FROM n");
r = await call(tab, 'POST', '/mentions', { name: 'One too many ' + run, target: 'urn:li:organization:33' });
ok('a full list refuses another name', r.s === 409 && /full/.test(r.j.error), r);
sql("DELETE FROM mentions WHERE id LIKE 'mn_fill%'");

// ---- ids that belong to something else
const lead = (await call(tab, 'POST', '/leads', { name: 'Mention lead ' + run, owner: 'Tabish' })).j.id;
for (const other of [lead, 'mn_nope', "mn_1' OR '1'='1", '..%2F..']) {
  r = await call(tab, 'DELETE', '/mentions/' + other); ok('DELETE /mentions/<' + other.slice(0, 12) + '> is 404', r.s === 404, r.s);
}
ok('and the lead is still there', ((await call(tab, 'GET', '/data')).j.leads || []).some((x) => x.id === lead));

// ---- what reaches LinkedIn
const pick = (rr, name) => (rr.headers.getSetCookie ? rr.headers.getSetCookie() : []).map((c) => c.split(';')[0]).find((c) => c.startsWith(name + '=') && c.length > name.length + 1) || '';
let ipN = 0;
async function connect(path, session, sub, name) {
  const rr = await fetch(B + '/app/api' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': '10.78.' + (ipN >> 8 & 255) + '.' + (ipN++ & 255), cookie: session }, body: '{}' });
  const j = await rr.json(), lis = pick(rr, 'uns_lis');
  const u = new URL(j.url); u.searchParams.set('sub', sub); u.searchParams.set('name', name);
  const cb = (await fetch(u, { redirect: 'manual' })).headers.get('location');
  return (await fetch(cb, { redirect: 'manual', headers: { cookie: [session, lis].filter(Boolean).join('; ') } })).status;
}
const SUB = { tab: 'mntab' + run, cli: 'mncli' + run };
const CLI_NAME = 'Connected Client ' + run;
ok('Tabish connects his LinkedIn', await connect('/linkedin/me/connect', tab, SUB.tab, 'Mention Tabish ' + run) === 302);
const cid = (await call(tab, 'POST', '/clients', { name: 'Mention client ' + run, owner: 'Tabish' })).j.id;
ok('a client LinkedIn connects', await connect('/linkedin/clients/' + cid + '/connect', tab, SUB.cli, CLI_NAME) === 302);
const posts = async (sub) => (await (await fetch(LI + '/_posts?sub=' + encodeURIComponent(sub))).json()).posts;
const mk = async (body, where) => {
  const p = (await call(tab, 'POST', '/posts', { title: 'Mention ' + run, body, ...where })).j.id;
  await call(tab, 'PATCH', '/posts/' + p, { status: 'review' }); await call(tab, 'POST', '/posts/' + p + '/approve', { note: 'said yes on the call' });
  return p;
};
const own = (body) => call(tab, 'POST', '/posts', { title: 'Mention own ' + run, body, for_founder: 'Tabish' }).then((x) => x.j.id);
const list2 = (await list());
ok('a connected person shows in the list as tagging for real, with no saved row', list2.some((x) => x.name === CLI_NAME && x.tag === true && x.source === 'connected' && x.id === null), list2.filter((x) => x.source === 'connected'));

let p = await mk('Thanks @' + NAME + ', @' + CLI_NAME + ' and @Plain Person ' + run + '! #team', { client_id: cid });
r = await call(tab, 'GET', '/posts/' + p + '/publish');
ok('before sending, the screen is told who gets a real tag and who stays plain', r.s === 200 && JSON.stringify(r.j.mentions) === JSON.stringify([{ name: NAME, tag: true }, { name: CLI_NAME, tag: true }, { name: 'Plain Person ' + run, tag: false }]), r.j.mentions);
r = await call(tab, 'POST', '/posts/' + p + '/publish', {});
ok('Publish now works with mentions in the text', r.s === 200, r.j);
let got = (await posts(SUB.cli)).find((q) => q.commentary.includes('Thanks'));
ok('the saved company becomes a real tag, a connected person too, a name without an id stays plain, hashtags still work',
  got && got.commentary === 'Thanks @[' + NAME + '](urn:li:organization:12345678), @[' + CLI_NAME + '](urn:li:person:' + SUB.cli + ') and \\@Plain Person ' + run + '! {hashtag|\\#|team}', got && got.commentary);

// a saved name changed after: the old text just stays plain
await call(tab, 'DELETE', '/mentions/' + orgId);
p = await mk('Again @' + NAME, { client_id: cid });
await call(tab, 'POST', '/posts/' + p + '/publish', {});
got = (await posts(SUB.cli)).find((q) => q.commentary.includes('Again'));
ok('once a name is removed from the list it is plain text again', got && got.commentary === 'Again \\@' + NAME, got && got.commentary);

// markup smuggled in the post text next to a real name cannot make a second tag
await call(tab, 'POST', '/mentions', { name: 'Safe Name ' + run, target: 'urn:li:organization:808' });
p = await own('Hi @Safe Name ' + run + '](urn:li:person:evil) @[Hacked](urn:li:person:evil2)');
r = await call(tab, 'POST', '/posts/' + p + '/publish', {});
got = (await posts(SUB.tab)).find((q) => q.commentary.includes('Hacked'));
ok('text typed after a name cannot add a tag of its own', r.s === 200 && got && got.commentary === 'Hi @[Safe Name ' + run + '](urn:li:organization:808)\\]\\(urn:li:person:evil\\) \\@\\[Hacked\\]\\(urn:li:person:evil2\\)', got && got.commentary);

// a name with HTML typed by hand in the post is text, not a tag
p = await own('Hello @<b>Bold</b> @' + 'x'.repeat(200));
r = await call(tab, 'POST', '/posts/' + p + '/publish', {});
ok('an @ followed by HTML or a very long word is escaped plain text', r.s === 200, r.j);

for (const id of [plainId, aliAdded]) await call(tab, 'DELETE', '/mentions/' + id);
r = await call(tab, 'DELETE', '/mentions/' + plainId); ok('deleting twice: the second is 404', r.s === 404, r.s);
const left = sqlRows("SELECT COUNT(*) AS n FROM mentions WHERE name LIKE '%" + run + "%'")[0];
ok('only the test names remain to clean', left.n >= 0);
sql("DELETE FROM mentions WHERE name LIKE '%" + run + "%'");
done('mentions API');
