// Audience API test (1.9.47): LinkedIn's big analytics export saved for one client, read back on that client's Analytics tab.
// Runs against the throw-away local server started by test/run.mjs (UNS_BASE). Made-up numbers only.
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { ok, done, login, call } from '../helpers.mjs';

const tab = (await login('tabish')).cookie, con = await login('contractor1');
const A = (cid, cookie = tab, extra = {}) => call(cookie, 'GET', '/analytics?client=' + cid, undefined, extra);

// ---- a home-made big export (a real one is a zip of sheets; this one has the three sheets we read)
function zip(parts) {
  const enc = new TextEncoder(), locals = [], centrals = []; let off = 0;
  for (const [name, data, lie] of parts) {
    const raw = enc.encode(data), body = deflateRawSync(raw), nm = enc.encode(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(lie || raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(lie || raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, body); centrals.push(ch, nm); off += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(parts.length, 8); end.writeUInt16LE(parts.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sheetXml = (rows) => '<worksheet><sheetData>' + rows.map((r, i) => '<row r="' + (i + 1) + '">' + r.map((v, j) => '<c r="' + 'ABC'[j] + (i + 1) + '" t="inlineStr"><is><t>' + esc(v) + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>';
function book(sheets) {
  const wb = '<workbook xmlns:r="x"><sheets>' + sheets.map(([n], i) => '<sheet name="' + esc(n) + '" r:id="rId' + (i + 3) + '" sheetId="' + (i + 1) + '"/>').join('') + '</sheets></workbook>';
  const rels = '<Relationships>' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 3) + '" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>';
  return zip([['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', rels], ...sheets.map(([, rows], i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(rows)])]);
}
const D = (rows) => [['Top Demographics', 'Value', 'Percentage'], ...rows];
const file = (viewers, followers, period = '7/1/2026 - 12/18/2026') => book([
  ['DISCOVERY', [['Overall Performance', period]]],
  ['AUDIENCE DEMOGRAPHICS', D(followers || [['Location', 'Lahore', '2%']])],
  ['CONTENT DEMOGRAPHICS', D(viewers || [['Location', 'Copenhagen Metropolitan Area', '8%'], ['Location', 'Amsterdam Area', '< 1%'], ['Industry', 'IT Services and IT Consulting', '10%']])]
]);
const b64 = (buf) => Buffer.from(buf).toString('base64');
const up = (cid, buf, cookie = tab, extra = {}) => call(cookie, 'POST', '/clients/' + cid + '/audience', { file: b64(buf) }, extra);

const cA = (await call(tab, 'POST', '/clients', { name: 'Aud Client ' + Date.now(), owner: 'Ali' })).j.id;
const cEvil = '<img src=x onerror=alert(1)>EVILAUD';
const cB = (await call(tab, 'POST', '/clients', { name: cEvil, owner: 'Tabish' })).j.id;
ok('two test clients created', !!cA && !!cB);

// ---- nothing yet
let r = await A(cA);
ok('before any file the client has no audience', r.s === 200 && r.j.audience === null, r.j && r.j.audience);

// ---- save, read back
r = await up(cA, file());
ok('a good file is saved with 200', r.s === 200 && r.j.ok === true, r);
r = await A(cA);
const au = r.j.audience;
ok('the audience comes back on the client tab: period, viewers and followers', au && au.from === '2026-07-01' && au.to === '2026-12-18' && au.viewers.length === 3 && au.followers.length === 1, au);
ok('a share under 1% stays a small share', au.viewers.find(x => x.value === 'Amsterdam Area').small === true);
ok('the answer says who saved it and when, and carries no file', typeof au.updated_at === 'string' && typeof au.updated_by === 'string' && !JSON.stringify(r.j).includes(b64(file()).slice(0, 40)));
ok('another client has no audience', (await A(cB)).j.audience === null);
ok('the everyone answer does not carry an audience', (await call(tab, 'GET', '/analytics?owner=All')).j.audience === undefined);

// ---- replace, replay, double
const second = file([['Location', 'Lahore', '30%']], [['Seniority', 'Senior', '35%']], '10/1/2026 - 12/18/2026');
r = await up(cA, second); ok('a second file replaces the first', r.s === 200);
r = await A(cA); ok('only the newest file is kept', r.j.audience.viewers.length === 1 && r.j.audience.viewers[0].value === 'Lahore' && r.j.audience.from === '2026-10-01', r.j.audience);
const many = await Promise.all(Array.from({ length: 15 }, () => up(cA, second)));
ok('15 uploads of the same file at once all answer 200', many.every(x => x.s === 200), many.map(x => x.s));
r = await A(cA); ok('...and the answer is still one clean audience', r.s === 200 && r.j.audience.viewers.length === 1, r.j.audience);

// ---- text in the file is data
const evil = '<img src=x onerror=alert(1)>EVIL';
r = await up(cB, file([['Location', evil, '5%'], ['Job title', 'x'.repeat(300), '2%']]));
ok('HTML in a value is accepted as plain text', r.s === 200, r);
r = await A(cB);
ok('...and comes back as text, cut short, in JSON with nosniff', r.j.audience.viewers[0].value === evil && r.j.audience.viewers[1].value.length <= 80 && /application\/json/.test(r.h.get('content-type')) && r.h.get('x-content-type-options') === 'nosniff');

// ---- bad files
const sample = readFileSync(new URL('../fixtures/li-export-sample.xlsx', import.meta.url));
for (const [name, body] of [['no file', {}], ['empty file', { file: '' }], ['a number', { file: 5 }], ['not base64', { file: 'not base64 !!!' }], ['base64 of text', { file: b64(Buffer.from('hello world, I am not a zip file at all')) }],
  ['the single post export', { file: b64(sample) }], ['a book without audience sheets', { file: b64(book([['DISCOVERY', [['Overall Performance', '7/1/2026 - 12/18/2026']]]])) }],
  ['too big', { file: b64(Buffer.alloc(80000, 7)) }], ['a zip bomb', { file: b64(zip([['xl/workbook.xml', '\0'.repeat(5000000), 100]])) }], ['a list as the body', [1, 2]], ['null', null]]) {
  r = await call(tab, 'POST', '/clients/' + cA + '/audience', body);
  ok('bad file "' + name + '" is 400 or 413, never 500', r.s === 400 || r.s === 413, r.s);
}
r = await A(cA); ok('after all the bad files the saved audience is unchanged', r.j.audience.viewers.length === 1 && r.j.audience.viewers[0].value === 'Lahore', r.j.audience);
r = await call(tab, 'POST', '/clients/' + cA + '/audience', undefined, {}, '{bad json'); ok('broken JSON is 400', r.s === 400, r.s);
r = await call(tab, 'POST', '/clients/' + cA + '/audience', undefined, {}, '{"file":"' + 'A'.repeat(200000) + '"}'); ok('a body over 100 KB is 413', r.s === 413, r.s);

// ---- someone else's id, made-up ids, odd ids
for (const id of ['nope', 'cl_zzzz', '..%2F..%2Fetc', 'a%20b', '__proto__', 'x'.repeat(300)]) {
  r = await up(id, file()); ok('client id "' + id.slice(0, 20) + '" is 404, nothing saved', r.s === 404, r.s);
}
r = await call(tab, 'GET', '/clients/' + cA + '/audience'); ok('GET on the upload route is not a read (404)', r.s === 404 || r.s === 405, r.s);
r = await call(tab, 'PATCH', '/clients/' + cA + '/audience', {}); ok('PATCH is not a write (404)', r.s === 404 || r.s === 405, r.s);

// ---- who may do it
r = await up(cA, file(), ''); ok('signed out is 401', r.s === 401, r.s);
r = await up(cA, file(), 'uns_app=' + 'b'.repeat(64)); ok('made-up session cookie is 401', r.s === 401, r.s);
r = await up(cA, file(), con.cookie); ok('contractor role is 403', r.s === 403, r.s);
r = await call(con.cookie, 'DELETE', '/clients/' + cA + '/audience'); ok('contractor cannot delete either (403)', r.s === 403, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await up(cA, file(), '', { authorization: 'Bearer ' + tk }); ok('Claude token cannot save an audience (403)', r.s === 403, r.s);
r = await call('', 'DELETE', '/clients/' + cA + '/audience', undefined, { authorization: 'Bearer ' + tk }); ok('Claude token cannot delete one either (403)', r.s === 403, r.s);
r = await A(cA, '', { authorization: 'Bearer ' + tk }); ok('Claude token cannot read it on the client tab (403)', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await up(cA, file(), tab, { 'x-uns': null }); ok('save without the x-uns header is 403', r.s === 403, r.s);
r = await up(cA, file(), tab, { origin: 'https://evil.example' }); ok('save from a foreign origin is 403', r.s === 403, r.s);
r = await call(tab, 'DELETE', '/clients/' + cA + '/audience', undefined, { 'x-uns': null }); ok('delete without the x-uns header is 403', r.s === 403, r.s);
r = await A(cA); ok('none of those changed anything', r.j.audience.viewers[0].value === 'Lahore');

// ---- remove
r = await call(tab, 'DELETE', '/clients/' + cA + '/audience'); ok('remove answers 200', r.s === 200 && r.j.ok === true, r);
ok('...and the audience is gone', (await A(cA)).j.audience === null);
r = await call(tab, 'DELETE', '/clients/' + cA + '/audience'); ok('removing again is harmless (200)', r.s === 200, r.s);
r = await call(tab, 'DELETE', '/clients/nope/audience'); ok('remove for an unknown client is 404', r.s === 404, r.s);
ok('the other client keeps its audience', (await A(cB)).j.audience !== null);

done('audience API');
