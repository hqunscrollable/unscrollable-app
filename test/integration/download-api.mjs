// 1.9.20: Download the creative. Founders in the editor, clients through the approval link and in their own space.
// ?download=1 makes the browser save the file (Content-Disposition: attachment) with a safe name. Same access rules as viewing.
import { ok, done, login, call, B } from '../helpers.mjs';
import { readFileSync } from 'node:fs';
const run = Date.now().toString(36);
const tab = (await login('tabish')).cookie, con = (await login('contractor1')).cookie;
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const PDF = new Uint8Array(asc('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'));
const up = async (pid, bytes, name) => {
  const r = await fetch(B + '/app/api/posts/' + pid + '/files', { method: 'POST', headers: { 'x-uns': '1', cookie: tab, 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(name) }, body: bytes });
  return (await r.json()).id;
};
const raw = async (path, cookie = tab) => { const r = await fetch(B + '/app/api' + path, { headers: { cookie } }); return { s: r.status, cd: r.headers.get('content-disposition') || '', ct: r.headers.get('content-type'), b: new Uint8Array(await r.arrayBuffer()) }; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const att = (cd, name) => cd.startsWith('attachment;') && cd.includes("filename*=UTF-8''" + encodeURIComponent(name));

const client = async (name) => (await call(tab, 'POST', '/clients', { name: name + ' ' + run, owner: 'Tabish' })).j.id;
const cA = await client('Download A'), cB = await client('Download B');
const mk = async (cid, title) => (await call(tab, 'POST', '/posts', { title: title + ' ' + run, body: 'Creative test', client_id: cid })).j.id;
const pA = await mk(cA, 'Dl A'), pB = await mk(cB, 'Dl B'), pP = await mk(cA, 'Dl PDF');
const fImg = await up(pA, PNG, 'pasted image'), fPdf = await up(pP, PDF, 'carousel.pdf'), fOther = await up(pB, PNG, 'other.png');
ok('files are uploaded', /^pf_/.test(fImg) && /^pf_/.test(fPdf) && /^pf_/.test(fOther), [fImg, fPdf, fOther]);

// a post holds images or one PDF, so the PDF has its own post
// ---- founders, in the editor
let r = await raw('/posts/' + pA + '/files/' + fImg);
ok('viewing an image still shows it in the page', r.s === 200 && r.cd.startsWith('inline;'), r.cd);
r = await raw('/posts/' + pA + '/files/' + fImg + '?download=1');
ok('Download saves the image, with a name that has its ending', r.s === 200 && att(r.cd, 'pasted image.png') && same(r.b, PNG), r.cd);
r = await raw('/posts/' + pP + '/files/' + fPdf + '?download=1');
ok('Download saves a PDF', r.s === 200 && att(r.cd, 'carousel.pdf'), r.cd);
r = await raw('/posts/' + pA + '/files/' + fImg + '?download=yes');
ok('only download=1 asks for a download', r.s === 200 && r.cd.startsWith('inline;'), r.cd);
r = await raw('/posts/' + pA + '/files/' + fImg + '?download=1', '');
ok('signed out cannot download', r.s === 401, r.s);
r = await raw('/posts/' + pA + '/files/' + fImg + '?download=1', con);
ok('a contractor cannot download a client creative', r.s === 403 || r.s === 404, r.s);
r = await raw('/posts/' + pA + '/files/' + fOther + '?download=1');
ok('a file id from another post is not found', r.s === 404, r.s);

// ---- a strange file name cannot break the download header
const fOdd = await up(pA, PNG, '../a"b\r\nSet-Cookie: x=1;.png');
r = await raw('/posts/' + pA + '/files/' + fOdd + '?download=1');
ok('an odd name is cleaned and encoded in the header', r.s === 200 && r.cd.startsWith('attachment;') && !/[\r\n]/.test(r.cd) && !r.cd.includes('Set-Cookie: x') && !r.cd.includes('..%2F'), r.cd);

// ---- the client, through the approval link
await call(tab, 'PATCH', '/posts/' + pA, { status: 'review' });
r = await call(tab, 'POST', '/posts/' + pA + '/link', {}); const tok = r.j.url.split('/r/')[1];
r = await raw('/review/' + tok + '/files/' + fImg + '?download=1', '');
ok('the client can download from the approval link with no sign-in', r.s === 200 && att(r.cd, 'pasted image.png') && same(r.b, PNG), r.cd);
r = await raw('/review/' + tok + '/files/' + fOther + '?download=1', '');
ok('the approval link cannot download another post\'s file', r.s === 404, r.s);
r = await raw('/review/pl_' + '0'.repeat(64) + '/files/' + fImg + '?download=1', '');
ok('a wrong link cannot download', r.s === 404, r.s);

// ---- the client, signed in to their own space
r = await call(tab, 'POST', '/clients/' + cA + '/signin', { login_id: 'dl' + run });
await call('', 'POST', '/reset', { token: r.j.path.split('#')[1], password: 'download-pass-123456' });
const cli = (await login('dl' + run, 'download-pass-123456')).cookie;
await call(tab, 'POST', '/posts/' + pA + '/approve', { note: 'yes on the call' }).catch(() => {});
await call(tab, 'PATCH', '/posts/' + pB, { status: 'review' });
r = await raw('/door/files/' + fImg + '?download=1', cli);
ok('the client downloads from their space', r.s === 200 && att(r.cd, 'pasted image.png') && same(r.b, PNG), [r.s, r.cd]);
r = await raw('/door/files/' + fOther + '?download=1', cli);
ok('a client cannot download another client\'s creative', r.s === 404, r.s);
r = await raw('/door/files/' + fImg + '?download=1', '');
ok('no sign-in, no download from a space', r.s === 401 || r.s === 404, r.s);
r = await raw('/door/files/' + fImg + '?download=1', tab);
ok('a founder session does not open a client space download', r.s === 401 || r.s === 404, r.s);

// ---- the buttons are on all three screens
const page = async (p) => (await fetch(B + p)).text();
const ed = readFileSync('public/app/js/delivery.js', 'utf8');   // the editor script needs a sign-in to fetch
ok('the editor has a Download button for each creative', ed.includes("'?download=1'") && ed.includes('>Download</a>'));
ok('the approval page has a Download button', (await page('/app/review.js')).includes('download=1'));
ok('the client space has a Download button', /Download/.test(await page('/app/door.js')) && (await page('/app/door.js')).includes('download'));

done('download the creative');
