// 1.9.4: Publish now. An approved post goes to the right LinkedIn with one press, against the fake LinkedIn.
// The security pass is in here: who may press, whose LinkedIn, approvals, double presses, LinkedIn failures, token leaks.
import { ok, done, login, call, sql, sqlRows, B } from '../helpers.mjs';

const LI = process.env.UNS_FAKE_LI;
if (!LI) { console.log('FAIL publish-api needs the fake LinkedIn (run through npm test)'); process.exit(1); }
const run = Date.now().toString(36);
const texts = [];   // every answer we get, checked at the end for a leaked token
const pick = (r, name) => (r.headers.getSetCookie ? r.headers.getSetCookie() : []).map((c) => c.split(';')[0]).find((c) => c.startsWith(name + '=') && c.length > name.length + 1) || '';
let ipN = 0;
// Connect a LinkedIn (founder: /linkedin/me/connect, client: /linkedin/clients/:id/connect) as member `sub` on the fake.
async function connect(path, session, sub) {
  const r = await fetch(B + '/app/api' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': '10.77.' + (ipN >> 8 & 255) + '.' + (ipN++ & 255), cookie: session }, body: '{}' });
  const j = await r.json(), lis = pick(r, 'uns_lis');
  const u = new URL(j.url); u.searchParams.set('sub', sub); u.searchParams.set('name', 'Pub ' + sub);
  const cb = (await fetch(u, { redirect: 'manual' })).headers.get('location');
  const back = await fetch(cb, { redirect: 'manual', headers: { cookie: [session, lis].filter(Boolean).join('; ') } });
  return back.status;
}
const fake = async (what, sub) => (await (await fetch(LI + '/_' + what + '?sub=' + encodeURIComponent(sub))).json())[what];
async function publish(cookie, pid, body = {}, extra = {}) {
  const r = await call(cookie, 'POST', '/posts/' + pid + '/publish', body, extra);
  texts.push(JSON.stringify(r.j));
  return r;
}
const info = async (cookie, pid) => { const r = await call(cookie, 'GET', '/posts/' + pid + '/publish'); texts.push(JSON.stringify(r.j)); return r; };
const row = (pid) => sqlRows("SELECT status, url, li_urn, li_started_at, li_unsure, li_error, published_at FROM posts WHERE id = '" + pid + "'")[0];

const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie, meh = (await login('mehak')).cookie, con = (await login('contractor1')).cookie;
const SUB = { tab: 'pubtab' + run, ali: 'pubali' + run, cli: 'pubcli' + run };
ok('Tabish connects his LinkedIn', await connect('/linkedin/me/connect', tab, SUB.tab) === 302);
ok('Ali connects his LinkedIn', await connect('/linkedin/me/connect', ali, SUB.ali) === 302);
sql("DELETE FROM linkedin_connections WHERE owner_kind = 'user' AND owner_id = (SELECT id FROM users WHERE login_id = 'mehak')");
const client = async (name) => (await call(tab, 'POST', '/clients', { name: name + ' ' + run, owner: 'Tabish' })).j.id;
const cA = await client('Publish client'), cNone = await client('Unlinked client');
ok('the client LinkedIn connects', await connect('/linkedin/clients/' + cA + '/connect', tab, SUB.cli) === 302);

async function post(where, body = 'Hello LinkedIn', approve = true) {
  const p = (await call(tab, 'POST', '/posts', { title: 'Pub ' + run, body, ...where })).j.id;
  if (approve) {
    await call(tab, 'PATCH', '/posts/' + p, { status: 'review' });
    await call(tab, 'POST', '/posts/' + p + '/approve', { note: 'said yes on the call' });
  }
  return p;
}

// ---- the happy path: a client post
let p = await post({ client_id: cA }, 'Big news (today) for #hiring teams <script>alert(1)</script> @everyone');
let r = await info(tab, p);
ok('before: the screen is told it can go, and to whom', r.s === 200 && r.j.can === true && r.j.target.kind === 'client' && r.j.target.connected === true && /^Pub /.test(r.j.target.linkedin_name), r.j);
r = await publish(tab, p);
ok('Publish now puts it live', r.s === 200 && r.j.ok === true && /^https:\/\/www\.linkedin\.com\/feed\/update\/urn:li:share:\d+\/$/.test(r.j.url), r.j);
let x = row(p);
ok('the post is marked Published with the LinkedIn link', x.status === 'published' && x.url === r.j.url && /^urn:li:share:\d+$/.test(x.li_urn) && x.published_at && !x.li_started_at, x);
let got = await fake('posts', SUB.cli);
ok('exactly one post reached the client LinkedIn', got.length === 1, got.length);
ok('it went out public, published, on the main feed', got[0].visibility === 'PUBLIC' && got[0].lifecycleState === 'PUBLISHED');
ok('marks and injected HTML are escaped, the hashtag stays a hashtag', got[0].commentary === 'Big news \\(today\\) for {hashtag|\\#|hiring} teams \\<script\\>alert\\(1\\)\\</script\\> \\@everyone', got[0].commentary);
r = await publish(tab, p); ok('pressing again is refused: it is already live', r.s === 409 && /already live/.test(r.j.error), r.j);
ok('and nothing new went out', (await fake('posts', SUB.cli)).length === 1);

// ---- one press, one post: three presses at the same moment
p = await post({ client_id: cA }, 'Race ' + run);
const three = await Promise.all([1, 2, 3].map(() => publish(tab, p)));
ok('three presses at once: one goes out, the others are refused', three.filter((t) => t.s === 200).length === 1 && three.filter((t) => t.s === 409).length === 2, three.map((t) => t.s));
ok('LinkedIn got the post once', (await fake('posts', SUB.cli)).filter((q) => q.commentary === 'Race ' + run).length === 1);

// ---- approvals
for (const st of ['draft', 'review']) {
  const q = await post({ client_id: cA }, 'Not approved ' + st, false);
  if (st === 'review') await call(tab, 'PATCH', '/posts/' + q, { status: 'review' });
  r = await publish(tab, q); ok('a ' + st + ' post is refused', r.s === 409 && /approved post/.test(r.j.error), r.j);
}
p = await post({ client_id: cA }, 'Approved then changed');
await call(tab, 'PATCH', '/posts/' + p, { body: 'Changed after the yes' });
r = await publish(tab, p); ok('an approved post edited afterwards is refused', r.s === 409, r.j);
p = await post({ client_id: cA }, 'Scheduled one');
await call(tab, 'PATCH', '/posts/' + p, { scheduled_date: '2026-12-30' }); await call(tab, 'PATCH', '/posts/' + p, { status: 'scheduled' });
r = await publish(tab, p); ok('a scheduled post can go now', r.s === 200, r.j);

// ---- whose LinkedIn
p = await post({ client_id: cNone }, 'No link');
r = await info(tab, p); ok('the screen says the client is not connected', r.s === 200 && r.j.can === false && r.j.target.connected === false && /not connected/.test(r.j.problem), r.j);
r = await publish(tab, p); ok('a client with no LinkedIn: refused', r.s === 409 && /not connected/.test(r.j.error), r.j);
p = await post({ for_founder: 'Ali' }, 'Ali writes ' + run);
r = await publish(tab, p); ok("Tabish cannot post on Ali's own LinkedIn", r.s === 403 && /Only Ali/.test(r.j.error), r.j);
r = await info(tab, p); ok("the screen tells Tabish only Ali can", r.s === 200 && r.j.can === false && /Only Ali/.test(r.j.problem), r.j);
r = await publish(ali, p); ok('Ali can post his own', r.s === 200, r.j);
ok("it went to Ali's LinkedIn, not Tabish's", (await fake('posts', SUB.ali)).some((q) => q.commentary === 'Ali writes ' + run) && !(await fake('posts', SUB.tab)).some((q) => q.commentary === 'Ali writes ' + run));
p = await post({ for_founder: 'Mehak' }, 'Mehak has no link');
r = await publish(meh, p); ok("Mehak's post with no LinkedIn linked: refused", r.s === 409 && /not connected/.test(r.j.error), r.j);
p = await post({ for_founder: 'Tabish' }, 'Tabish own ' + run);
r = await publish(tab, p); ok('Tabish posts his own', r.s === 200, r.j);

// ---- images and a PDF
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const PDF = new Uint8Array(asc('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 200 250]/Parent 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'));
async function withFiles(text, files) {
  const q = (await call(tab, 'POST', '/posts', { title: 'Files ' + run, body: text, client_id: cA })).j.id;
  for (const [bytes, name] of files) await fetch(B + '/app/api/posts/' + q + '/files', { method: 'POST', headers: { 'x-uns': '1', cookie: tab, 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(name) }, body: bytes });
  await call(tab, 'PATCH', '/posts/' + q, { status: 'review' }); await call(tab, 'POST', '/posts/' + q + '/approve', { note: 'yes by message' });
  return q;
}
p = await withFiles('One picture ' + run, [[PNG, 'one.png']]);
r = await publish(tab, p); got = (await fake('posts', SUB.cli)).find((q) => q.commentary === 'One picture ' + run);
ok('one image goes as one image', r.s === 200 && got && got.content.media && /^urn:li:image:/.test(got.content.media.id), got && got.content);
p = await withFiles('Two pictures ' + run, [[PNG, 'a.png'], [PNG, 'b.png']]);
r = await publish(tab, p); got = (await fake('posts', SUB.cli)).find((q) => q.commentary === 'Two pictures ' + run);
ok('two images go as a multi-image post, in order', r.s === 200 && got && got.content.multiImage && got.content.multiImage.images.length === 2, got && got.content);
p = await withFiles('A guide ' + run, [[PDF, 'The Guide.pdf']]);
r = await publish(tab, p); got = (await fake('posts', SUB.cli)).find((q) => q.commentary === 'A guide ' + run);
ok('a PDF goes as a document with its name as the title', r.s === 200 && got && got.content.media && /^urn:li:document:/.test(got.content.media.id) && got.content.media.title === 'The Guide.pdf', got && got.content);
const ups = await fake('uploads', SUB.cli);
ok('every file was uploaded whole before the post', ups.length >= 4 && ups.every((f) => f.done && f.size > 0), ups);

// ---- who may press
p = await post({ client_id: cA }, 'Guarded ' + run);
r = await publish('', p); ok('signed out is 401', r.s === 401, r.s);
r = await publish('uns_app=' + 'c'.repeat(64), p); ok('a made-up session is 401', r.s === 401, r.s);
r = await publish(con, p); ok('a contractor is refused', r.s === 403, r.s);
r = await call(con, 'GET', '/posts/' + p + '/publish'); ok('a contractor cannot even look', r.s === 403, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await publish('', p, {}, { authorization: 'Bearer ' + tk }); ok('a Claude token is refused', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await publish(tab, p, {}, { 'x-uns': null }); ok('no x-uns header is refused', r.s === 403, r.s);
r = await publish(tab, p, {}, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
r = await call(tab, 'POST', '/posts/' + p + '/publish', undefined, {}, 'x'.repeat(150000)); ok('a 150 KB body is 413', r.s === 413, r.s);
r = await call(tab, 'POST', '/posts/' + p + '/publish', undefined, {}, '[1,2]'); ok('a body that is not an object is 400', r.s === 400, r.s);
r = await publish(tab, 'p_doesnotexist'); ok('an unknown post is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', '/posts/' + p + '/publish', {}); ok('PUT on publish is not a route', r.s === 404 || r.s === 405, r.s);
ok('none of that put anything live', row(p).status === 'approved' && !(await fake('posts', SUB.cli)).some((q) => q.commentary === 'Guarded ' + run));

// ---- the connection
sql("UPDATE linkedin_connections SET expires_at = '2020-01-01T00:00:00.000Z' WHERE owner_kind = 'client' AND owner_id = '" + cA + "'");
r = await publish(tab, p); ok('a connection that ran out: refused, connect again', r.s === 409 && /ran out/.test(r.j.error), r.j);
sql("UPDATE linkedin_connections SET expires_at = '2099-01-01T00:00:00.000Z', scope = 'openid,profile,email' WHERE owner_kind = 'client' AND owner_id = '" + cA + "'");
r = await publish(tab, p); ok('a connection without posting rights: refused', r.s === 409 && /Connect again/.test(r.j.error), r.j);
sql("UPDATE linkedin_connections SET scope = 'openid,profile,email,w_member_social' WHERE owner_kind = 'client' AND owner_id = '" + cA + "'");
sql("UPDATE posts SET li_started_at = '" + new Date().toISOString() + "' WHERE id = '" + p + "'");
r = await publish(tab, p); ok('while one press is still going out, another is refused', r.s === 409 && /already going out/.test(r.j.error), r.j);
r = await call(tab, 'PATCH', '/posts/' + p, { body: 'Sneaky edit while sending' }); ok('while it is going out, the text cannot be changed', r.s === 409 && /going out to LinkedIn/.test(r.j.error), r.j);
r = await call(tab, 'PATCH', '/posts/' + p, { status: 'published', url: 'https://www.linkedin.com/feed/update/urn:li:share:1/' }); ok('while it is going out, it cannot be marked published by hand', r.s === 409 && /going out to LinkedIn/.test(r.j.error), r.j);
sql("UPDATE posts SET li_started_at = '" + new Date(Date.now() - 11 * 60000).toISOString() + "' WHERE id = '" + p + "'");
r = await publish(tab, p); ok('a press stuck for over 10 minutes no longer blocks', r.s === 200, r.j);

// ---- LinkedIn says no, or the line drops
async function clientWith(sub) { const c = await client('Mode ' + sub); await connect('/linkedin/clients/' + c + '/connect', tab, sub); return c; }
const cFail = await clientWith('postfail' + run), cDrop = await clientWith('drop' + run), cUp = await clientWith('uploadfail' + run), cBad = await clientWith('badupload' + run), cExp = await clientWith('expired' + run);
p = await post({ client_id: cFail }, 'Will fail');
r = await publish(tab, p); x = row(p);
ok('LinkedIn says no: the post stays Approved and the reason is shown', r.s === 502 && /LinkedIn said no/.test(r.j.error) && /duplicate/.test(r.j.error) && x.status === 'approved' && !x.li_started_at && x.li_error, [r.j, x]);
ok('the reason never carries the access token', !/fakeat_/.test(r.j.error) && !/fakeat_/.test(x.li_error || ''), [r.j.error, x.li_error]);
r = await publish(tab, p); ok('after a clear no, pressing again is allowed (and fails the same way)', r.s === 502, r.s);
p = await post({ client_id: cExp }, 'Token dead');
r = await publish(tab, p); ok('LinkedIn no longer accepts the connection: told to connect again', r.s === 502 && /Connect again/.test(r.j.error) && row(p).status === 'approved', r.j);
p = await withFiles('Upload breaks', [[PNG, 'x.png']]);
sql("UPDATE posts SET client_id = '" + cUp + "' WHERE id = '" + p + "'");
r = await publish(tab, p); ok('an image upload LinkedIn refuses: nothing goes out, post stays Approved', r.s === 502 && row(p).status === 'approved' && (await fake('posts', 'uploadfail' + run)).length === 0, r.j);
p = await withFiles('Odd upload address', [[PNG, 'y.png']]);
sql("UPDATE posts SET client_id = '" + cBad + "' WHERE id = '" + p + "'");
r = await publish(tab, p); ok('an upload address that is not LinkedIn is never used', r.s === 502 && row(p).status === 'approved' && (await fake('posts', 'badupload' + run)).length === 0, r.j);
p = await post({ client_id: cDrop }, 'Line drops');
r = await publish(tab, p); x = row(p);
ok('the line drops after sending: we say we cannot tell, and hold it', r.s === 502 && /could not tell/.test(r.j.error) && x.status === 'approved' && x.li_unsure === 1, [r.j, x]);
r = await publish(tab, p); ok('a second press is refused until someone checks LinkedIn', r.s === 409 && /Check LinkedIn first/.test(r.j.error), r.j);
r = await info(tab, p); ok('the screen shows the same warning', r.j.can === false && r.j.unsure === true, r.j);
r = await publish(tab, p, { retry_unsure: 'yes' }); ok('the override must be exactly true', r.s === 409, r.s);
r = await publish(tab, p, { retry_unsure: true }); ok('after checking, a founder can press "Try again anyway"', r.s === 502 && /could not tell/.test(r.j.error), r.j);
ok('LinkedIn saw both tries (so the hold was right)', (await fake('posts', 'drop' + run)).length === 2);

// ---- nothing secret ever comes back
ok('no answer ever carried an access token', texts.every((t) => !/fakeat_/.test(t)), texts.find((t) => /fakeat_/.test(t)));
const dump = JSON.stringify(sqlRows("SELECT li_error FROM posts WHERE li_error IS NOT NULL"));
ok('no stored error carries an access token', !/fakeat_/.test(dump), dump);
done('publish now');
