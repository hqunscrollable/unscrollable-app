// 1.9.28 Approval items on the client door: things that are not posts (an About text, an email signature, an email sequence).
// The team adds an item, sends it, the client approves the whole item or asks for changes, and can comment on one part.
// Approved items are locked: a change is a new version, waiting on the client again. Every name and file here is made up.
import { ok, done, login, call, sql, sqlRows, B } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, meh = (await login('mehak')).cookie, con = await login('contractor1');
sql("UPDATE users SET email = 'tabish-test@example.com' WHERE login_id = 'tabish'");
sql("UPDATE users SET email = 'mehak-test@example.com' WHERE login_id = 'mehak'");
const asc = (s) => [...s].map((c) => c.charCodeAt(0));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...asc('IHDR'), 0, 0, 0, 2, 0, 0, 0, 1, 8, 6, 0, 0, 0, 1, 2, 3]);
const PDF = new Uint8Array(asc('%PDF-1.7\n% made up item file\n%%EOF\n'));
async function up(cookie, cid, iid, body, extra = {}) {
  const h = { 'x-uns': '1', 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent('signature.png'), ...(cookie ? { cookie } : {}), ...extra };
  for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
  const r = await fetch(B + '/app/api/clients/' + cid + '/items/' + iid + '/files', { method: 'POST', headers: h, body });
  let j = null; try { j = await r.json(); } catch { /* none */ }
  return { s: r.status, j };
}
const door = (token, method, path, body) => call('', method, '/door' + path, body, { 'x-door': token });
const P = (cid) => '/clients/' + cid + '/items';

let r = await call(tab, 'POST', '/clients', { name: 'Items Client ' + Date.now(), owner: 'Tabish' }); const cid = r.j.id;
r = await call(tab, 'POST', '/clients', { name: 'Other Items Client ' + Date.now(), owner: 'Ali' }); const other = r.j.id;
const t1 = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url.split('#')[1];
const t2 = (await call(tab, 'POST', '/clients/' + other + '/door', {})).j.url.split('#')[1];

// ---- 1. anyone on the team adds an item: here Mehak, with three parts
const seq = [{ label: 'Email 1', text: 'Hi there,\n\nFirst email.' }, { label: 'Email 2', text: 'Second email.' }, { label: 'Email 3', text: 'Third email.' }];
r = await call(meh, 'POST', P(cid), { title: '3-email sequence', parts: seq });
ok('a founder (Mehak) adds an item as a draft', r.s === 200 && /^ci_[0-9a-f]{12}$/.test(r.j.id) && r.j.status === 'draft' && r.j.version === 1 && r.j.parts.length === 3 && r.j.created_by === 'Mehak', r);
const iSeq = r.j.id;
r = await call(tab, 'POST', P(cid), { title: 'LinkedIn About', parts: [{ label: 'About', text: 'I help people move abroad.' }] }); const iAbout = r.j.id;
r = await call(tab, 'POST', P(cid), { title: 'Email signature', parts: [{ label: 'Signature', text: '' }] });
ok('a part with no text and no file is refused', r.s === 400, r);
r = await call(tab, 'POST', P(cid), { title: 'Email signature', parts: [{ label: 'Signature', text: 'placeholder' }] }); const iSig = r.j.id;
r = await up(tab, cid, iSig, PNG);
ok('a PNG goes up for an item', r.s === 200 && /^cf_[0-9a-f]{12}$/.test(r.j.id) && r.j.mime === 'image/png' && !JSON.stringify(r.j).includes('items/'), r);
const fSig = r.j.id;
r = await call(tab, 'PUT', P(cid) + '/' + iSig, { version: 1, parts: [{ label: 'Signature', text: '', file_id: fSig }] });
ok('a draft changes in place (still version 1)', r.s === 200 && r.j.version === 1 && r.j.status === 'draft' && r.j.parts[0].file_id === fSig, r);
r = await call(tab, 'POST', P(other), { title: 'Other secret item', parts: [{ text: 'secret words' }] }); const iOther = r.j.id;
r = await up(tab, other, iOther, PDF); const fOther = r.j.id;
r = await call(tab, 'PUT', P(other) + '/' + iOther, { version: 1, parts: [{ text: 'secret words', file_id: fOther }] }); ok('a PDF in a part', r.s === 200, r);
r = await up(tab, cid, iSig, PNG); const fLoose = r.j.id;   // uploaded, never put in a part

