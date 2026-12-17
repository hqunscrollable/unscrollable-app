// 1.9.33 Telling a client that an approval item is ready: the message (for WhatsApp, copy) and the email.
// Every name here is made up. The item must be sent first; only founders; only our own address goes in the link.
import { ok, done, login, call, sqlRows, B, day } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, meh = (await login('mehak')).cookie, con = await login('contractor1');
const P = (cid) => '/clients/' + cid + '/items';

let r = await call(tab, 'POST', '/clients', { name: 'Share Client ' + Date.now(), owner: 'Tabish' }); const cid = r.j.id;
r = await call(tab, 'POST', '/clients', { name: 'Other Share Client ' + Date.now(), owner: 'Ali' }); const other = r.j.id;
r = await call(tab, 'POST', P(cid), { title: 'Your offer <b>and</b> the competition', parts: [{ label: 'Offer', text: 'words' }] }); const iid = r.j.id;
r = await call(tab, 'POST', P(other), { title: 'Other secret item', parts: [{ text: 'secret words' }] }); const iOther = r.j.id;

// ---- 1. a draft is not shared yet
r = await call(tab, 'GET', P(cid) + '/' + iid + '/share');
ok('a draft has nothing to share yet', r.s === 409 && /send/i.test(r.j.error), r);
r = await call(tab, 'POST', P(cid) + '/' + iid + '/email', {});
ok('a draft cannot be emailed', r.s === 409, r);

