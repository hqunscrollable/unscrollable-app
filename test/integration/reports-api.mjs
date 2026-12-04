// 1.9.24 Reports on the client door. A founder uploads a PDF for one client; only that client sees it, on their door.
// Every file here is made up in the test. No real client report is used.
import { ok, done, login, call, sql, B } from '../helpers.mjs';
sql('DELETE FROM public_hits');
const tab = (await login('tabish')).cookie, con = await login('contractor1');
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PDF = (tag) => new Uint8Array(asc('%PDF-1.7\n% made up test report ' + tag + '\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n'));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
const enc = encodeURIComponent;
// raw upload: the body is the file, the words go in headers
async function up(cookie, cid, body, { title = 'LinkedIn report', period = '5 Sep to 3 Dec 2026', name = 'report.pdf', isNew = false, method = 'POST', rid = '', extra = {} } = {}) {
  const h = { 'x-uns': '1', 'content-type': 'application/pdf', cookie, 'x-file-name': enc(name), ...(title == null ? {} : { 'x-report-title': enc(title) }), ...(period == null ? {} : { 'x-report-period': enc(period) }), ...(isNew ? { 'x-report-new': '1' } : {}), ...extra };
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  const r = await fetch(B + '/app/api/clients/' + cid + '/reports' + (rid ? '/' + rid + '/file' : ''), { method, headers: h, body });
  let j = null; try { j = await r.json(); } catch { /* none */ }
  return { s: r.status, j, h: r.headers };
}
const door = (token, path = '', extra = {}) => call('', 'GET', '/door' + path, undefined, { 'x-door': token, ...extra });
const doorFile = (token, rid, q = '') => fetch(B + '/app/api/door/reports/' + rid + q, { headers: token ? { 'x-door': token } : {} });

let r = await call(tab, 'POST', '/clients', { name: 'Report Client ' + Date.now(), owner: 'Tabish' }); const cid = r.j.id;
r = await call(tab, 'POST', '/clients', { name: 'Other Report Client ' + Date.now(), owner: 'Ali' }); const other = r.j.id;
const t1 = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url.split('#')[1];
const t2 = (await call(tab, 'POST', '/clients/' + other + '/door', {})).j.url.split('#')[1];

// ---- the founder uploads, lists and changes reports
r = await up(tab, cid, PDF('one'), { isNew: true });
ok('a founder uploads a PDF report', r.s === 200 && /^rp_/.test(r.j.id) && r.j.title === 'LinkedIn report' && r.j.period === '5 Sep to 3 Dec 2026' && r.j.is_new === 1, r);
const rid = r.j.id;
ok('the stored key never goes back to the browser', !JSON.stringify(r.j).includes('reports/'), r.j);
r = await up(tab, cid, PDF('two'), { title: 'Older report', period: '' }); const rid2 = r.j.id;
ok('period is optional', r.s === 200 && r.j.period === null, r);
r = await up(tab, other, PDF('secret'), { title: 'Other client secret report' }); const ridOther = r.j.id;
r = await call(tab, 'GET', '/clients/' + cid + '/reports');
ok('the founder lists this client\'s reports, newest first, no other client', r.s === 200 && r.j.reports.length === 2 && r.j.reports[0].id === rid2 && !JSON.stringify(r.j).includes('Other client secret'), r.j);
r = await call(tab, 'PATCH', '/clients/' + cid + '/reports/' + rid2, { title: 'Renamed report', period: 'Jun to Aug 2026' });
ok('rename: title and period change', r.s === 200 && r.j.title === 'Renamed report' && r.j.period === 'Jun to Aug 2026', r);
r = await call(tab, 'PATCH', '/clients/' + cid + '/reports/' + rid2, { is_new: true }); ok('mark as new', r.s === 200 && r.j.is_new === 1, r);
r = await call(tab, 'PATCH', '/clients/' + cid + '/reports/' + rid2, { title: '   ' }); ok('an empty title is refused', r.s === 400, r.s);
r = await call(tab, 'PATCH', '/clients/' + cid + '/reports/' + rid2, {}); ok('nothing to change is 400', r.s === 400, r.s);
r = await call(tab, 'PATCH', '/clients/' + cid + '/reports/' + ridOther, { title: 'hijack' }); ok('a report id from another client is 404 under this client', r.s === 404, r.s);
r = await call(tab, 'GET', '/clients/' + other + '/reports'); ok('the other client\'s report was not renamed', r.j.reports[0].title === 'Other client secret report', r.j);
let fr = await fetch(B + '/app/api/clients/' + cid + '/reports/' + rid + '/file', { headers: { cookie: tab } });
let fb = new Uint8Array(await fr.arrayBuffer());
ok('the founder opens the PDF', fr.status === 200 && fr.headers.get('content-type') === 'application/pdf' && fb.length === PDF('one').length, fr.status);