// ---- 2. drafts stay hidden from the client
r = await door(t1, 'GET', '');
ok('the door shows no drafts', r.s === 200 && Array.isArray(r.j.items) && r.j.items.length === 0, r.j.items);
r = await door(t1, 'GET', '/items/' + iSeq); ok('a draft cannot be opened on the door', r.s === 404, r.s);

// ---- 3. send to the client
for (const i of [iSeq, iAbout, iSig]) { r = await call(tab, 'POST', P(cid) + '/' + i + '/send', { version: 1 }); ok('send ' + i, r.s === 200 && r.j.status === 'pending', r); }
r = await call(tab, 'POST', P(cid) + '/' + iSeq + '/send', { version: 1 }); ok('sending twice is 409', r.s === 409, r.s);
await call(tab, 'POST', P(other) + '/' + iOther + '/send', { version: 1 });
r = await door(t1, 'GET', '');
ok('the door lists the three sent items, waiting on them', r.j.items.length === 3 && r.j.items.every((x) => x.status === 'pending'), r.j.items);
ok('the door never shows another client\'s item, who wrote it or storage keys', !JSON.stringify(r.j.items).includes('secret') && !JSON.stringify(r.j.items).includes('Mehak') && !JSON.stringify(r.j.items).includes('items/'), r.j.items);
r = await door(t1, 'GET', '/items/' + iSeq);
ok('the client opens an item with all its parts', r.s === 200 && r.j.parts.length === 3 && r.j.parts[1].label === 'Email 2' && r.j.version === 1 && r.j.can_answer === true, r.j);
r = await door(t1, 'GET', '/items/' + iSig);
ok('a part with a file shows the file, not its key', r.j.parts[0].file && r.j.parts[0].file.id === fSig && r.j.parts[0].file.mime === 'image/png' && !JSON.stringify(r.j).includes('items/'), r.j);
let fr = await fetch(B + '/app/api/door/items/' + iSig + '/files/' + fSig, { headers: { 'x-door': t1 } });
ok('the client opens the signature image', fr.status === 200 && fr.headers.get('content-type') === 'image/png' && /no-store/.test(fr.headers.get('cache-control') || ''), fr.status);
fr = await fetch(B + '/app/api/door/items/' + iSig + '/files/' + fOther, { headers: { 'x-door': t1 } }); ok('a file of another client\'s item is 404 under her item', fr.status === 404, fr.status);
fr = await fetch(B + '/app/api/door/items/' + iSig + '/files/' + fLoose, { headers: { 'x-door': t1 } }); ok('a file of her item that is not in the version she sees is 404', fr.status === 404, fr.status);
fr = await fetch(B + '/app/api/clients/' + cid + '/items/' + iSig + '/files/' + fLoose, { headers: { cookie: tab } }); ok('the team can open it', fr.status === 200, fr.status);
fr = await fetch(B + '/app/api/door/items/' + iOther + '/files/' + fOther, { headers: { 'x-door': t1 } }); ok('her door cannot open another client\'s item file', fr.status === 404, fr.status);
fr = await fetch(B + '/app/api/door/items/' + iOther + '/files/' + fOther, { headers: { 'x-door': t2 } }); ok('the other client opens their own file', fr.status === 200, fr.status);
r = await door(t1, 'GET', '/items/' + iOther); ok('her door cannot open another client\'s item', r.s === 404, r.s);
r = await door(t2, 'GET', '/items/' + iSeq); ok('another door cannot open her item', r.s === 404, r.s);

