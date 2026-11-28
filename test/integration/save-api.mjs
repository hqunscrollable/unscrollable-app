// 1.9.10: Save to UNS. A founder makes a button key in My account; the Chrome button uses only that key to save a LinkedIn post and its images.
import { ok, done, login, call as call0, sqlRows, B } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };

const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const EXT = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
// what the button sends: its key, no cookie, no x-uns header, the extension's own origin
const btn = (key, method, path, body, extra = {}, raw) => call('', method, path, body, { authorization: 'Bearer ' + key, 'x-uns': null, origin: EXT, ...extra }, raw);
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const img = async (key, pid, bytes, extra = {}) => { const h = { authorization: 'Bearer ' + key, origin: EXT, 'content-type': 'application/octet-stream', ...extra }; for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  const f = () => fetch(B + '/app/api/save/linkedin/' + pid + '/image', { method: 'POST', headers: h, body: bytes }); let r; try { r = await f(); } catch (e) { r = await f(); } return r.status; };
const idAt = (ms) => String((BigInt(ms) << 22n) + BigInt(Math.floor(Math.random() * 4e6)));
const liUrl = (id) => 'https://www.linkedin.com/feed/update/urn:li:activity:' + id + '/';

// ---- the key
let r = await call(tab, 'POST', '/save-keys', { label: 'Office <b>Chrome</b>' });
ok('a founder makes a button key, shown once', r.s === 200 && /^uk_[0-9a-f]{64}$/.test(r.j.key) && r.j.id, r.j);
const key = r.j.key, keyId = r.j.id;
r = await call(tab, 'GET', '/save-keys');
ok('the list shows the key by name, never the key itself', r.s === 200 && r.j.keys.some((k) => k.id === keyId && k.label === 'Office <b>Chrome</b>') && !JSON.stringify(r.j).includes(key), r.j);
ok('only a hash of the key is kept', !JSON.stringify(sqlRows("SELECT * FROM save_keys WHERE id = '" + keyId + "'")).includes(key));
for (const [label, ck, extra] of [['signed out', '', {}], ['a contractor', con, {}], ['no x-uns header', tab, { 'x-uns': null }], ['a foreign origin', tab, { origin: 'https://evil.example' }]]) {
  r = await call(ck, 'POST', '/save-keys', { label: 'x' }, extra); ok(label + ' cannot make a key', r.s === 401 || r.s === 403, r.s);
}
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/save-keys', { label: 'x' }, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot make a key', r.s === 403, r.s);
r = await call('', 'GET', '/save/whose', undefined, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot use the button routes', r.s === 401, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');

// ---- the key opens the button routes and nothing else
r = await btn(key, 'GET', '/save/whose');
ok('the button gets the people to choose from', r.s === 200 && r.j.me === 'Tabish' && r.j.founders.includes('Ali') && Array.isArray(r.j.clients), r.j);
r = await btn(key, 'GET', '/delivery'); ok('the key cannot read the app', r.s === 401, r.s);
r = await btn(key, 'POST', '/posts', { title: 'x', for_founder: 'Tabish' }); ok('the key cannot make posts the normal way', r.s === 401 || r.s === 403, r.s);
r = await btn('uk_' + '0'.repeat(64), 'GET', '/save/whose'); ok('a made-up key is refused', r.s === 401, r.s);
r = await call(tab, 'GET', '/save/whose'); ok('a signed-in cookie alone is not enough for the button routes', r.s === 401, r.s);