// ---- only PDFs, by their bytes, with a size cap
r = await up(tab, cid, PNG, { name: 'fake.pdf' }); ok('a PNG named .pdf is refused (415)', r.s === 415, r.s);
r = await up(tab, cid, new Uint8Array(asc('<html><script>alert(1)</script></html>')), { name: 'x.pdf', extra: { 'content-type': 'application/pdf' } }); ok('HTML sent as application/pdf is refused (415)', r.s === 415, r.s);
r = await up(tab, cid, new Uint8Array(0)); ok('an empty file is refused', r.s === 400, r.s);
const big = new Uint8Array(15 * 1024 * 1024 + 10); big.set(PDF('big'));
r = await up(tab, cid, big); ok('a file over 15 MB is refused (413)', r.s === 413, r.s);
r = await up(tab, cid, PDF('x'), { title: null }); ok('no title is refused', r.s === 400, r.s);
r = await up(tab, cid, PDF('x'), { title: '\n\t ' }); ok('a blank title is refused', r.s === 400, r.s);
r = await up(tab, 'c_nope', PDF('x')); ok('a missing client is 404', r.s === 404, r.s);
r = await up(tab, cid, PDF('x'), { title: 'x'.repeat(5000) }); ok('a very long title is cut to 120', r.s === 200 && r.j.title.length === 120, r.s);
await call(tab, 'DELETE', '/clients/' + cid + '/reports/' + r.j.id);