// ---- 4. comments on one part, or the whole item
r = await door(t1, 'POST', '/items/' + iSeq + '/comments', { part: 1, text: 'Can email 2 be shorter?' });
ok('the client comments on one part', r.s === 200 && !!r.j.id, r);
r = await door(t1, 'POST', '/items/' + iSeq + '/comments', { text: 'Overall I like it.' }); ok('a general comment', r.s === 200, r);
r = await door(t1, 'POST', '/items/' + iSeq + '/comments', { part: 3, text: 'x' }); ok('a part that does not exist is 400', r.s === 400, r.s);
r = await door(t1, 'POST', '/items/' + iSeq + '/comments', { part: '1', text: 'x' }); ok('a part sent as text is 400', r.s === 400, r.s);
r = await door(t1, 'POST', '/items/' + iSeq + '/comments', { text: '   ' }); ok('an empty comment is 400', r.s === 400, r.s);
r = await door(t1, 'POST', '/items/' + iSeq + '/comments', { text: 'y'.repeat(5000) }); ok('a long comment is cut, not refused', r.s === 200, r.s);
r = await door(t1, 'POST', '/items/' + iSeq + '/comments', { text: '<img src=x onerror=alert(1)>' }); ok('HTML in a comment is kept as text', r.s === 200, r.s);
r = await door(t1, 'POST', '/items/' + iOther + '/comments', { text: 'hijack' }); ok('commenting on another client\'s item is 404', r.s === 404, r.s);
r = await call(meh, 'POST', P(cid) + '/' + iSeq + '/comments', { part: 1, text: 'Yes, will do.' }); ok('the team answers on the same part', r.s === 200, r);
r = await door(t1, 'GET', '/items/' + iSeq);
const cms = r.j.comments;
ok('the door shows the comments with their part, team as Team', cms.length === 5 && cms[0].part === 1 && cms[0].by !== 'Mehak' && cms.find((c) => c.side === 'us').by === 'Team' && cms.find((c) => c.text.startsWith('<img')).text === '<img src=x onerror=alert(1)>' && cms.some((c) => c.text.length === 1000), cms);
let lg = sqlRows("SELECT detail FROM activity_log WHERE action = 'item_alert' AND entity_id = '" + iSeq + "'");
ok('a client comment alerts the person who added it and Tabish', lg.length >= 1 && lg.every((x) => /mehak/.test(x.detail) && /tabish/.test(x.detail)), lg);
r = await call(tab, 'GET', '/delivery');
ok('the client comment is in the team inbox', JSON.stringify(r.j.inbox || []).includes('Can email 2 be shorter?'));

// ---- 5. the whole item: approve or ask for changes, never one part
r = await door(t1, 'POST', '/items/' + iSeq + '/approve', { version: 1, part: 0 });
ok('approving the whole item (a part number is ignored)', r.s === 200, r);
r = await door(t1, 'GET', '/items/' + iSeq); ok('the item is approved and locked', r.j.status === 'approved' && r.j.can_answer === false && !!r.j.approved, r.j);
r = await door(t1, 'POST', '/items/' + iSeq + '/approve', { version: 1 }); ok('approving again is 409', r.s === 409, r.s);
r = await door(t1, 'POST', '/items/' + iSeq + '/changes', { version: 1, note: 'actually change it' }); ok('asking for changes on an approved item is 409', r.s === 409, r.s);
lg = sqlRows("SELECT detail FROM activity_log WHERE action = 'item_alert' AND entity_id = '" + iSeq + "' AND detail LIKE '%approved%'");
ok('the approval alerts Mehak and Tabish', lg.length === 1 && /mehak/.test(lg[0].detail) && /tabish/.test(lg[0].detail), lg);
r = await door(t1, 'POST', '/items/' + iAbout + '/changes', { version: 1, note: 'no' }); ok('a change note under 3 characters is 400', r.s === 400, r.s);
r = await door(t1, 'POST', '/items/' + iAbout + '/changes', { version: 1, note: 'Say Poland, not Europe.' }); ok('the client asks for changes', r.s === 200, r);
r = await door(t1, 'POST', '/items/' + iAbout + '/approve', { version: 1 }); ok('approving after asking for changes is 409 until a new version', r.s === 409, r.s);
lg = sqlRows("SELECT detail FROM activity_log WHERE action = 'item_alert' AND entity_id = '" + iAbout + "'");
ok('Tabish added it himself: the alert goes to him once', lg.length === 1 && lg[0].detail === 'changes: tabish', lg);
r = await door(t1, 'POST', '/items/' + iSig + '/approve', { version: '1' }); ok('a version sent as text is 400', r.s === 400, r.s);
r = await door(t1, 'POST', '/items/' + iSig + '/approve', { version: 9 }); ok('a version the client never saw is 409', r.s === 409, r.s);
const both = await Promise.all([door(t1, 'POST', '/items/' + iSig + '/approve', { version: 1 }), door(t1, 'POST', '/items/' + iSig + '/approve', { version: 1 }), door(t1, 'POST', '/items/' + iSig + '/changes', { version: 1, note: 'Change the colour' })]);
ok('three answers at once: exactly one wins, the rest 409, no 500', both.filter((x) => x.s === 200).length === 1 && both.every((x) => x.s === 200 || x.s === 409), both.map((x) => x.s));