// ---- saving a post
const cid = (await call(tab, 'POST', '/clients', { name: 'Save Client ' + run, owner: 'Tabish' })).j.id;
const t0 = Date.now() - 2 * 3600000, id1 = idAt(t0);
r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(id1), text: 'Hook line\n<script>alert(1)</script>', author: 'Ali Hamza' });
ok('a LinkedIn post is saved, whose it is guessed from the name', r.s === 200 && r.j.id && r.j.created === true && r.j.whose.for_founder === 'Ali', r.j);
const p1 = r.j.id;
let row = sqlRows("SELECT status, for_founder, body, published_at, logged, numbers_nudged_at, title FROM posts WHERE id = '" + p1 + "'")[0];
ok('it is live, at the moment from its id, with its text kept as text', row.status === 'published' && row.for_founder === 'Ali' && row.body === 'Hook line\n<script>alert(1)</script>' && Math.abs(Date.parse(row.published_at) - t0) < 5000 && row.logged === 1, row);
ok('a post saved within a day still gets the numbers reminder', row.numbers_nudged_at === null, row);
r = await btn(key, 'POST', '/save/linkedin', { url: 'https://www.linkedin.com/posts/ali_x-activity-' + id1 + '-Ab', text: 'Other words', author: 'Ali Hamza' });
ok('saving the same post again finds it, nothing doubles', r.s === 200 && r.j.id === p1 && r.j.created === false && sqlRows("SELECT body FROM posts WHERE id = '" + p1 + "'")[0].body.startsWith('Hook line'), r.j);
const id2 = idAt(Date.now() - 40 * 86400000);
r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(id2), text: 'Who wrote me?', author: 'Somebody Unknown' });
ok('an unknown author asks whose post it is', r.s === 400 && r.j.needs_whose === true, r.j);
r = await btn(key, 'POST', '/save/linkedin', { url: liUrl(id2), text: 'Who wrote me?', author: 'Somebody Unknown', client_id: cid });
ok('with a client picked, it saves as theirs', r.s === 200 && sqlRows("SELECT client_id, numbers_nudged_at FROM posts WHERE id = '" + r.j.id + "'")[0].client_id === cid, r.j);
ok('an old post gets no reminder', sqlRows("SELECT numbers_nudged_at FROM posts WHERE id = '" + r.j.id + "'")[0].numbers_nudged_at === 'logged');
for (const [b, why] of [[{ url: 'https://evil.example/urn:li:activity:' + idAt(t0) }, 'not LinkedIn'], [{ url: 'https://www.linkedin.com/in/x' }, 'a profile'], [{ url: liUrl(idAt(t0)), text: 5, for_founder: 'Ali' }, 'text that is not text'],
  [{ url: liUrl(idAt(t0)), for_founder: 'Nobody' }, 'an unknown founder'], [{ url: liUrl(idAt(t0)), client_id: 'cl_nope' }, 'an unknown client']]) {
  r = await btn(key, 'POST', '/save/linkedin', b); ok('save refused: ' + why, r.s === 400 || r.s === 404, [r.s, r.j]);
}
r = await btn(key, 'POST', '/save/linkedin', undefined, {}, 'x'.repeat(150000)); ok('a 150 KB body is 413', r.s === 413, r.s);
const id3 = idAt(Date.now() - 86400000);
const [d1, d2] = await Promise.all([1, 2].map(() => btn(key, 'POST', '/save/linkedin', { url: liUrl(id3), for_founder: 'Mehak' })));
ok('a double press saves the post once', sqlRows("SELECT COUNT(*) AS n FROM posts WHERE url LIKE '%" + id3 + "%'")[0].n === 1, [d1.s, d2.s]);

// ---- images
ok('an image is added to the saved post', (await img(key, p1, PNG)) === 200);
ok('the post has its image', sqlRows("SELECT COUNT(*) AS n FROM post_files WHERE post_id = '" + p1 + "'")[0].n === 1);
const draft = (await call(tab, 'POST', '/posts', { title: 'Draft ' + run, body: 'x', for_founder: 'Ali' })).j.id;
ok('the key cannot add images to a draft', (await img(key, draft, PNG)) === 409);
ok('an unknown post is 404', (await img(key, 'po_nothere', PNG)) === 404);
ok('a file that is not an image is refused', (await img(key, p1, new Uint8Array(asc('<svg onload=alert(1)>')))) === 415);
ok('no key, no image', (await img('', p1, PNG, { authorization: null })) === 401);

// ---- revoking
r = await call(tab, 'DELETE', '/save-keys/' + keyId); ok('a key can be switched off', r.s === 200, r.s);
r = await btn(key, 'GET', '/save/whose'); ok('a switched-off key stops working at once', r.s === 401, r.s);
const ali = (await login('ali')).cookie;
const k2 = (await call(tab, 'POST', '/save-keys', { label: 'two' })).j;
r = await call(ali, 'DELETE', '/save-keys/' + k2.id); ok("Ali cannot switch off Tabish's key", r.s === 404, r.s);
r = await btn(k2.key, 'GET', '/save/whose'); ok('so it still works', r.s === 200, r.s);

done('save to UNS');
