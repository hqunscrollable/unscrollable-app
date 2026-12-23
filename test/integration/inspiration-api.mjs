// 1.9.12: Inspiration. The button saves any LinkedIn post we like; the app lists them, tags them, and turns one into a draft.
import { ok, done, login, call as call0, sqlRows, B } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const EXT = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const btn = (key, method, path, body, extra = {}, raw) => call('', method, path, body, { authorization: 'Bearer ' + key, 'x-uns': null, origin: EXT, ...extra }, raw);
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const img = async (key, iid, bytes) => { const f = () => fetch(B + '/app/api/save/inspiration/' + iid + '/image', { method: 'POST', headers: { authorization: 'Bearer ' + key, origin: EXT, 'content-type': 'application/octet-stream' }, body: bytes }); let r; try { r = await f(); } catch (e) { r = await f(); } return r.status; };
const idAt = (ms) => String((BigInt(ms) << 22n) + BigInt(Math.floor(Math.random() * 4e6)));
const liUrl = (id) => 'https://www.linkedin.com/feed/update/urn:li:activity:' + id + '/';
const key = (await call(tab, 'POST', '/save-keys', { label: 'insp ' + run })).j.key;

// ---- saving from the button
const id1 = idAt(Date.now() - 3 * 86400000);
let r = await btn(key, 'POST', '/save/inspiration', { url: liUrl(id1), text: 'A <b>great</b> hook\nline two', author: 'Jane Stranger' });
ok('a post we like is saved to Inspiration', r.s === 200 && r.j.id && r.j.created === true, r.j);
const i1 = r.j.id;
let row = sqlRows("SELECT author, text, url, posted_at, saved_by FROM inspiration WHERE id = '" + i1 + "'")[0];
ok('with its author, text as typed, link, exact time and who saved it', row.author === 'Jane Stranger' && row.text === 'A <b>great</b> hook\nline two' && row.url === liUrl(id1) && row.posted_at && row.saved_by === 'Tabish', row);
ok('it is not one of our posts', sqlRows("SELECT COUNT(*) AS n FROM posts WHERE url LIKE '%" + id1 + "%'")[0].n === 0);
r = await btn(key, 'POST', '/save/inspiration', { url: 'https://www.linkedin.com/posts/jane_x-activity-' + id1 + '-Ab', text: 'other' });
ok('saving it again finds it, nothing doubles', r.s === 200 && r.j.id === i1 && r.j.created === false && sqlRows("SELECT COUNT(*) AS n FROM inspiration WHERE url LIKE '%" + id1 + "%'")[0].n === 1, r.j);
ok('an image is added to it', (await img(key, i1, PNG)) === 200);
ok('a file that is not an image is refused', (await img(key, i1, new Uint8Array(asc('%PDF-1.4 hi')))) === 415);
ok('an unknown inspiration is 404', (await img(key, 'in_nothere', PNG)) === 404);
for (const [b, why] of [[{ url: 'https://evil.example/urn:li:activity:' + idAt(Date.now()) }, 'not LinkedIn'], [{ url: 'https://www.linkedin.com/in/x' }, 'a profile'], [{ url: liUrl(idAt(Date.now())), text: ['x'] }, 'text that is not text']]) {
  r = await btn(key, 'POST', '/save/inspiration', b); ok('refused: ' + why, r.s === 400, [r.s, r.j]);
}
r = await btn(key, 'POST', '/save/inspiration', undefined, {}, 'x'.repeat(150000)); ok('a 150 KB body is 413', r.s === 413, r.s);
r = await btn('uk_' + '0'.repeat(64), 'POST', '/save/inspiration', { url: liUrl(idAt(Date.now())) }); ok('a made-up key is refused', r.s === 401, r.s);
r = await call(tab, 'POST', '/save/inspiration', { url: liUrl(idAt(Date.now())) }); ok('a cookie alone cannot use the button route', r.s === 401, r.s);
const id2 = idAt(Date.now() - 86400000);
await Promise.all([1, 2].map(() => btn(key, 'POST', '/save/inspiration', { url: liUrl(id2), text: 'twice' })));
ok('a double press saves it once', sqlRows("SELECT COUNT(*) AS n FROM inspiration WHERE url LIKE '%" + id2 + "%'")[0].n === 1);