// ---- who may do this: founders only
for (const [m, p, isUp] of [['GET', '/clients/' + cid + '/reports'], ['POST', cid, true], ['PATCH', '/clients/' + cid + '/reports/' + rid], ['DELETE', '/clients/' + cid + '/reports/' + rid], ['GET', '/clients/' + cid + '/reports/' + rid + '/file']]) {
  for (const [who, ck] of [['signed out', ''], ['made-up session', 'uns_app=' + 'c'.repeat(64)], ['contractor', con.cookie]]) {
    r = isUp ? await up(ck, p, PDF('x')) : await call(ck, m, p, m === 'PATCH' ? { title: 'x' } : undefined);
    ok(who + ' cannot ' + m + ' reports', who === 'contractor' ? r.s === 403 : r.s === 401, r.s);
  }
}
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'GET', '/clients/' + cid + '/reports', undefined, { authorization: 'Bearer ' + cl }); ok('a Claude token cannot list reports', r.s === 403, r.s);
r = await up('', cid, PDF('x'), { extra: { authorization: 'Bearer ' + cl } }); ok('a Claude token cannot upload a report', r.s === 403, r.s);
r = await call('', 'PATCH', '/clients/' + cid + '/reports/' + rid, { title: 'x' }, { authorization: 'Bearer ' + cl }); ok('a Claude token cannot rename a report', r.s === 403, r.s);
fr = await fetch(B + '/app/api/clients/' + cid + '/reports/' + rid + '/file', { headers: { authorization: 'Bearer ' + cl } }); ok('a Claude token cannot open a report', fr.status === 403, fr.status);
r = await call('', 'GET', '/door', undefined, { authorization: 'Bearer ' + cl }); ok('a Claude token alone opens no door', r.s === 401 && !r.j.reports, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await up(tab, cid, PDF('x'), { extra: { 'x-uns': null } }); ok('upload with no x-uns header is 403', r.s === 403, r.s);
r = await up(tab, cid, PDF('x'), { extra: { origin: 'https://evil.example' } }); ok('upload from a foreign origin is 403', r.s === 403, r.s);
r = await call(tab, 'PATCH', '/clients/' + cid + '/reports/' + rid, { title: 'x' }, { origin: 'https://evil.example' }); ok('rename from a foreign origin is 403', r.s === 403, r.s);
for (const body of ['null', '[]', '"t"', '{bad']) { r = await call(tab, 'PATCH', '/clients/' + cid + '/reports/' + rid, undefined, {}, body); ok('rename body ' + body + ' is 400', r.s === 400, r.s); }
for (const v of [123, ['a'], { a: 1 }, true]) { r = await call(tab, 'PATCH', '/clients/' + cid + '/reports/' + rid, { title: v }); ok('title ' + JSON.stringify(v) + ' is 400, never 500', r.s === 400, r.s); }

// ---- what the client sees on the door
r = await door(t1);
ok('the door lists her reports, newest first, with title, period and date', r.s === 200 && r.j.reports.length === 2 && r.j.reports[0].id === rid2 && r.j.reports[0].title === 'Renamed report' && r.j.reports[0].period === 'Jun to Aug 2026' && !!r.j.reports[0].date, r.j.reports);
ok('the door marks the new ones', r.j.reports.every((x) => x.is_new === true), r.j.reports);
ok('the door never shows another client\'s report or a storage key', !JSON.stringify(r.j).includes('Other client secret') && !JSON.stringify(r.j).includes(ridOther) && !JSON.stringify(r.j).includes('reports/'), r.j.reports);
fr = await doorFile(t1, rid); fb = new Uint8Array(await fr.arrayBuffer());
ok('she opens her report with her door', fr.status === 200 && fr.headers.get('content-type') === 'application/pdf' && fb.length === PDF('one').length, fr.status);
ok('the report is never cached', /no-store/.test(fr.headers.get('cache-control') || '') && !/public|max-age=[1-9]/.test(fr.headers.get('cache-control') || ''), fr.headers.get('cache-control'));
ok('the report downloads with a safe name, is not indexed and runs nothing', /^attachment; filename\*=UTF-8''/.test(fr.headers.get('content-disposition') || '') && /noindex/.test(fr.headers.get('x-robots-tag') || '') && fr.headers.get('x-content-type-options') === 'nosniff' && /sandbox/.test(fr.headers.get('content-security-policy') || ''), [...fr.headers]);
r = await door(t1); ok('once opened it is no longer new', r.j.reports.find((x) => x.id === rid).is_new === false && r.j.reports.find((x) => x.id === rid2).is_new === true, r.j.reports);
r = await call(tab, 'GET', '/clients/' + cid + '/reports'); const seen = r.j.reports.find((x) => x.id === rid);
ok('the founder sees it was opened', seen.opened === 1 && !!seen.last_opened_at && seen.is_new === 0, seen);
fr = await fetch(B + '/app/api/clients/' + cid + '/reports/' + rid2 + '/file', { headers: { cookie: tab } });
r = await door(t1); ok('a founder opening it does not clear the new mark', r.j.reports.find((x) => x.id === rid2).is_new === true);

// ---- ids and doors that belong to someone else
fr = await doorFile(t1, ridOther); ok('her door cannot open another client\'s report by its id', fr.status === 404, fr.status);
fr = await doorFile(t2, rid); ok('another client\'s door cannot open her report', fr.status === 404, fr.status);
fr = await doorFile(t1, 'rp_000000000000'); ok('a made-up report id is 404', fr.status === 404, fr.status);
fr = await doorFile(t1, 'x'.repeat(500)); ok('a huge report id is 404, not a crash', fr.status === 404, fr.status);
fr = await doorFile(t1, "rp_1' OR '1'='1"); ok('an injected report id is 404', fr.status === 404, fr.status);
fr = await doorFile('', rid); ok('no door and no sign-in gets nothing', fr.status === 401, fr.status);
fr = await doorFile('cd_' + 'a'.repeat(64), rid); ok('a made-up door gets nothing', fr.status === 404, fr.status);
fr = await fetch(B + '/app/api/door/reports/' + rid, { headers: { cookie: tab } }); ok('a founder session alone does not open the door route', fr.status === 401 || fr.status === 404, fr.status);
r = await call('', 'GET', '/door', undefined, { 'x-door': t2 }); ok('the other client\'s door lists only their own', r.j.reports.length === 1 && r.j.reports[0].id === ridOther, r.j.reports);
fr = await fetch(B + '/app/api/door/reports/' + rid, { method: 'DELETE', headers: { 'x-door': t1, 'x-uns': '1' } }); ok('the client cannot delete (read only)', fr.status === 404 || fr.status === 405, fr.status);
fr = await fetch(B + '/app/api/door/reports', { method: 'POST', headers: { 'x-door': t1, 'x-uns': '1' }, body: PDF('client') }); ok('the client cannot upload', fr.status === 404 || fr.status === 405, fr.status);

// ---- a switched-off door gets nothing
const t1old = t1;
await call(tab, 'DELETE', '/clients/' + cid + '/door');
r = await door(t1old); ok('a revoked door lists nothing', r.s === 404 && !r.j.reports, r.s);
fr = await doorFile(t1old, rid); ok('a revoked door opens nothing', fr.status === 404, fr.status);
const t3 = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url.split('#')[1];
fr = await doorFile(t3, rid); ok('a new door for the same client opens it again', fr.status === 200, fr.status);

// ---- replace the file, then delete
r = await up(tab, cid, PDF('replaced, longer than before'), { method: 'PUT', rid, title: null, period: null });
ok('replace: a new PDF under the same report, title kept', r.s === 200 && r.j.id === rid && r.j.title === 'LinkedIn report' && r.j.size === PDF('replaced, longer than before').length, r);
fr = await doorFile(t3, rid); fb = new Uint8Array(await fr.arrayBuffer());
ok('the door now serves the new file', fr.status === 200 && fb.length === PDF('replaced, longer than before').length, fb.length);
r = await up(tab, cid, PNG, { method: 'PUT', rid }); ok('replace with a non-PDF is refused and the old file stays', r.s === 415, r.s);
fr = await doorFile(t3, rid); ok('still the replaced PDF', fr.status === 200 && (await fr.arrayBuffer()).byteLength === PDF('replaced, longer than before').length);
r = await up(tab, cid, PDF('x'), { method: 'PUT', rid: ridOther }); ok('replace with another client\'s report id is 404', r.s === 404, r.s);
const dels = await Promise.all([1, 2, 3].map(() => call(tab, 'DELETE', '/clients/' + cid + '/reports/' + rid2)));
ok('three deletes at once: one 200, the rest 404, no 500', dels.filter((x) => x.s === 200).length === 1 && dels.every((x) => x.s === 200 || x.s === 404), dels.map((x) => x.s));
fr = await doorFile(t3, rid2); ok('a deleted report is gone from the door', fr.status === 404, fr.status);
r = await door(t3); ok('the door list no longer has it', r.j.reports.length === 1 && r.j.reports[0].id === rid, r.j.reports);
r = await call(tab, 'DELETE', '/clients/' + other + '/reports/' + rid); ok('delete under the wrong client is 404 and keeps the report', r.s === 404 && (await doorFile(t3, rid)).status === 200, r.s);

// ---- HTML in titles is stored as text (the pages escape it)
r = await up(tab, cid, PDF('xss'), { title: '<img src=x onerror=alert(1)>', period: '<script>alert(2)</script>', name: '"><svg onload=alert(3)>.pdf' });
ok('HTML in a title is kept as plain text', r.s === 200 && r.j.title === '<img src=x onerror=alert(1)>', r);
fr = await doorFile(t3, r.j.id); const cd = fr.headers.get('content-disposition') || '';
ok('the download name is encoded, never raw HTML or quotes', fr.status === 200 && !/[<>"]/.test(cd), cd);
r = await door(t3); ok('the door answer is JSON, never HTML', /application\/json/.test(r.h.get('content-type') || ''));

// ---- a client signed in with their own account (no door link) sees only their own reports
const lid = 'rep' + Date.now().toString(36);
r = await call(tab, 'POST', '/clients/' + cid + '/signin', { login_id: lid });
await call('', 'POST', '/reset', { token: r.j.path.split('#')[1], password: 'client-own-pass-123456' });
const me = (await login(lid, 'client-own-pass-123456')).cookie;
r = await call(me, 'GET', '/door'); ok('signed in, the client sees their reports', r.s === 200 && r.j.reports.some((x) => x.id === rid) && !JSON.stringify(r.j).includes(ridOther), r.j.reports);
fr = await fetch(B + '/app/api/door/reports/' + rid, { headers: { cookie: me } }); ok('signed in, the client opens their report', fr.status === 200, fr.status);
fr = await fetch(B + '/app/api/door/reports/' + ridOther, { headers: { cookie: me } }); ok('signed in, the client cannot open another client\'s report', fr.status === 404, fr.status);
r = await call(me, 'GET', '/clients/' + cid + '/reports'); ok('a client account cannot use the founders report list', r.s === 403, r.s);
r = await up(me, cid, PDF('client')); ok('a client account cannot upload', r.s === 403, r.s);
r = await call(me, 'DELETE', '/clients/' + cid + '/reports/' + rid); ok('a client account cannot delete', r.s === 403, r.s);
await call(tab, 'POST', '/clients/' + cid + '/signin/off');
fr = await fetch(B + '/app/api/door/reports/' + rid, { headers: { cookie: me } }); ok('a switched-off sign-in opens nothing', fr.status === 401, fr.status);

// ---- the cap: 100 reports a client
sql("INSERT INTO client_reports(id,client_id,title,name,size,r2_key,is_new,created_by,created_at,file_at,updated_at) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 100) SELECT 'rp_fill' || i, '" + other + "', 'fill', 'f.pdf', 1, 'reports/none', 0, 'test', '2020-01-01', '2020-01-01', '2020-01-01' FROM n");
r = await up(tab, other, PDF('over')); ok('the 102nd report for one client is refused', r.s === 409, r.s);

done('reports');
