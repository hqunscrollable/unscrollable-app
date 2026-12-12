// 1.9.33 Telling a client that an approval item is ready: the message (for WhatsApp, copy) and the email.
// Every name here is made up. The item must be sent first; only founders; only our own address goes in the link.
import { ok, done, login, call, sqlRows, B } from '../helpers.mjs';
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
ok('the share answer has a message, our own sign-in link and a WhatsApp link', r.s === 200 && typeof r.j.text === 'string' && r.j.url === B + '/app/' && r.j.text.endsWith(B + '/app/') && r.j.whatsapp.startsWith('https://wa.me/?text=') && r.j.can_email === false, r);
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

done('approval item sharing');