// ---- 6. a change to an approved item is a new version, waiting on the client again
r = await call(meh, 'PUT', P(cid) + '/' + iSeq, { version: 1, parts: [seq[0], { label: 'Email 2', text: 'Shorter.' }, seq[2]] });
ok('editing an approved item makes version 2, waiting on the client', r.s === 200 && r.j.version === 2 && r.j.status === 'pending' && r.j.approved_version === 1, r);
r = await call(meh, 'PUT', P(cid) + '/' + iSeq, { version: 1, parts: seq }); ok('an edit based on an old version is 409', r.s === 409, r.s);
r = await call(tab, 'GET', P(cid) + '/' + iSeq);
ok('the team sees both versions: what was approved and what is new', r.s === 200 && r.j.versions.length === 2 && r.j.versions[0].version === 1 && r.j.versions[0].parts[1].text === 'Second email.' && r.j.versions[1].parts[1].text === 'Shorter.', r.j.versions);
r = await door(t1, 'GET', '/items/' + iSeq); ok('the client sees version 2 and can answer it', r.j.version === 2 && r.j.can_answer && r.j.parts[1].text === 'Shorter.', r.j);
r = await door(t1, 'POST', '/items/' + iSeq + '/approve', { version: 1 }); ok('approving the old version is 409', r.s === 409, r.s);
r = await call(tab, 'PUT', P(cid) + '/' + iAbout, { version: 1, parts: [{ label: 'About', text: 'I help people move to Poland.' }] });
ok('a change after "changes" goes back to waiting', r.s === 200 && r.j.version === 2 && r.j.status === 'pending', r);
r = await door(t1, 'POST', '/items/' + iAbout + '/approve', { version: 2 }); ok('now it can be approved', r.s === 200, r.s);

// ---- 7. who may do this
for (const [m, p, body] of [['GET', P(cid)], ['POST', P(cid), { title: 'x', parts: [{ text: 'x' }] }], ['GET', P(cid) + '/' + iSeq], ['PUT', P(cid) + '/' + iSeq, { version: 2, parts: [{ text: 'x' }] }], ['POST', P(cid) + '/' + iSeq + '/send', { version: 2 }], ['POST', P(cid) + '/' + iSeq + '/comments', { text: 'x' }], ['DELETE', P(cid) + '/' + iSeq]]) {
  for (const [who, ck] of [['signed out', ''], ['made-up session', 'uns_app=' + 'c'.repeat(64)], ['contractor', con.cookie]]) {
    r = await call(ck, m, p, body);
    ok(who + ' cannot ' + m + ' ' + p.split('/').slice(3).join('/'), who === 'contractor' ? r.s === 403 : r.s === 401, r.s);
  }
}
r = await up('', cid, iSeq, PNG); ok('signed out cannot upload an item file', r.s === 401, r.s);
r = await up(con.cookie, cid, iSeq, PNG); ok('a contractor cannot upload an item file', r.s === 403, r.s);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'GET', P(cid), undefined, { authorization: 'Bearer ' + cl }); ok('a Claude token cannot list items', r.s === 403, r.s);
r = await call('', 'POST', P(cid), { title: 'x', parts: [{ text: 'x' }] }, { authorization: 'Bearer ' + cl }); ok('a Claude token cannot add an item', r.s === 403, r.s);
r = await call('', 'GET', '/door/items/' + iSeq, undefined, { authorization: 'Bearer ' + cl }); ok('a Claude token opens no item on the door', r.s === 401, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'POST', P(cid), { title: 'x', parts: [{ text: 'x' }] }, { 'x-uns': null }); ok('adding with no x-uns header is 403', r.s === 403, r.s);
r = await call(tab, 'POST', P(cid), { title: 'x', parts: [{ text: 'x' }] }, { origin: 'https://evil.example' }); ok('adding from a foreign origin is 403', r.s === 403, r.s);
r = await up(tab, cid, iSeq, PNG, { origin: 'https://evil.example' }); ok('uploading from a foreign origin is 403', r.s === 403, r.s);
r = await call('', 'POST', '/door/items/' + iSeq + '/approve', { version: 2 }, { 'x-door': t1, 'x-uns': null }); ok('a door answer with no x-uns header is 403', r.s === 403, r.s);
r = await call('', 'POST', '/door/items/' + iSeq + '/approve', { version: 2 }, { 'x-door': t1, origin: 'https://evil.example' }); ok('a door answer from a foreign origin is 403', r.s === 403, r.s);
r = await call('', 'GET', '/door/items/' + iSeq, undefined, { 'x-door': 'cd_' + 'a'.repeat(64) }); ok('a made-up door gets nothing', r.s === 404, r.s);
r = await call('', 'GET', '/door/items/' + iSeq); ok('no door and no sign-in gets nothing', r.s === 401, r.s);
r = await call(tab, 'GET', '/door/items/' + iSeq); ok('a founder session alone does not open the door route', r.s === 401 || r.s === 404, r.s);