// ---- the app
r = await call(tab, 'GET', '/inspiration');
const listed = r.j && r.j.items && r.j.items.find((x) => x.id === i1);
ok('founders see the list with images', r.s === 200 && listed && listed.files.length === 1 && listed.author === 'Jane Stranger', r.j && r.j.items && r.j.items.slice(0, 1));
r = await call(tab, 'GET', '/inspiration/' + i1 + '/files/' + listed.files[0].id);
ok('the image opens for a founder', r.s === 200, r.s);
r = await call(tab, 'PATCH', '/inspiration/' + i1, { tag: 'hook', note: 'Steal this <i>opening</i>' });
ok('a tag and a note are saved', r.s === 200 && sqlRows("SELECT tag, note FROM inspiration WHERE id = '" + i1 + "'")[0].tag === 'hook', r.j);
for (const [b, why] of [[{ tag: 'meme' }, 'an unknown tag'], [{ note: 'x'.repeat(501) }, 'a long note'], [{ text: 'rewrite' }, 'changing the saved text']]) {
  r = await call(tab, 'PATCH', '/inspiration/' + i1, b); ok('refused: ' + why, r.s === 400, [r.s, r.j]);
}
for (const [label, ck] of [['signed out', ''], ['a contractor', con]]) {
  const a = await call(ck, 'GET', '/inspiration'), b = await call(ck, 'PATCH', '/inspiration/' + i1, { tag: 'topic' });
  ok(label + ' cannot read or change it', [401, 403].includes(a.s) && [401, 403].includes(b.s), [a.s, b.s]);
}
for (const [label, extra] of [['no x-uns header', { 'x-uns': null }], ['a foreign origin', { origin: 'https://evil.example' }]]) {
  r = await call(tab, 'PATCH', '/inspiration/' + i1, { tag: 'topic' }, extra); ok(label + ' cannot change it', r.s === 403, r.s);
}
ok('none of those changed the tag', sqlRows("SELECT tag FROM inspiration WHERE id = '" + i1 + "'")[0].tag === 'hook');
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'GET', '/inspiration', undefined, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot read it', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');

// ---- use it: a new draft, linked back
const cid = (await call(tab, 'POST', '/clients', { name: 'Insp client ' + run, owner: 'Tabish' })).j.id;
r = await call(tab, 'POST', '/inspiration/' + i1 + '/use', { client_id: cid });
ok('Use this starts a client draft linked to the idea', r.s === 200 && r.j.id && sqlRows("SELECT inspiration_id FROM posts WHERE id = '" + r.j.id + "'")[0].inspiration_id === i1, r.j);
const d = sqlRows("SELECT status, client_id, title, body FROM posts WHERE id = '" + r.j.id + "'")[0];
ok('it is a draft for that client, titled from the idea, with an empty text', d.status === 'draft' && d.client_id === cid && /Jane Stranger/.test(d.title) && d.body === '', d);
r = await call(tab, 'POST', '/inspiration/' + i1 + '/use', { for_founder: 'Mehak' });
ok('it can be used again for one of us', r.s === 200, r.j);
r = await call(tab, 'GET', '/inspiration');
ok('the list shows how often an idea was used', r.j.items.find((x) => x.id === i1).used === 2, r.j.items.find((x) => x.id === i1));
r = await call(tab, 'POST', '/inspiration/' + i1 + '/use', {}); ok('Use this needs whose post', r.s === 400, r.j);
r = await call(tab, 'POST', '/inspiration/in_nothere/use', { for_founder: 'Ali' }); ok('an unknown idea is 404', r.s === 404, r.s);
r = await call(con, 'POST', '/inspiration/' + i1 + '/use', { for_founder: 'Ali' }); ok('a contractor cannot use it', r.s === 403, r.s);

// ---- it never leaks to a client or into our numbers
const url = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url, token = url.split('#')[1];
const door = JSON.stringify((await call('', 'GET', '/door', undefined, { 'x-door': token })).j);
ok('the client door never shows inspiration', !door.includes('Jane Stranger') && !door.includes('great'), door.slice(0, 120));
const an = JSON.stringify((await call(tab, 'GET', '/analytics')).j);
ok('Analytics never counts inspiration as our posts', !an.includes(id1));