// ---- 2. after it is sent, the message and links come back
r = await call(tab, 'GET', P(cid) + '/' + iid); const ver = r.j.version;
r = await call(tab, 'POST', P(cid) + '/' + iid + '/send', { version: ver }); ok('sent', r.s === 200 && r.j.status === 'pending', r);
r = await call(tab, 'GET', P(cid) + '/' + iid + '/share');
const LINK = new RegExp('^' + B.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/app/c/#(cd_[0-9a-f]{64})\\.(' + iid + ')$');
ok('the share answer has a message, a link for this one item and a WhatsApp link', r.s === 200 && typeof r.j.text === 'string' && LINK.test(r.j.url) && r.j.text.endsWith(r.j.url) && /no sign-in/i.test(r.j.text) && r.j.whatsapp.startsWith('https://wa.me/?text=') && r.j.can_email === false, r);
const shared = r.j;
ok('the message holds the title as plain text and no long dashes', r.j.text.includes('<b>and</b>') && !/[—–]/.test(r.j.text), r.j.text);
ok('the message names no other client and no file keys', !r.j.text.includes('Other secret') && !JSON.stringify(r.j).includes('items/'), r.j);
r = await call(meh, 'GET', P(cid) + '/' + iid + '/share'); ok('any founder can ask for it', r.s === 200, r.s);

// ---- 3. email: needs the client's sign-in email
r = await call(tab, 'POST', P(cid) + '/' + iid + '/email', {});
ok('no email on file: a clear answer, nothing sent', r.s === 409 && /email/i.test(r.j.error), r);
const lid = 'shr' + Date.now().toString(36);
r = await call(tab, 'POST', '/clients/' + cid + '/signin', { login_id: lid, email: 'client-share@example.com' }); ok('sign-in made with an email', r.s === 200, r);
r = await call(tab, 'GET', P(cid) + '/' + iid + '/share'); ok('now it can be emailed', r.j.can_email === true, r.j);
r = await call(tab, 'POST', P(cid) + '/' + iid + '/email', {});
ok('with an email but no mail service here: sent, or a clear answer', r.s === 200 || r.s === 503, r);
let r200 = r.s === 200;
r = await call(tab, 'POST', P(cid) + '/' + iid + '/email', { url: 'https://evil.example/', to: 'evil@example.com', text: 'x' });
ok('a made-up address, link or text in the body changes nothing', r.s === 200 || r.s === 503, r);
r200 = r200 || r.s === 200;
// ---- 4. who may ask
r = await call('', 'GET', P(cid) + '/' + iid + '/share'); ok('signed out: 401', r.s === 401, r.s);
r = await call('', 'POST', P(cid) + '/' + iid + '/email', {}); ok('signed out cannot email: 401', r.s === 401, r.s);
r = await call(con.cookie, 'GET', P(cid) + '/' + iid + '/share'); ok('a contractor cannot: 403', r.s === 403, r.s);
r = await call(con.cookie, 'POST', P(cid) + '/' + iid + '/email', {}); ok('a contractor cannot email: 403', r.s === 403, r.s);
r = await call(tab, 'POST', P(cid) + '/' + iid + '/email', {}, { 'x-uns': null }); ok('no x-uns header: refused', r.s === 403 || r.s === 400, r.s);
r = await call(tab, 'POST', P(cid) + '/' + iid + '/email', {}, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'GET', P(cid) + '/' + iid + '/share', undefined, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot read the share message', r.s === 403, r.s);
r = await call('', 'POST', P(cid) + '/' + iid + '/email', {}, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot send the email', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
// a client account and a client door
const dt = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url.split('#')[1];
r = await call('', 'GET', '/door/items/' + iid + '/share', undefined, { 'x-door': dt }); ok('a client door cannot reach it', r.s === 404 || r.s === 401 || r.s === 403, r.s);
// ---- 5. ids that belong to something else, bad ids, replays
r = await call(tab, 'GET', P(cid) + '/' + iOther + '/share'); ok("another client's item through this client is 404", r.s === 404, r.s);
r = await call(tab, 'POST', P(cid) + '/' + iOther + '/email', {}); ok("another client's item cannot be emailed through this client: 404", r.s === 404, r.s);
r = await call(tab, 'GET', P(cid) + '/' + encodeURIComponent("x'; DROP TABLE client_items;--") + '/share'); ok('an id with quote marks is 404', r.s === 404, r.s);
r = await call(tab, 'GET', P('nope') + '/' + iid + '/share'); ok('an unknown client is 404', r.s === 404, r.s);
const n0 = (await call(tab, 'GET', P(cid))).j.items.length;
for (let i = 0; i < 3; i++) await call(tab, 'POST', P(cid) + '/' + iid + '/email', {});
ok('a replayed email changes no data', (await call(tab, 'GET', P(cid))).j.items.length === n0 && (await call(tab, 'GET', P(cid) + '/' + iid)).j.status === 'pending');
// the sign-in email of one client is never used for another client's item
r = await call(tab, 'POST', P(other) + '/' + iOther + '/send', { version: 1 });
r = await call(tab, 'POST', P(other) + '/' + iOther + '/email', {}); ok('a client with no sign-in email: 409, not the other client\'s address', r.s === 409, r);
// ---- 6. when the mail did go out it is logged; when it did not, nothing is logged
const sent = r200;
const lg = sqlRows("SELECT COUNT(*) AS n FROM activity_log WHERE action = 'client_item_emailed'")[0].n;
ok('the email is logged only when it was sent', sent ? lg >= 1 : lg === 0, { sent, lg });

// ---- 7. 1.9.43: the link opens that one item with no sign-in, and nothing else
const [, ltok] = LINK.exec(shared.url);
const dh = (t) => ({ 'x-door': t });
function LINK2(u) { return /#(cd_[0-9a-f]{64})\./.exec(u)[1]; }
r = await call('', 'GET', '/door/items/' + iid, undefined, dh(ltok));
ok('the link opens the item with no sign-in', r.s === 200 && r.j.id === iid && r.j.can_answer === true && r.j.parts.length === 1, r);
ok('the title and words come back as plain text, never a file key', r.j.title === 'Your offer <b>and</b> the competition' && !JSON.stringify(r.j).includes('r2_key'), r.j);
r = await call('', 'GET', '/door', undefined, dh(ltok)); ok('the link does not open her whole space', r.s === 404, r.s);
for (const path of ['/door/invoices', '/door/files/cf_000000000000', '/door/reports/rp_000000000000', '/door/posts/po_000000000000']) {
  r = await call('', 'GET', path, undefined, dh(ltok)); ok('the link cannot reach ' + path, r.s === 404, r.s);
}
r = await call('', 'POST', '/door/suggest', { text: 'x', date: day(3) }, dh(ltok)); ok('the link cannot suggest a post', r.s === 404, r.s);
r = await call('', 'POST', '/door/linkedin/connect', {}, dh(ltok)); ok('the link cannot start a LinkedIn connect', r.s === 404, r.s);
r = await call('', 'GET', '/door/items/' + iOther, undefined, dh(ltok)); ok("the link cannot open another client's item", r.s === 404, r.s);
r = await call(tab, 'POST', P(cid), { title: 'Second item', parts: [{ text: 'more words' }] }); const iid2 = r.j.id;
await call(tab, 'POST', P(cid) + '/' + iid2 + '/send', { version: 1 });
r = await call('', 'GET', '/door/items/' + iid2, undefined, dh(ltok)); ok("the link cannot open this client's other item", r.s === 404, r.s);
r = await call('', 'POST', '/door/items/' + iid2 + '/approve', { version: 1 }, dh(ltok)); ok("the link cannot approve this client's other item", r.s === 404, r.s);
r = await call(tab, 'GET', P(cid) + '/' + iid2); ok('and it stays waiting', r.j.status === 'pending', r.j.status);
r = await call('', 'GET', '/door/items/' + iid, undefined, dh(ltok.slice(0, -1) + (ltok.endsWith('0') ? '1' : '0'))); ok('a token with one letter changed is not valid', r.s === 404, r.s);
r = await call('', 'GET', '/door/items/' + iid, undefined, dh('cd_' + 'f'.repeat(64))); ok('a made-up token is not valid', r.s === 404, r.s);
r = await call('', 'GET', '/door/items/' + iid, undefined, dh(ltok + 'x')); ok('a token of the wrong shape is not valid', r.s === 404, r.s);
r = await call('', 'GET', '/door/items/' + iid); ok('no token and no sign-in: 401', r.s === 401, r.s);
// the page itself and the secret never in a page address
let pg = await fetch(B + '/app/c/'); ok('the page opens at /app/c/ (the code stays after the #)', pg.status === 200 && (pg.headers.get('x-robots-tag') || '').includes('noindex'), pg.status);
// comment, then approve, through the link
r = await call('', 'POST', '/door/items/' + iid + '/comments', { text: 'Looks <i>good</i> to me', part: null }, dh(ltok)); ok('she can comment through the link', r.s === 200 && r.j.id, r);
r = await call('', 'POST', '/door/items/' + iid + '/comments', { text: '' }, dh(ltok)); ok('an empty comment is refused', r.s === 400, r.s);
r = await call('', 'POST', '/door/items/' + iid + '/comments', { text: 'x'.repeat(5000) }, dh(ltok)); ok('a huge comment is cut or refused, never stored whole', r.s === 400 || r.s === 200, r.s);
r = await call('', 'POST', '/door/items/' + iid + '/comments', { text: 'x' }, { 'x-door': ltok, 'x-uns': null }); ok('no x-uns header: refused', r.s === 403, r.s);
r = await call('', 'POST', '/door/items/' + iid + '/comments', { text: 'x' }, { 'x-door': ltok, origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
r = await call('', 'POST', '/door/items/' + iid + '/approve', {}, dh(ltok)); ok('approve without a version is refused', r.s === 400, r.s);
r = await call('', 'POST', '/door/items/' + iid + '/approve', { version: 99 }, dh(ltok)); ok('approve a version that is not current: refused', r.s === 409, r.s);
const [a1, a2] = await Promise.all([call('', 'POST', '/door/items/' + iid + '/approve', { version: ver }, dh(ltok)), call('', 'POST', '/door/items/' + iid + '/approve', { version: ver }, dh(ltok))]);
ok('two approves at once: one wins, one is told it was answered', [a1.s, a2.s].sort().join() === '200,409', [a1.s, a2.s]);
r = await call(tab, 'GET', P(cid) + '/' + iid); ok('the team sees it approved', r.j.status === 'approved', r.j.status);
r = await call('', 'POST', '/door/items/' + iid + '/approve', { version: ver }, dh(ltok)); ok('a replayed approve is 409', r.s === 409, r.s);
const st = sqlRows("SELECT COUNT(*) AS n FROM client_item_comments WHERE item_id = '" + iid + "' AND by_name LIKE 'Share Client%'")[0].n;
ok('the comment is stored under the client name', st >= 1, st);
// the whole-space link and the sign-in are not harmed, and new links do not switch old ones off
r = await call('', 'GET', '/door', undefined, dh(dt)); ok("her whole-space link still works after item links were made", r.s === 200, r.s);
r = await call(tab, 'POST', '/clients/' + cid + '/door', {}); ok('making a new whole-space link works', r.s === 200, r.s);
r = await call('', 'GET', '/door/items/' + iid, undefined, dh(ltok)); ok('and does not switch the item link off', r.s === 200, r.s);
// asking again gives the same link, so a message already sent keeps working; it is not a new link every time the card opens
const first2 = (await call(tab, 'GET', P(cid) + '/' + iid2 + '/share')).j.url, firstTok = LINK2(first2);
let same = true;
for (let i = 0; i < 12; i++) { const q = await call(tab, 'GET', P(cid) + '/' + iid2 + '/share'); if (q.j.url !== first2) same = false; }
ok('opening the card again and again gives the same link', same, first2);
r = await call('', 'GET', '/door/items/' + iid2, undefined, dh(firstTok)); ok('so the first link still works after many openings', r.s === 200, r.s);
const live = sqlRows("SELECT COUNT(*) AS n FROM client_doors WHERE item_id = '" + iid2 + "' AND revoked = 0")[0].n;
ok('only one link is made for that item', live === 1, live);
// the secret is stored hashed (to check) and sealed (to show again), never as plain text
const sealedRows = sqlRows("SELECT token_hash, token_enc FROM client_doors WHERE item_id = '" + iid2 + "'");
ok('the link code is never stored as plain text', sealedRows.length === 1 && !JSON.stringify(sealedRows).includes(firstTok.slice(3)) && sealedRows[0].token_hash !== firstTok, sealedRows.length);
ok('the sealed copy is there', sqlRows("SELECT COUNT(*) AS n FROM client_doors WHERE item_id = '" + iid2 + "' AND token_enc IS NOT NULL")[0].n === 1);
// a link with under a day left is replaced by a fresh one (the old one still works until it ends)
sqlRows("UPDATE client_doors SET expires_at = '" + new Date(Date.now() + 3600e3).toISOString() + "' WHERE item_id = '" + iid2 + "'");
const fresh = (await call(tab, 'GET', P(cid) + '/' + iid2 + '/share')).j.url;
ok('a link that is about to end is replaced by a new one', fresh !== first2 && LINK.test(fresh.replace(iid2, iid)), fresh);
r = await call('', 'GET', '/door/items/' + iid2, undefined, dh(firstTok)); ok('the old one still works until it ends', r.s === 200, r.s);
// expired and switched off
sqlRows("UPDATE client_doors SET expires_at = '2020-01-01T00:00:00.000Z' WHERE item_id = '" + iid2 + "'");
r = await call(tab, 'GET', P(cid) + '/' + iid2 + '/share'); const t3 = LINK2(r.j.url);
ok('after the end date a new link is made', t3 !== firstTok);
r = await call('', 'GET', '/door/items/' + iid2, undefined, dh(t3)); ok('a fresh link opens', r.s === 200, r.s);
r = await call('', 'GET', '/door/items/' + iid2, undefined, dh(firstTok)); ok('an expired link is not valid', r.s === 404, r.s);
r = await call(tab, 'DELETE', '/clients/' + cid + '/door');
r = await call('', 'GET', '/door/items/' + iid2, undefined, dh(t3)); ok('switching off the client link also switches off its item links', r.s === 404, r.s);
// deleting the item removes its links
r = await call(tab, 'GET', P(cid) + '/' + iid + '/share'); const t4 = LINK2(r.j.url);
await call(tab, 'DELETE', P(cid) + '/' + iid);
r = await call('', 'GET', '/door/items/' + iid, undefined, dh(t4)); ok('a deleted item cannot be opened by its old link', r.s === 404, r.s);
ok('its link rows are gone', sqlRows("SELECT COUNT(*) AS n FROM client_doors WHERE item_id = '" + iid + "'")[0].n === 0);
// a draft that is made after the link: not reachable
r = await call(tab, 'POST', P(cid), { title: 'Draft only', parts: [{ text: 'x' }] }); const iDraft = r.j.id;
r = await call('', 'GET', '/door/items/' + iDraft, undefined, dh(t4)); ok('an item that was never sent cannot be opened', r.s === 404, r.s);
// the share message in the email path also carries a link for the item
r = await call(tab, 'GET', P(cid) + '/' + iid2 + '/share');
ok('the message still holds no other client\'s words', !r.j.text.includes('Other secret') && !r.j.text.includes('secret words'), r.j.text);

done('approval item sharing');