// ---- 8. ids that belong to something else, bad and huge input
r = await call(tab, 'GET', P(other) + '/' + iSeq); ok('an item id under the wrong client is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', P(other) + '/' + iSeq, { version: 2, parts: [{ text: 'hijack' }] }); ok('editing under the wrong client is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', P(cid) + '/' + iSeq, { version: 2, parts: [{ text: 'x', file_id: fOther }] }); ok('using another client\'s file in a part is 400', r.s === 400, r.s);
r = await call(tab, 'PUT', P(cid) + '/' + iSeq, { version: 2, parts: [{ text: 'x', file_id: 'cf_000000000000' }] }); ok('a made-up file id in a part is 400', r.s === 400, r.s);
r = await call(tab, 'GET', P(cid) + "/ci_1' OR '1'='1"); ok('an injected item id is 404', r.s === 404, r.s);
r = await call(tab, 'GET', P(cid) + '/' + 'x'.repeat(500)); ok('a huge item id is 404', r.s === 404, r.s);
r = await call(tab, 'POST', P('c_nope'), { title: 'x', parts: [{ text: 'x' }] }); ok('a missing client is 404', r.s === 404, r.s);
for (const body of ['null', '[]', '"t"', '{bad']) { r = await call(tab, 'POST', P(cid), undefined, {}, body); ok('body ' + body + ' is 400', r.s === 400, r.s); }
for (const v of [123, ['a'], { a: 1 }, true, null]) { r = await call(tab, 'POST', P(cid), { title: v, parts: [{ text: 'x' }] }); ok('title ' + JSON.stringify(v) + ' is 400, never 500', r.s === 400, r.s); }
for (const v of [null, 'x', [], {}, [null], [1], Array.from({ length: 30 }, () => ({ text: 'x' }))]) { r = await call(tab, 'POST', P(cid), { title: 'x', parts: v }); ok('parts ' + JSON.stringify(v).slice(0, 30) + ' is 400', r.s === 400, r.s); }
r = await call(tab, 'POST', P(cid), { title: '<script>alert(1)</script>', parts: [{ label: '<b>x</b>', text: '<img src=x onerror=alert(2)>' }] });
ok('HTML in a title, label and text is kept as plain text', r.s === 200 && r.j.title === '<script>alert(1)</script>' && r.j.parts[0].text === '<img src=x onerror=alert(2)>', r);
await call(tab, 'DELETE', P(cid) + '/' + r.j.id);
r = await up(tab, cid, iSeq, new Uint8Array(asc('<svg onload=alert(1)>'))); ok('an SVG or HTML file is refused (415)', r.s === 415, r.s);
r = await up(tab, cid, iSeq, new Uint8Array(0)); ok('an empty file is refused', r.s === 400, r.s);
const big = new Uint8Array(10 * 1024 * 1024 + 10); big.set(PNG);
r = await up(tab, cid, iSeq, big); ok('a file over 10 MB is refused (413)', r.s === 413, r.s);
r = await up(tab, other, iSeq, PNG); ok('uploading under the wrong client is 404', r.s === 404, r.s);
r = await door(t1, 'POST', '/items/' + iSeq + '/approve', undefined); ok('a door answer with no body is 400', r.s === 400, r.s);