// ---- 1.9.22: rows with a small visual, and the big view at LinkedIn size
const getF = async (p) => { const x = await fetch(B + p, { headers: { cookie: tab } }); return { s: x.status, t: await x.text() }; };
const boot = await getF('/app/js/boot.js'), sw = await getF('/app/sw.js'), ins = await getF('/app/js/inspire.js'), nv = await getF('/app/js/insview.js');
ok('1.9.22: the row rules file is served and loads before inspire.js and after feed.js', nv.s === 200 && /UNSInsp/.test(nv.t) && boot.t.indexOf("'insview.js'") > boot.t.indexOf("'feed.js'") && boot.t.indexOf("'insview.js'") < boot.t.indexOf("'inspire.js'"));
ok('1.9.22: the offline cache lists it', /\/app\/js\/insview\.js/.test(sw.t));
ok('1.9.22: the list is rows, not a two-column grid', /ins-list/.test(ins.t) && /ins-row/.test(ins.t) && !/grid g2/.test(ins.t));
ok('1.9.22: the visual opens the big view, built by the LinkedIn feed card (DOM only)', /data-act="inspview"/.test(ins.t) && /UNSFeed\.card/.test(ins.t) && /window\.UNSInsp/.test(ins.t) && /N\.feedFiles\(/.test(ins.t));
ok('1.9.22: the big view adds no text as HTML', !/\.innerHTML\s*=/.test(ins.t.slice(ins.t.indexOf('function openBig'), ins.t.indexOf('function openBig') + 3000)));
r = await call(tab, 'GET', '/inspiration'); const it1 = r.j.items.find((x) => x.id === i1);
ok('1.9.22: the list gives each image its id, width and height, and never its storage key', it1 && it1.files.length >= 1 && it1.files.every((f) => typeof f.id === 'string' && 'w' in f && 'h' in f && !('r2_key' in f)), it1 && it1.files);
const f1 = it1.files[0];
let fr = await fetch(B + '/app/api/inspiration/' + i1 + '/files/' + f1.id, { headers: { cookie: tab } });
ok('1.9.22: the big view image loads for a founder', fr.status === 200 && /^image\//.test(fr.headers.get('content-type') || ''), fr.status);
fr = await fetch(B + '/app/api/inspiration/' + i1 + '/files/' + f1.id); ok('1.9.22: the image is 401 signed out', fr.status === 401, fr.status);
fr = await fetch(B + '/app/api/inspiration/' + i1 + '/files/' + f1.id, { headers: { cookie: con } }); ok('1.9.22: the image is 403 for a contractor', fr.status === 403, fr.status);
fr = await fetch(B + '/app/api/inspiration/' + i1 + '/files/' + f1.id, { headers: { 'x-door': token } }); ok('1.9.22: a client door token cannot load it', fr.status === 401 || fr.status === 403, fr.status);
fr = await fetch(B + '/app/api/inspiration/in_nothere/files/' + f1.id, { headers: { cookie: tab } }); ok('1.9.22: an image under the wrong idea is 404', fr.status === 404, fr.status);
fr = await fetch(B + '/app/api/inspiration/' + i1 + '/files/..%2F..%2Fx', { headers: { cookie: tab } }); ok('1.9.22: a made-up file path is refused', fr.status === 404 || fr.status === 400, fr.status);

// ---- removing
r = await call(tab, 'DELETE', '/inspiration/' + i1); ok('an idea can be removed', r.s === 200, r.s);
r = await call(tab, 'GET', '/inspiration'); ok('and it leaves the list', !r.j.items.some((x) => x.id === i1));
r = await btn(key, 'POST', '/save/inspiration', { url: liUrl(id1) }); ok('saving a removed idea again brings it back', r.s === 200 && r.j.id === i1, r.j);

// ---- 1.9.51: favourites, people, a profile link, and the whole list
const who = 'Fav Person ' + run;
const id3 = idAt(Date.now() - 2 * 86400000), id4 = idAt(Date.now() - 3600000);
r = await btn(key, 'POST', '/save/inspiration', { url: liUrl(id3), text: 'star me', author: who, author_url: 'https://www.linkedin.com/in/fav-person/?trk=x' });
const i3 = r.j.id;
ok('1.9.51: the profile link is kept, cleaned', sqlRows("SELECT author_url FROM inspiration WHERE id = '" + i3 + "'")[0].author_url === 'https://www.linkedin.com/in/fav-person/');
r = await btn(key, 'POST', '/save/inspiration', { url: liUrl(id4), text: 'no link', author: who, author_url: 'https://evil.example/in/x' });
const i4 = r.j.id;
ok('1.9.51: a foreign profile link is dropped, the post still saves', r.s === 200 && sqlRows("SELECT author_url FROM inspiration WHERE id = '" + i4 + "'")[0].author_url === null);
await btn(key, 'POST', '/save/inspiration', { url: liUrl(id4), author: who, author_url: 'https://www.linkedin.com/in/fav-person/' });
ok('1.9.51: saving again fills a missing profile link', sqlRows("SELECT author_url FROM inspiration WHERE id = '" + i4 + "'")[0].author_url === 'https://www.linkedin.com/in/fav-person/');

r = await call(tab, 'PATCH', '/inspiration/' + i3, { fav: true });
ok('1.9.51: a post can be starred', r.s === 200 && sqlRows("SELECT fav FROM inspiration WHERE id = '" + i3 + "'")[0].fav === 1, r.j);
r = await call(tab, 'PATCH', '/inspiration/' + i3, { fav: 'yes' }); ok('1.9.51: a star is only true or false', r.s === 400, r.s);
r = await call(tab, 'POST', '/inspiration/people', { name: who, fav: true });
ok('1.9.51: a person can be starred', r.s === 200, r.j);
await Promise.all([1, 2].map(() => call(tab, 'POST', '/inspiration/people', { name: who.toUpperCase(), fav: true })));
ok('1.9.51: pressing twice keeps one row', sqlRows("SELECT COUNT(*) AS n FROM inspiration_people WHERE name_key = '" + who.toLowerCase() + "'")[0].n === 1);
r = await call(tab, 'GET', '/inspiration');
const l3 = r.j.items.find((x) => x.id === i3);
ok('1.9.51: the list says which posts and people are starred', l3 && l3.fav === true && l3.author_url && r.j.fav_people.includes(who.toLowerCase()), [l3, r.j.fav_people]);
r = await call(tab, 'POST', '/inspiration/people', { name: 'Nobody We Saved ' + run, fav: true }); ok('1.9.51: a person with no saved post cannot be starred', r.s === 404, r.s);
for (const [b, why] of [[{ fav: true }, 'no name'], [{ name: 'x'.repeat(121), fav: true }, 'a huge name'], [{ name: who, fav: 1 }, 'a number as the star']]) {
  r = await call(tab, 'POST', '/inspiration/people', b); ok('1.9.51: refused: ' + why, r.s === 400, [r.s, r.j]);
}
r = await call(tab, 'POST', '/inspiration/people', { name: "' OR 1=1; DROP TABLE inspiration;--", fav: true });
ok('1.9.51: SQL in a name does nothing', r.s === 404 && sqlRows('SELECT COUNT(*) AS n FROM inspiration')[0].n > 0, r.s);
for (const [label, ck] of [['signed out', ''], ['a contractor', con]]) {
  const a = await call(ck, 'POST', '/inspiration/people', { name: who, fav: false });
  ok('1.9.51: ' + label + ' cannot star a person', [401, 403].includes(a.s), a.s);
}
for (const [label, extra] of [['no x-uns header', { 'x-uns': null }], ['a foreign origin', { origin: 'https://evil.example' }]]) {
  r = await call(tab, 'POST', '/inspiration/people', { name: who, fav: false }, extra); ok('1.9.51: ' + label + ' cannot star a person', r.s === 403, r.s);
}
const tk2 = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/inspiration/people', { name: who, fav: false }, { authorization: 'Bearer ' + tk2 }); ok('1.9.51: a Claude token cannot star a person', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await btn(key, 'POST', '/inspiration/people', { name: who, fav: false }); ok('1.9.51: the button key cannot star a person', r.s === 401 || r.s === 403, r.s);
ok('1.9.51: none of those unstarred them', sqlRows("SELECT COUNT(*) AS n FROM inspiration_people WHERE name_key = '" + who.toLowerCase() + "'")[0].n === 1);
r = await call(tab, 'POST', '/inspiration/people', { name: who, fav: false });
ok('1.9.51: a person can be unstarred', r.s === 200 && sqlRows("SELECT COUNT(*) AS n FROM inspiration_people WHERE name_key = '" + who.toLowerCase() + "'")[0].n === 0, r.j);
const dr = JSON.stringify((await call('', 'GET', '/door', undefined, { 'x-door': token })).j);
ok('1.9.51: the client door never shows favourites or people', !dr.includes(who) && !dr.includes('fav-person'));

done('inspiration');
