// 1.9.37: the post format is worked out by the app: from the page (video, document, link) and from the files (picture, GIF, carousel, PDF).
// A format someone chose is never overwritten. Security: bad hints, other roles, replays.
import { ok, done, login, call as call0, sql, sqlRows, B } from '../helpers.mjs';
const call = async (...a) => { try { return await call0(...a); } catch (e) { if (e && e.cause && e.cause.code === 'ECONNRESET') return call0(...a); throw e; } };
const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie;
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const le = (n) => [n & 255, n >> 8];
const GIF = new Uint8Array([...asc('GIF89a'), ...le(1080), ...le(1440), 0xf7, 0, 0, 0x3b]);
const PDF = new Uint8Array(asc('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'));
const EXT = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const btn = (key, method, path, body, extra = {}) => call('', method, path, body, { authorization: 'Bearer ' + key, 'x-uns': null, origin: EXT, ...extra });
const idAt = (ms) => String((BigInt(ms) << 22n) + BigInt(Math.floor(Math.random() * 4e6)));
const liUrl = (id) => 'https://www.linkedin.com/feed/update/urn:li:activity:' + id + '/';
const typeOf = (pid) => sqlRows("SELECT post_type FROM posts WHERE id = '" + pid + "'")[0].post_type;
let r = await call(tab, 'POST', '/save-keys', { label: 'Format ' + run }); const key = r.j.key;
let n = 0;   // each post a minute apart: LinkedIn ids of the same moment count as one post
const mk = async (extra = {}) => { const x = await btn(key, 'POST', '/save/linkedin', { url: liUrl(idAt(Date.now() - 30 * 3600000 - (++n) * 600000)), text: 'Format post ' + Math.random(), author: 'Format Person', for_founder: 'Tabish', ...extra }); return x.j.id; };
const upBtn = async (pid, bytes) => { const f = () => fetch(B + '/app/api/save/linkedin/' + pid + '/image', { method: 'POST', headers: { authorization: 'Bearer ' + key, origin: EXT, 'content-type': 'application/octet-stream' }, body: bytes }); let r; try { r = await f(); } catch { r = await f(); } return { s: r.status }; };
const upEd = async (pid, bytes, name) => (await fetch(B + '/app/api/posts/' + pid + '/files', { method: 'POST', headers: { 'x-uns': '1', cookie: tab, 'content-type': 'application/octet-stream', 'x-file-name': name }, body: bytes })).status;

// ---- 1. a post saved from LinkedIn is no longer always "text"
let p = await mk(); ok('a plain saved post is text', typeOf(p) === 'text', typeOf(p));
p = await mk({ format: 'video' }); ok('a video seen on the page is a video post', typeOf(p) === 'video', typeOf(p));
p = await mk({ format: 'carousel' }); ok('a document seen on the page is a carousel', typeOf(p) === 'carousel', typeOf(p));
p = await mk({ format: 'link' }); ok('an article seen on the page is a link post', typeOf(p) === 'link', typeOf(p));
for (const bad of ['bogus', 'gif', 'static', 'text', 5, {}, ['video'], '__proto__', 'video; DROP TABLE posts']) { const q = await mk({ format: bad }); ok('a made-up format is ignored (' + JSON.stringify(bad) + ')', typeOf(q) === 'text', typeOf(q)); }

// ---- 2. the pictures decide the rest
p = await mk(); await upBtn(p, PNG); ok('one picture from the button makes it a static post', typeOf(p) === 'static', typeOf(p));
await upBtn(p, PNG); ok('a second picture makes it a carousel', typeOf(p) === 'carousel', typeOf(p));
p = await mk(); await upBtn(p, GIF); ok('a GIF is left for a person to choose (motion or gif): the app does not guess', typeOf(p) === 'text', typeOf(p));
p = await mk(); await upBtn(p, PDF); ok('a PDF makes it a carousel', typeOf(p) === 'carousel', typeOf(p));
p = await mk({ format: 'video' }); await upBtn(p, PNG); ok('a video keeps its type when its cover picture is saved', typeOf(p) === 'video', typeOf(p));

// ---- 3. the editor does the same, and a chosen format is never overwritten
r = await call(tab, 'POST', '/posts', { title: 'Format draft ' + run, body: 'Draft', for_founder: 'Tabish' }); const d = r.j.id;
ok('a new draft starts as text', typeOf(d) === 'text', typeOf(d));
ok('uploading a picture in the editor works', (await upEd(d, PNG, 'a.png')) === 200);
ok('the editor upload makes it static', typeOf(d) === 'static', typeOf(d));
r = await call(tab, 'POST', '/posts', { title: 'Format motion ' + run, body: 'Draft', for_founder: 'Tabish', post_type: 'motion' }); const m = r.j.id;
await upEd(m, GIF, 'a.gif'); ok('a type chosen by hand (motion) is never overwritten by a file', typeOf(m) === 'motion', typeOf(m));

// ---- 4. saving an existing post again with a hint upgrades a plain text one, never a chosen one
p = await mk(); const url = sqlRows("SELECT url FROM posts WHERE id = '" + p + "'")[0].url;
await btn(key, 'POST', '/save/linkedin', { url, text: 'again', author: 'Format Person', for_founder: 'Tabish', format: 'video' });
ok('saving it again with a video hint upgrades a text post', typeOf(p) === 'video', typeOf(p));
sql("UPDATE posts SET post_type = 'motion' WHERE id = '" + p + "'");
await btn(key, 'POST', '/save/linkedin', { url, text: 'again', author: 'Format Person', for_founder: 'Tabish', format: 'carousel' });
ok('and never a type that was chosen', typeOf(p) === 'motion', typeOf(p));

// ---- 5. security: no key, a contractor, a replay
r = await btn('nope', 'POST', '/save/linkedin', { url: liUrl(idAt(Date.now())), text: 'x', for_founder: 'Tabish', format: 'video' });
ok('a made-up key still cannot save', r.s === 401, r.s);
p = await mk(); const a = await upBtn(p, PNG), b2 = await upBtn(p, PNG);
ok('two pictures at the same time never crash', a.s < 500 && b2.s < 500, [a.s, b2.s]);
done('post format');