// ---- 9. the client can never change or add items, or upload
fr = await fetch(B + '/app/api/door/items/' + iSeq, { method: 'PUT', headers: { 'x-door': t1, 'x-uns': '1', 'content-type': 'application/json' }, body: '{"parts":[{"text":"mine"}]}' }); ok('the client cannot edit an item', fr.status === 404 || fr.status === 405, fr.status);
fr = await fetch(B + '/app/api/door/items/' + iSeq + '/files', { method: 'POST', headers: { 'x-door': t1, 'x-uns': '1' }, body: PNG }); ok('the client cannot upload a file', fr.status === 404 || fr.status === 405, fr.status);
fr = await fetch(B + '/app/api/door/items', { method: 'POST', headers: { 'x-door': t1, 'x-uns': '1', 'content-type': 'application/json' }, body: '{"title":"x"}' }); ok('the client cannot add an item', fr.status === 404 || fr.status === 405, fr.status);

// ---- 10. delete: gone from the door, its files too
r = await call(tab, 'DELETE', P(other) + '/' + iSig); ok('delete under the wrong client is 404', r.s === 404, r.s);
const dels = await Promise.all([1, 2, 3].map(() => call(tab, 'DELETE', P(cid) + '/' + iSig)));
ok('three deletes at once: one 200, the rest 404, no 500', dels.filter((x) => x.s === 200).length === 1 && dels.every((x) => x.s === 200 || x.s === 404), dels.map((x) => x.s));
r = await door(t1, 'GET', '/items/' + iSig); ok('a deleted item is gone from the door', r.s === 404, r.s);
fr = await fetch(B + '/app/api/door/items/' + iSig + '/files/' + fSig, { headers: { 'x-door': t1 } }); ok('its file is gone too', fr.status === 404, fr.status);
ok('its rows are gone', sqlRows("SELECT COUNT(*) AS n FROM client_item_files WHERE item_id = '" + iSig + "'")[0].n === 0 && sqlRows("SELECT COUNT(*) AS n FROM client_item_comments WHERE item_id = '" + iSig + "'")[0].n === 0);

// ---- 11. a client signed in with their own account sees only their own items
const lid = 'itm' + Date.now().toString(36);
r = await call(tab, 'POST', '/clients/' + cid + '/signin', { login_id: lid });
await call('', 'POST', '/reset', { token: r.j.path.split('#')[1], password: 'client-own-pass-123456' });
const me = (await login(lid, 'client-own-pass-123456')).cookie;
r = await call(me, 'GET', '/door'); ok('signed in, she sees her own items', r.s === 200 && r.j.items.length === 2 && !JSON.stringify(r.j.items).includes('secret'), r.j.items);
r = await call(me, 'GET', '/door/items/' + iOther); ok('signed in, another client\'s item is 404', r.s === 404, r.s);
r = await call(me, 'GET', P(cid)); ok('a client account cannot use the team routes', r.s === 403, r.s);

// ---- 12. a switched-off door opens nothing
await call(tab, 'DELETE', '/clients/' + cid + '/door');
r = await door(t1, 'GET', '/items/' + iSeq); ok('a revoked door cannot open an item', r.s === 404, r.s);
r = await door(t1, 'POST', '/items/' + iSeq + '/approve', { version: 2 }); ok('a revoked door cannot approve', r.s === 404, r.s);
r = await call(tab, 'GET', P(cid) + '/' + iSeq); ok('and nothing changed', r.j.status === 'pending' && r.j.version === 2, r.j.status);

// ---- 13. the client page has its home screen icon, with no sign-in (never ship without icons)
{
  const page = await (await fetch(B + '/app/c/')).text();
  ok('the client page names a home screen icon', page.includes('rel="apple-touch-icon" href="/app/icon-180.png"') && !page.includes('rel="manifest"'), page.slice(0, 80));
  for (const f of ['icon-180.png', 'icon-192.png']) {
    const g = await fetch(B + '/app/' + f);
    ok(f + ' loads without signing in', g.status === 200 && String(g.headers.get('content-type')).startsWith('image/png'), g.status);
  }
}

done('approval items');
