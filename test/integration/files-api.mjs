// Post files (1.8.5): upload images and PDFs to a draft, serve them to founders and through the approval link, and the attack list.
import { ok, done, login, call, B } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie, con = await login('contractor1');
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...asc('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const PDF = new Uint8Array(asc('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 200 250]/Parent 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'));
async function up(cookie, pid, bytes, name = 'photo.png', extra = {}) {
  const h = { 'x-uns': '1', cookie, 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(name), ...extra };
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  const r = await fetch(B + '/app/api/posts/' + pid + '/files', { method: 'POST', headers: h, body: bytes });
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  return { s: r.status, j };
}
const raw = async (path, cookie = tab) => { const r = await fetch(B + '/app/api' + path, { headers: { cookie } }); return { s: r.status, h: r.headers, b: new Uint8Array(await r.arrayBuffer()) }; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
let r = await call(tab, 'POST', '/clients', { name: 'Files client ' + Date.now(), owner: 'Ali' }); const cid = r.j.id;
const mk = async (b = 'Post text') => (await call(tab, 'POST', '/posts', { title: 'Files ' + Date.now(), body: b, client_id: cid })).j.id;
const pid = await mk();

// ---- who may upload
r = await up('', pid, PNG); ok('signed out cannot upload', r.s === 401, r.s);
r = await up(con.cookie, pid, PNG); ok('contractor cannot upload', r.s === 403, r.s);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await up('', pid, PNG, 'x.png', { authorization: 'Bearer ' + cl }); ok('Claude token cannot upload', r.s === 403, r.s);
r = await raw('/posts/' + pid + '/files/pf_x', ''); ok('signed out cannot read a file', r.s === 401, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await up(tab, pid, PNG, 'x.png', { 'x-uns': null }); ok('upload without x-uns header is 403', r.s === 403, r.s);
r = await up(tab, pid, PNG, 'x.png', { origin: 'https://evil.example' }); ok('upload from a foreign origin is 403', r.s === 403, r.s);
r = await up(tab, 'po_nope', PNG); ok('upload to a missing post is 404', r.s === 404, r.s);

// ---- type checks by content, size, names
r = await up(tab, pid, PNG, 'cover.png', { 'x-image-w': '1080', 'x-image-h': '1350' }); const f1 = r.j && r.j.id;
ok('a PNG is accepted, with its size hint', r.s === 200 && /^pf_/.test(f1) && r.j.kind === 'image' && r.j.mime === 'image/png' && r.j.w === 1080 && r.j.h === 1350, r);
r = await up(tab, pid, JPG, 'second.jpg'); const f2 = r.j && r.j.id; ok('a JPG is accepted', r.s === 200 && r.j.mime === 'image/jpeg', r);
for (const [b, n, why] of [[new Uint8Array(asc('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), 'logo.svg', 'SVG'], [new Uint8Array(asc('<!doctype html><script>alert(1)</script>')), 'cute.png', 'HTML named .png'], [new Uint8Array(asc('MZ\x90\x00\x03')), 'photo.jpg', 'a program named .jpg'], [new Uint8Array(asc('PK\x03\x04zip')), 'deck.pdf', 'a zip named .pdf']])
  { r = await up(tab, pid, b, n); ok(why + ' is refused (415)', r.s === 415, r.s); }
r = await up(tab, pid, new Uint8Array(0)); ok('an empty file is refused', r.s === 400 || r.s === 415, r.s);
const big = new Uint8Array(15 * 1024 * 1024 + 1); big.set(PNG);
r = await up(tab, pid, big, 'huge.png'); ok('a file over 15 MB is refused (413)', r.s === 413, r.s);
r = await up(tab, pid, PNG, '<img src=x onerror=alert(1)>\r\nSet-Cookie: a=b; ../../evil.png'); const fx = r.j && r.j.id;
ok('a hostile file name is cleaned, not refused', r.s === 200 && !/[<>\r\n"]/.test(r.j.name) && !r.j.name.includes('/'), r.j);
r = await up(tab, pid, PNG, 'bad-size.png', { 'x-image-w': '99999', 'x-image-h': 'abc' }); ok('silly size hints are ignored, the real size is read from the file', r.s === 200 && r.j.w === 1080 && r.j.h === 1350, r.j); const fbad = r.j.id;
r = await up(tab, pid, PDF, 'deck.pdf'); ok('a PDF cannot join images (409)', r.s === 409, r.s);

// ---- 1.9.1.1: the size comes from the file itself, so a portrait GIF is never shown as a wide box
{
  const g = await mk(), le = (n) => [n & 255, n >> 8];
  const GIF34 = new Uint8Array([...asc('GIF89a'), ...le(1080), ...le(1440), 0xf7, 0, 0, 0x3b]);
  r = await up(tab, g, GIF34, 'shoutouts.gif'); ok('a GIF sent with no size hint still saves its real size', r.s === 200 && r.j.mime === 'image/gif' && r.j.w === 1080 && r.j.h === 1440, r.j);
  r = await up(tab, g, GIF34, 'lie.gif', { 'x-image-w': '1920', 'x-image-h': '1080' }); ok('a wrong size hint loses to the real size', r.s === 200 && r.j.w === 1080 && r.j.h === 1440, r.j);
  r = await up(tab, g, JPG, 'nohead.jpg', { 'x-image-w': '800', 'x-image-h': '600' }); ok('when the file has no readable size, a sane hint is still used', r.s === 200 && r.j.w === 800 && r.j.h === 600, r.j);
  r = await up(tab, g, new Uint8Array([...asc('GIF89a'), ...le(65535), ...le(65535), 0, 0, 0]), 'giant.gif'); ok('a GIF claiming a giant size saves no size, not a 500', r.s === 200 && r.j.w === null && r.j.h === null, r.j);
  r = await call(tab, 'GET', '/posts/' + g); ok('the post lists the real sizes', r.j.files[0].w === 1080 && r.j.files[0].h === 1440, r.j.files);
}

// ---- reading back
r = await raw('/posts/' + pid + '/files/' + f1); ok('founders get the exact bytes back with the real type', r.s === 200 && same(r.b, PNG) && r.h.get('content-type') === 'image/png' && r.h.get('x-content-type-options') === 'nosniff', r.s);
ok('the image is shown inline', /^inline/.test(r.h.get('content-disposition') || ''));
r = await raw('/posts/' + pid + '/files/' + f1, ali); ok('another founder can read it too', r.s === 200);
r = await raw('/posts/' + pid + '/files/' + f1, con.cookie); ok('contractor cannot read it', r.s === 403);
const other = await mk(); r = await raw('/posts/' + other + '/files/' + f1); ok('a file cannot be read through another post', r.s === 404, r.s);
r = await raw('/posts/' + pid + '/files/pf_nope'); ok('a missing file is 404', r.s === 404);
for (const bad of ["pf_1' OR '1'='1", '..%2F..%2Fsecret']) { r = await raw('/posts/' + pid + '/files/' + bad); ok('odd file id is 404, never 500', r.s === 404, r.s); }
r = await call(tab, 'GET', '/posts/' + pid); const list = r.j.files;
ok('the post lists its files in order, with no storage keys', list.length === 4 && list[0].id === f1 && list.every(f => !('key' in f) && !('r2_key' in f)), list);
r = await call(tab, 'GET', '/delivery'); const dp = r.j.posts.find(p => p.id === pid);
ok('the post list shows the files too', dp && dp.files.length === 4 && dp.files[0].id === f1, dp && dp.files);

// ---- order and removing
r = await call(tab, 'PATCH', '/posts/' + pid + '/files/' + f2, { position: 0 }); ok('a file can be moved to the front', r.s === 200, r);
r = await call(tab, 'GET', '/posts/' + pid); ok('the new order is saved', r.j.files[0].id === f2 && r.j.files[1].id === f1, r.j.files.map(f => f.id));
for (const v of [-1, 'x', 1.5, null, 999]) { r = await call(tab, 'PATCH', '/posts/' + pid + '/files/' + f2, { position: v }); ok('position ' + JSON.stringify(v) + ' gives 200 or 400, never 500', r.s === 200 || r.s === 400, r.s); }
r = await call(tab, 'DELETE', '/posts/' + pid + '/files/' + fbad); ok('a file can be removed', r.s === 200);
r = await raw('/posts/' + pid + '/files/' + fbad); ok('and it is gone', r.s === 404);
r = await call(tab, 'DELETE', '/posts/' + pid + '/files/' + fbad); ok('removing twice is 404', r.s === 404);

// ---- PDF posts
const pdfPost = await mk(); r = await up(tab, pdfPost, PDF, 'Playbook.pdf'); const fp = r.j && r.j.id;
ok('a PDF is accepted on a post with no images', r.s === 200 && r.j.kind === 'pdf', r);
r = await raw('/posts/' + pdfPost + '/files/' + fp); ok('the PDF is served as a download, not opened in the page', r.s === 200 && r.h.get('content-type') === 'application/pdf' && /^attachment/.test(r.h.get('content-disposition') || ''));
r = await up(tab, pdfPost, PDF, 'second.pdf'); ok('a second PDF is refused', r.s === 409);
r = await up(tab, pdfPost, PNG, 'img.png'); ok('an image cannot join a PDF', r.s === 409);

// ---- the image limit holds even with uploads at once
const lim = await mk(); const many = await Promise.all(Array.from({ length: 24 }, (_, i) => up(tab, lim, PNG, 'p' + i + '.png')));
r = await call(tab, 'GET', '/posts/' + lim); ok('24 uploads at once never go past 20 images', r.j.files.length === 20 && many.filter(x => x.s === 200).length === 20 && many.every(x => x.s === 200 || x.s === 409), [r.j.files.length, many.map(x => x.s).join(',')]);

// ---- drafts keep their own files; files are frozen once sent for approval
r = await call(tab, 'PATCH', '/posts/' + pid, { body: 'Post text, edited' }); r = await call(tab, 'GET', '/posts/' + pid);
ok('a new draft carries the files over', r.j.post.version === 2 && r.j.files.length === 3, r.j.files.length);
const v2 = r.j.files.map(f => f.id); ok('draft 2 files have their own ids', !v2.includes(f2));
r = await call(tab, 'DELETE', '/posts/' + pid + '/files/' + v2[0]); r = await call(tab, 'GET', '/posts/' + pid);
ok('removing a file from draft 2 leaves the other files', r.j.files.length === 2);
ok('draft 1 still has its 3 files', (r.j.versions.find(v => v.n === 1) || {}).files === 3, r.j.versions);
r = await raw('/posts/' + pid + '/files/' + f2); ok('draft 1 files can still be read by founders', r.s === 200, r.s);
r = await call(tab, 'PATCH', '/posts/' + pid, { status: 'review' });
r = await up(tab, pid, PNG); ok('no uploads while the draft waits for approval (409)', r.s === 409, r.s);
r = await call(tab, 'DELETE', '/posts/' + pid + '/files/' + v2[1]); ok('no removing while it waits for approval', r.s === 409, r.s);
r = await call(tab, 'PATCH', '/posts/' + pid + '/files/' + v2[1], { position: 0 }); ok('no reordering while it waits for approval', r.s === 409, r.s);

// ---- the approval link shows exactly the sent draft's files
r = await call(tab, 'POST', '/posts/' + pid + '/link', {}); const tok = r.j.url.split('/r/')[1];
r = await call('', 'GET', '/review/' + tok); const pf = r.j.files;
ok('the client sees the draft\'s files, with no storage keys or post ids', r.s === 200 && pf.length === 2 && pf.every(f => f.id && f.kind && !('key' in f)) && !JSON.stringify(pf).includes(pid), pf);
r = await raw('/review/' + tok + '/files/' + pf[0].id, ''); ok('the client can open a file through the link with no sign-in', r.s === 200 && r.h.get('content-type') === 'image/png' && same(r.b, PNG));
r = await raw('/review/' + tok + '/files/' + f2, ''); ok('a file from an older draft is not reachable through the link', r.s === 404, r.s);
r = await raw('/review/' + tok + '/files/' + fp, ''); ok('a file from another post is not reachable through the link', r.s === 404, r.s);
r = await raw('/review/pl_' + '0'.repeat(64) + '/files/' + pf[0].id, ''); ok('a wrong token cannot read files', r.s === 404, r.s);
r = await raw('/review/' + tok + '/files/' + "pf_x' OR 1=1", ''); ok('odd file id through the link is 404', r.s === 404, r.s);
await call(tab, 'POST', '/posts/' + pid + '/link/revoke', {});
r = await raw('/review/' + tok + '/files/' + pf[0].id, ''); ok('after the link is switched off, its files are gone too (410)', r.s === 410, r.s);

// ---- deleting a draft post removes its files
const gone = await mk(); r = await up(tab, gone, PNG); const gf = r.j.id;
r = await call(tab, 'DELETE', '/posts/' + gone); ok('a draft post with files can be deleted', r.s === 200);
r = await raw('/posts/' + gone + '/files/' + gf); ok('its files are gone', r.s === 404);
done('post files API');
