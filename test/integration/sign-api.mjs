// UNS Sign (1.9.25): founders upload an agreement PDF, name the signers and make one link each. A signer opens the link with no sign-in,
// reads the PDF, ticks the consent box, types a name, draws a signature and signs. When all have signed, a signed PDF with a certificate page is made.
// Then the attack list: roles, Claude tokens, headers, origins, bad input, other documents' ids, replays, races, token guessing.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ok, done, login, call, sql, sqlRows, B } from '../helpers.mjs';
import { pdfInfo } from '../../src/pdfsign.js';

const PDF = new Uint8Array(readFileSync(new URL('../fixtures/sample-agreement.pdf', import.meta.url)));
const SIGJ = readFileSync(new URL('../fixtures/sig.jpg', import.meta.url));
const SIG = 'data:image/jpeg;base64,' + SIGJ.toString('base64');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const HASH = sha(PDF);
const tab = (await login('tabish')).cookie, con = await login('contractor1');
sql('DELETE FROM public_hits');

async function upload(cookie, bytes, { title = 'Test agreement', name = 'test-agreement.pdf', code = '0', extra = {} } = {}) {
  const h = { 'x-uns': '1', cookie, 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(name), 'x-title': encodeURIComponent(title), 'x-email-code': code, ...extra };
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  const r = await fetch(B + '/app/api/sign-docs', { method: 'POST', headers: h, body: bytes });
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  return { s: r.status, j };
}
const raw = async (path, cookie = '', extra = {}) => { const r = await fetch(B + '/app/api' + path, { headers: { cookie, ...extra } }); return { s: r.status, h: r.headers, b: new Uint8Array(await r.arrayBuffer()) }; };
const pub = (tok, method = 'GET', path = '', body, extra = {}) => call('', method, '/sign/' + tok + path, body, extra);
const list = async () => (await call(tab, 'GET', '/sign-docs')).j.docs;
const docOf = async (id) => (await list()).find((d) => d.id === id);
const tokenOf = (url) => url.split('/app/s/')[1];
let r;

// ---------- who may use the owner side ----------
r = await call('', 'GET', '/sign-docs'); ok('signed out cannot list agreements', r.s === 401, r.s);
r = await call(con.cookie, 'GET', '/sign-docs'); ok('a contractor cannot list agreements', r.s === 403, r.s);
r = await upload('', PDF); ok('signed out cannot upload', r.s === 401, r.s);
r = await upload(con.cookie, PDF); ok('a contractor cannot upload', r.s === 403, r.s);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'GET', '/sign-docs', undefined, { authorization: 'Bearer ' + cl }); ok('a Claude token cannot list agreements', r.s === 403, r.s);
r = await upload('', PDF, { extra: { authorization: 'Bearer ' + cl } }); ok('a Claude token cannot upload', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await upload(tab, PDF, { extra: { 'x-uns': null } }); ok('upload without the x-uns header is 403', r.s === 403, r.s);
r = await upload(tab, PDF, { extra: { origin: 'https://evil.example' } }); ok('upload from a foreign origin is 403', r.s === 403, r.s);

// ---------- what may be uploaded ----------
r = await upload(tab, new TextEncoder().encode('<html>not a pdf</html>')); ok('a file that is not a PDF is refused', r.s === 415, r);
r = await upload(tab, new Uint8Array(0)); ok('an empty file is refused', r.s === 400, r);
r = await upload(tab, new Uint8Array(10 * 1024 * 1024 + 10).fill(37)); ok('a file over 10 MB is refused', r.s === 413, r.s);
r = await upload(tab, PDF.slice(0, 3000)); ok('a cut-off PDF is refused with a plain reason', r.s === 422 && /could not read/i.test(r.j.error), r.j);
const xs = new TextEncoder().encode('%PDF-1.5\n1 0 obj\n<</Type/XRef/Size 2/W[1 1 1]/Root 2 0 R/Length 0>>\nstream\n\nendstream\nendobj\nstartxref\n9\n%%EOF\n');
r = await upload(tab, xs); ok('a PDF with a compressed index is refused and says how to fix it', r.s === 422 && /Save as PDF/i.test(r.j.error), r.j);
r = await upload(tab, PDF, { title: '' }); ok('an agreement needs a title', r.s === 400, r);
r = await upload(tab, PDF, { title: 'x'.repeat(201) }); ok('a title over 200 characters is refused', r.s === 400, r);
const XSS = '<img src=x onerror=alert(1)>';
r = await upload(tab, PDF, { title: XSS + ' NDA', name: '../../etc/passwd<script>.pdf' });
ok('HTML in a title is stored as plain text, and the file name is cleaned', r.s === 200 && r.j.title === XSS + ' NDA' && !/[/\\<>]/.test(r.j.file_name), r.j);
const xssDoc = r.j.id;

// ---------- the real flow: two signers, no email code ----------
r = await upload(tab, PDF, { title: 'Sample access agreement' });
ok('a founder uploads an agreement PDF', r.s === 200 && /^sd_[0-9a-f]{12}$/.test(r.j.id) && r.j.sha256 === HASH && r.j.pages === 2 && r.j.status === 'out' && r.j.email_code === false, r.j);
const D1 = r.j.id;
r = await raw('/sign-docs/' + D1 + '/pdf', tab); ok('founders can open the uploaded PDF, byte for byte', r.s === 200 && sha(r.b) === HASH && /application\/pdf/.test(r.h.get('content-type')), r.s);
r = await raw('/sign-docs/' + D1 + '/pdf', con.cookie); ok('a contractor cannot open it', r.s === 403, r.s);

r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers', { name: 'Sample Client', email: 'Client@Example.org' }); const S1 = r.j && r.j.id;
ok('add the first signer', r.s === 200 && /^ss_[0-9a-f]{12}$/.test(S1) && r.j.email === 'client@example.org' && r.j.status === 'not sent', r.j);
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers', { name: 'Sample Studio', email: 'studio@example.org' }); const S2 = r.j && r.j.id;
ok('add the second signer', r.s === 200 && S2, r.j);
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers', { name: 'Same Email', email: 'client@example.org' }); ok('the same email twice on one agreement is refused', r.s === 409, r);
for (const [b, why] of [[{ name: '', email: 'a@b.co' }, 'empty name'], [{ name: 'Ann', email: 'nope' }, 'bad email'], [{ name: ['Ann'], email: 'a@b.co' }, 'list name'], [{ name: 'Ann', email: { a: 1 } }, 'object email'], [{ name: 'x'.repeat(101), email: 'a@b.co' }, 'long name'], [{}, 'nothing'], [{ name: 'Ann', email: 'a@b.co\r\nbcc:x@y.co' }, 'header injection']])
  { r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers', b); ok('signer with ' + why + ' is 400', r.s === 400, r); }
for (const body of ['null', '[]', '"x"', '5', '{bad']) { r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers', undefined, {}, body); ok('signer body ' + body + ' is 400', r.s === 400, r.s); }
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers', undefined, {}, 'x'.repeat(150000)); ok('150 KB signer body is 413', r.s === 413, r.s);
r = await call(tab, 'POST', '/sign-docs/sd_000000000000/signers', { name: 'Ann Lee', email: 'ann@example.org' }); ok('signer on a missing agreement is 404', r.s === 404, r.s);
r = await call(tab, 'POST', '/sign-docs/' + xssDoc + '/signers/' + S1 + '/link', {}); ok("a signer id under another agreement's path is 404", r.s === 404, r.s);

r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers/' + S1 + '/link', {}); const url1 = r.j && r.j.url, T1 = url1 && tokenOf(url1);
ok('make a signing link for signer 1', r.s === 200 && /^https?:\/\/[^/]+\/app\/s\/sg_[0-9a-f]{64}$/.test(url1), r.j);
const days = (Date.parse(r.j.expires_at) - Date.now()) / 864e5; ok('the link works for 7 days', days > 6.99 && days < 7.01, r.j.expires_at);
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers/' + S2 + '/link', {}); const T2 = tokenOf(r.j.url);
ok('the token is never shown again in the list', !JSON.stringify(await list()).includes(T1) && !JSON.stringify(await list()).includes(T2));
ok('the database keeps only a hash of the token', !JSON.stringify(sqlRows("SELECT * FROM sign_signers WHERE doc_id = '" + D1 + "'")).includes(T1));
let d = await docOf(D1); ok('status: both sent', d.signers.every((s) => s.status === 'sent'), d.signers);

// a new link switches the old one off
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers/' + S1 + '/link', {}); const T1b = tokenOf(r.j.url);
r = await pub(T1); ok('the first link stops when a new one is made', r.s === 410 && r.j.state === 'revoked', r);
const T1old = T1;

// ---------- the signer page ----------
r = await pub(T1b); const view = r.j, viewRaw = JSON.stringify(r.j);
ok('the signer page loads with no sign-in', r.s === 200 && view.state === 'open' && view.title === 'Sample access agreement' && view.sha256 === HASH && view.pages === 2 && view.email_code === false, r.j);
ok('it greets the signer by name, email masked', view.signer.name === 'Sample Client' && view.signer.email === 'c***@example.org', view.signer);
ok('it lists the other signer by name and status only', view.others.length === 1 && view.others[0].name === 'Sample Studio' && view.others[0].signed === false && !viewRaw.includes('studio@example.org'), view.others);
ok('nothing internal leaks: no ids, keys, hashes of tokens, who uploaded', !/"id"|sd_[0-9a-f]{12}|ss_[0-9a-f]{12}|r2|token|Tabish|created_by|"ip"/i.test(viewRaw), viewRaw.slice(0, 300));
r = await call('', 'GET', '/sign/' + T1b); ok('the answer is not cached and not indexed', /no-store/.test(r.h.get('cache-control') || '') && /noindex/.test(r.h.get('x-robots-tag') || ''));
let page = await fetch(B + '/app/s/' + T1b); const html = await page.text();
ok('the page itself opens with no sign-in', page.status === 200 && /text\/html/.test(page.headers.get('content-type')) && /sign\.js/.test(html), page.status);
ok('the page holds no token and no private data, and keeps the strict policy', !html.includes(T1b) && /script-src 'self'/.test(page.headers.get('content-security-policy') || '') && page.headers.get('referrer-policy') === 'no-referrer');
for (const bad of ['sg_xyz', 'abc', 'sg_' + 'a'.repeat(63), '..%2F..%2Fapp%2Findex.html', 'pl_' + 'a'.repeat(64)]) { page = await fetch(B + '/app/s/' + bad, { redirect: 'manual' }); ok('page with bad token "' + bad.slice(0, 16) + '" is not found', page.status === 404, page.status); }
r = await raw('/sign/' + T1b + '/pdf'); ok('the signer gets the exact PDF', r.s === 200 && sha(r.b) === HASH && /application\/pdf/.test(r.h.get('content-type')), r.s);
d = await docOf(D1); ok('the owner sees signer 1 as viewed', d.signers.find((s) => s.id === S1).status === 'viewed', d.signers);

// ---------- signing: every check ----------
const good = { agree: true, name: 'Sample Client', signature: SIG, sha256: HASH };
for (const [b, why, code] of [
  [{ ...good, agree: false }, 'the box not ticked', 400], [{ ...good, agree: 'yes' }, 'agree as text', 400],
  [{ ...good, name: '' }, 'no typed name', 400], [{ ...good, name: 'x' }, 'a one letter name', 400], [{ ...good, name: { a: 1 } }, 'an object name', 400],
  [{ ...good, signature: '' }, 'no signature', 400], [{ ...good, signature: 'data:image/png;base64,' + SIGJ.toString('base64') }, 'a PNG signature', 400],
  [{ ...good, signature: 'data:image/jpeg;base64,' + Buffer.alloc(400).toString('base64') }, 'a fake JPEG', 400], [{ ...good, signature: ['x'] }, 'a list signature', 400],
  [{ ...good, sha256: 'b'.repeat(64) }, 'a different document hash', 409], [{ ...good, sha256: undefined }, 'no document hash', 409]])
  { r = await pub(T1b, 'POST', '/sign', b); ok('signing with ' + why + ' is refused (' + code + ')', r.s === code, r); }
r = await pub(T1b, 'POST', '/sign', good, { 'x-uns': null }); ok('signing without the x-uns header is 403', r.s === 403, r.s);
r = await pub(T1b, 'POST', '/sign', good, { origin: 'https://evil.example' }); ok('signing from a foreign origin is 403', r.s === 403, r.s);
r = await call('', 'POST', '/sign/' + T1b + '/sign', undefined, {}, 'x'.repeat(150000)); ok('a 150 KB body is 413', r.s === 413, r.s);
r = await pub(T1old, 'POST', '/sign', good); ok('the switched-off link cannot sign', r.s === 410, r.s);
d = await docOf(D1); ok('nothing was signed by the refused tries', d.signers.every((s) => !s.signed_at), d.signers);

// five at once: exactly one signature
const many = await Promise.all([1, 2, 3, 4, 5].map(() => pub(T1b, 'POST', '/sign', { ...good, name: '<b>Sample</b> Client' }, { 'user-agent': 'Test phone <script>', 'cf-connecting-ip': '203.0.113.7' })));
ok('five signs at once: one 200, the rest 409, no 500', many.filter((x) => x.s === 200).length === 1 && many.every((x) => x.s === 200 || x.s === 409), many.map((x) => x.s));
r = await pub(T1b); ok('the signer page now says signed, waiting for the others', r.j.state === 'signed' && r.j.signed_at && r.j.final_ready === false, r.j);
const ev = sqlRows("SELECT signed_name, doc_sha256, ip, user_agent, consent_at, sig_key, sig_sha256 FROM sign_signers WHERE id = '" + S1 + "'")[0];
ok('evidence kept: typed name as text, document hash, IP, device, consent, signature', ev.signed_name === '<b>Sample</b> Client' && ev.doc_sha256 === HASH && ev.ip === '203.0.113.7' && ev.user_agent === 'Test phone <script>' && ev.consent_at && ev.sig_key && ev.sig_sha256 === sha(SIGJ), ev);
r = await pub(T1b, 'POST', '/sign', good); ok('signing again is refused', r.s === 409, r.s);
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers', { name: 'Late Person', email: 'late@example.org' }); ok('no new signers once someone signed', r.s === 409, r);
r = await call(tab, 'DELETE', '/sign-docs/' + D1 + '/signers/' + S2); ok('no removing signers once someone signed', r.s === 409, r);
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers/' + S1 + '/link', {}); ok('no new link for someone who signed', r.s === 409, r);
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/signers/' + S1 + '/revoke', {}); ok('no switching off a signed link', r.s === 409, r);
r = await call(tab, 'DELETE', '/sign-docs/' + D1); ok('a signed agreement cannot be deleted', r.s === 409, r);
r = await raw('/sign/' + T1b + '/final'); ok('no signed copy before everyone signed', r.s === 409, r.s);
r = await raw('/sign-docs/' + D1 + '/final', tab); ok('owner: no signed copy yet either', r.s === 409, r.s);

// the second signer finishes it
r = await pub(T2); ok('signer 2 opens the link', r.s === 200 && r.j.others[0].signed === true, r.j);
await raw('/sign/' + T2 + '/pdf');
r = await pub(T2, 'POST', '/sign', { ...good, name: 'Sample Studio' }); ok('signer 2 signs', r.s === 200 && r.j.completed === true, r.j);
d = await docOf(D1); ok('the agreement is complete, with the signed file hash', d.status === 'completed' && d.completed_at && /^[0-9a-f]{64}$/.test(d.final_sha256), d);
const fin = await raw('/sign-docs/' + D1 + '/final', tab);
ok('owner downloads the signed PDF', fin.s === 200 && sha(fin.b) === d.final_sha256 && /attachment/.test(fin.h.get('content-disposition') || ''), fin.s);
ok('the signed PDF starts with the original, byte for byte', sha(fin.b.slice(0, PDF.length)) === HASH);
ok('the signed PDF has one more page and opens', pdfInfo(fin.b).ok && pdfInfo(fin.b).pages === 3, pdfInfo(fin.b));
const finText = Buffer.from(fin.b).toString('latin1');
ok('the certificate names both signers and the hash', finText.includes('(Signer 1: Sample Client)') && finText.includes('(Signer 2: Sample Studio)') && finText.includes('(<b>Sample</b> Client)') && finText.includes('(' + HASH + ')') && finText.includes('(203.0.113.7)'), 'text');
for (const t of [T1b, T2]) { r = await raw('/sign/' + t + '/final'); ok('each signer downloads the same signed PDF', r.s === 200 && sha(r.b) === d.final_sha256, r.s); }
r = await pub(T1b); ok('the signer page says complete, with a download', r.j.state === 'completed' && r.j.final_ready === true, r.j);
r = await call(tab, 'POST', '/sign-docs/' + D1 + '/void', {}); ok('a completed agreement cannot be withdrawn', r.s === 409, r);
const keys = sqlRows("SELECT r2_key, final_key FROM sign_docs WHERE id = '" + D1 + "'")[0];
ok('files live in the private bucket under sign/', /^sign\/sd_/.test(keys.r2_key) && /^sign\/sd_/.test(keys.final_key), keys);

// ---------- email code ----------
r = await upload(tab, PDF, { title: 'Code agreement', code: '1' }); const D2 = r.j.id;
ok('an agreement can ask for an email code', r.s === 200 && r.j.email_code === true, r.j);
r = await call(tab, 'POST', '/sign-docs/' + D2 + '/signers', { name: 'Code Person', email: 'code@example.org' }); const S3 = r.j.id;
r = await call(tab, 'POST', '/sign-docs/' + D2 + '/signers/' + S3 + '/link', {}); const T3 = tokenOf(r.j.url);
r = await pub(T3); ok('the page says a code is needed', r.j.email_code === true && r.j.code_ok === false, r.j);
r = await pub(T3, 'POST', '/sign', good); ok('signing before the code is refused', r.s === 409 && /code/i.test(r.j.error), r);
r = await pub(T3, 'POST', '/code', {}); ok('asking for a code with no mail service here: a clear answer, nothing kept', r.s === 503 && sqlRows("SELECT otp_hash FROM sign_signers WHERE id = '" + S3 + "'")[0].otp_hash === null, r);
r = await pub(T1b, 'POST', '/code', {}); ok('no code on a document that does not use them', r.s === 409, r.s);
const setCode = (c) => sql("UPDATE sign_signers SET otp_hash = '" + createHash('sha256').update('otp:' + S3 + ':' + c).digest('hex') + "', otp_expires_at = '" + new Date(Date.now() + 600e3).toISOString() + "', otp_tries = 0 WHERE id = '" + S3 + "'");
setCode('482913');
for (const v of ['12345', 'abcdef', 123456, null, ['482913']]) { r = await pub(T3, 'POST', '/verify', { code: v }); ok('code ' + JSON.stringify(v) + ' is 400', r.s === 400, r.s); }
const wrong = []; for (let i = 0; i < 5; i++) wrong.push((await pub(T3, 'POST', '/verify', { code: '000000' })).s);
r = await pub(T3, 'POST', '/verify', { code: '482913' });
ok('five wrong codes, then even the right one is refused', wrong.every((s) => s === 400 || s === 429) && r.s === 429, [wrong, r.s]);
setCode('482913');
sql("UPDATE sign_signers SET otp_expires_at = '" + new Date(Date.now() - 1000).toISOString() + "' WHERE id = '" + S3 + "'");
r = await pub(T3, 'POST', '/verify', { code: '482913' }); ok('an old code is refused', r.s === 400 || r.s === 410, r.s);
setCode('482913');
r = await pub(T3, 'POST', '/verify', { code: '482913' }); ok('the right code is accepted', r.s === 200, r);
r = await pub(T3, 'POST', '/verify', { code: '482913' }); ok('a used code cannot be used twice', r.s === 400 || r.s === 409, r.s);
r = await pub(T3); ok('the page shows the code was checked', r.j.code_ok === true);
r = await pub(T3, 'POST', '/sign', { ...good, name: 'Code Person' }); ok('after the code, signing works and completes', r.s === 200 && r.j.completed === true, r);
ok('the evidence says the code was checked', !!sqlRows("SELECT otp_ok_at FROM sign_signers WHERE id = '" + S3 + "'")[0].otp_ok_at);

// ---------- revoke, void, expiry, delete ----------
r = await upload(tab, PDF, { title: 'Void me' }); const D3 = r.j.id;
r = await call(tab, 'POST', '/sign-docs/' + D3 + '/signers', { name: 'Void Person', email: 'void@example.org' }); const S4 = r.j.id;
r = await call(tab, 'POST', '/sign-docs/' + D3 + '/signers', { name: 'Other Person', email: 'other@example.org' }); const S5 = r.j.id;
const T4 = tokenOf((await call(tab, 'POST', '/sign-docs/' + D3 + '/signers/' + S4 + '/link', {})).j.url);
const T5 = tokenOf((await call(tab, 'POST', '/sign-docs/' + D3 + '/signers/' + S5 + '/link', {})).j.url);
r = await call(tab, 'POST', '/sign-docs/' + D3 + '/signers/' + S4 + '/revoke', {}); ok('a founder switches one link off', r.s === 200, r);
r = await pub(T4); ok('the switched-off link says so', r.s === 410 && r.j.state === 'revoked', r);
r = await raw('/sign/' + T4 + '/pdf'); ok('and it no longer gives the PDF', r.s === 410, r.s);
sql("UPDATE sign_signers SET expires_at = '" + new Date(Date.now() - 1000).toISOString() + "' WHERE id = '" + S5 + "'");
r = await pub(T5); ok('an expired link says so', r.s === 410 && r.j.state === 'expired', r);
r = await pub(T5, 'POST', '/sign', good); ok('an expired link cannot sign', r.s === 410, r.s);
d = await docOf(D3); ok('owner sees link off and link expired', d.signers.find((s) => s.id === S4).status === 'link off' && d.signers.find((s) => s.id === S5).status === 'link expired', d.signers);
const T5b = tokenOf((await call(tab, 'POST', '/sign-docs/' + D3 + '/signers/' + S5 + '/link', {})).j.url);
r = await call(tab, 'POST', '/sign-docs/' + D3 + '/void', {}); ok('a founder withdraws the agreement', r.s === 200, r);
r = await pub(T5b); ok('a withdrawn agreement says so on every link', r.s === 410 && r.j.state === 'void', r);
r = await call(tab, 'POST', '/sign-docs/' + D3 + '/signers/' + S5 + '/link', {}); ok('no new links on a withdrawn agreement', r.s === 409, r.s);
r = await call(tab, 'DELETE', '/sign-docs/' + D3); ok('an agreement nobody signed can be deleted', r.s === 200, r);
ok('its rows are gone', sqlRows("SELECT id FROM sign_signers WHERE doc_id = '" + D3 + "'").length === 0 && !(await docOf(D3)));
r = await pub(T5b); ok('its links are not found any more', r.s === 404, r.s);
r = await call(tab, 'DELETE', '/sign-docs/' + xssDoc); ok('the test upload with HTML in its title is deleted too', r.s === 200, r.s);

// at most 6 signers
r = await upload(tab, PDF, { title: 'Six' }); const D4 = r.j.id;
const six = []; for (let i = 0; i < 7; i++) six.push((await call(tab, 'POST', '/sign-docs/' + D4 + '/signers', { name: 'Person ' + i, email: 'p' + i + '@example.org' })).s);
ok('six signers at most', six.slice(0, 6).every((s) => s === 200) && six[6] === 409, six);
await call(tab, 'DELETE', '/sign-docs/' + D4);

// ---------- token guessing is throttled ----------
sql('DELETE FROM public_hits');
r = await pub('sg_' + 'f'.repeat(64)); ok('an unknown token is 404', r.s === 404, r.s);
let blocked = 0; for (let i = 0; i < 80; i++) { const x = await pub('sg_' + String(i).padStart(64, '0')); if (x.s === 429) { blocked++; break; } }
ok('guessing many signing links gets throttled (429)', blocked === 1);
sql('DELETE FROM public_hits');

done('UNS Sign');
