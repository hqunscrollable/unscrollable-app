// 1.9.32: LinkedIn photo and headline for every post owner (founders and clients), shown in the preview,
// on the client door and on the approval link. Plus the security checks for the new writes.
import { ok, done, login, call } from '../helpers.mjs';
const tab = (await login('tabish')).cookie;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let r;

// ---- founders: own headline and photo
r = await call(tab, 'PUT', '/me/headline', { headline: '  Founder at UNS  |  LinkedIn growth  ' }); ok('a founder sets their own headline', r.s === 200 && r.j.headline === 'Founder at UNS | LinkedIn growth', r);
r = await call(tab, 'GET', '/me'); const me = r.j;
r = await call(tab, 'PUT', '/avatar/user/' + me.id, { data: PNG }); ok('a founder sets their own photo', r.s === 200, r);
r = await call(tab, 'GET', '/delivery');
const tp = r.j.people && r.j.people.founders && r.j.people.founders.Tabish;
ok('Posts data carries the founder photo and headline', tp && tp.headline === 'Founder at UNS | LinkedIn growth' && tp.photo === '/app/api/avatar/user/' + me.id + '?v=' + tp.v, tp);
r = await call(tab, 'PUT', '/me/headline', { headline: '' }); ok('an empty headline clears it', r.s === 200 && r.j.headline === null, r);
r = await call(tab, 'PUT', '/me/headline', { headline: 'x'.repeat(221) }); ok('a headline over 220 characters is refused', r.s === 400, r.s);
r = await call(tab, 'PUT', '/me/headline', { headline: 'a\nb' }); ok('a headline with a line break is refused', r.s === 400, r.s);
r = await call(tab, 'PUT', '/me/headline', { headline: 42 }); ok('a headline that is not text is refused', r.s === 400, r.s);
const HTML = '<img src=x onerror=alert(1)> Builder';
r = await call(tab, 'PUT', '/me/headline', { headline: HTML }); ok('HTML in a headline is kept as plain text', r.s === 200 && r.j.headline === HTML, r);

// ---- clients: headline and photo, set by founders
r = await call(tab, 'POST', '/clients', { name: 'Face Client ' + Date.now(), owner: 'Tabish' }); const cid = r.j.id;
r = await call(tab, 'POST', '/clients', { name: 'Other Client ' + Date.now(), owner: 'Tabish' }); const other = r.j.id;
r = await call(tab, 'PATCH', '/clients/' + cid, { li_headline: 'Helping skilled people get hired abroad' }); ok('a founder sets a client headline', r.s === 200, r);
r = await call(tab, 'PATCH', '/clients/' + cid, { li_headline: 'y'.repeat(221) }); ok('a client headline over 220 is refused', r.s === 400, r.s);
r = await call(tab, 'PUT', '/avatar/client/' + cid, { data: PNG }); ok('a founder sets a client photo', r.s === 200 && r.j.v, r);
r = await call(tab, 'GET', '/avatar/client/' + cid); ok('the client photo can be read back by the team', r.s === 200 || r.j === null, r.s);
r = await call(tab, 'PUT', '/avatar/client/c_nope', { data: PNG }); ok('a photo for a client that does not exist is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', '/avatar/client/' + cid, { data: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }); ok('an SVG (could carry script) is refused', r.s === 400, r.s);
r = await call(tab, 'PUT', '/avatar/client/' + cid, { data: 'data:image/png;base64,' + 'A'.repeat(70000) }); ok('a huge photo is refused', r.s === 400 || r.s === 413, r.s);
r = await call(tab, 'GET', '/delivery');
const cp = r.j.people && r.j.people.clients && r.j.people.clients[cid];
ok('Posts data carries the client photo and headline', cp && cp.headline === 'Helping skilled people get hired abroad' && /^\/app\/api\/avatar\/client\/c_\w+\?v=\d+$/.test(cp.photo), cp);
ok('a client with no photo has no photo link', r.j.people && r.j.people.clients[other] && r.j.people.clients[other].photo === null, r.j.people.clients[other]);

// ---- the client door and the approval link show the client's own face
const mk = async (client) => (await call(tab, 'POST', '/posts', { title: 'Face post', body: 'Hello feed', client_id: client })).j.id;
const pid = await mk(cid); await call(tab, 'PATCH', '/posts/' + pid, { status: 'review' });
const dtk = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url.split('#')[1];
r = await call('', 'GET', '/door/posts/' + pid, undefined, { 'x-door': dtk });
ok('the client door shows the client photo and headline', r.s === 200 && r.j.who_headline === 'Helping skilled people get hired abroad' && /^data:image\/png;base64,/.test(r.j.who_photo || ''), r.j && { h: r.j.who_headline, p: String(r.j.who_photo).slice(0, 30) });
const otk = (await call(tab, 'POST', '/clients/' + other + '/door', {})).j.url.split('#')[1];
r = await call('', 'GET', '/door/posts/' + pid, undefined, { 'x-door': otk }); ok('another client door cannot open the post (or its photo)', r.s === 404, r.s);
r = await call(tab, 'POST', '/posts/' + pid + '/link', {}); const rtk = r.j && r.j.url ? r.j.url.split('/r/')[1] : null;
r = await call('', 'GET', '/review/' + rtk);
ok('the approval link shows the photo and headline', r.s === 200 && r.j.who_headline === 'Helping skilled people get hired abroad' && /^data:image\/png;base64,/.test(r.j.who_photo || ''), r.s);

// ---- who may write
const con = (await login('contractor1')).cookie;
r = await call(con, 'PUT', '/avatar/client/' + cid, { data: PNG }); ok('a contractor cannot set a client photo', r.s === 403, r.s);
r = await call(con, 'PATCH', '/clients/' + cid, { li_headline: 'hacked' }); ok('a contractor cannot set a client headline', r.s === 403, r.s);
r = await call(con, 'GET', '/avatar/client/' + cid); ok('a contractor cannot read a client photo', r.s === 403, r.s);
r = await call('', 'GET', '/avatar/client/' + cid, undefined, { 'x-door': dtk }); ok('a client door token cannot read photos through the team route', r.s === 401 || r.s === 403, r.s);
r = await call(tab, 'PUT', '/avatar/client/' + pid, { data: PNG }); ok('a post id used as a client id is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', '/avatar/client/' + cid + '%27--', { data: PNG }); ok('an id with quote marks is refused', r.s === 404 || r.s === 400, r.s);
r = await call(tab, 'PUT', '/avatar/client/' + cid, { data: 'data:image/png;base64,AAAA"><script>x</script>' }); ok('an image with HTML stuck on the end is refused', r.s === 400, r.s);
r = await call(tab, 'PUT', '/avatar/user/u_someone_else', { data: PNG }); ok('a founder cannot set another person\'s photo', r.s === 403 || r.s === 404, r.s);
r = await call('', 'PUT', '/me/headline', { headline: 'x' }); ok('signed out cannot set a headline', r.s === 401, r.s);
r = await call(tab, 'PUT', '/me/headline', { headline: 'x' }, { 'x-uns': null }); ok('no x-uns header is 403', r.s === 403, r.s);
r = await call(tab, 'PUT', '/me/headline', { headline: 'x' }, { origin: 'https://evil.example' }); ok('foreign origin is 403', r.s === 403, r.s);
r = await call(tab, 'PUT', '/me/headline', undefined, {}, 'x'.repeat(150000)); ok('150 KB body is refused', r.s === 413 || r.s === 400, r.s);
r = await call('', 'PUT', '/me/headline', { headline: 'x' }, { 'x-door': dtk }); ok('a client door token cannot set a headline', r.s === 401 || r.s === 403, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'PUT', '/me/headline', { headline: 'x' }, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot set a headline', r.s === 403, r.s);
r = await call('', 'PUT', '/avatar/client/' + cid, { data: PNG }, { authorization: 'Bearer ' + tk }); ok('a Claude token cannot set a client photo', r.s === 403, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');
// replay: setting the same headline twice is fine and leaves one value
await call(tab, 'PUT', '/me/headline', { headline: 'Same' }); r = await call(tab, 'PUT', '/me/headline', { headline: 'Same' }); ok('setting the same headline twice is harmless', r.s === 200 && r.j.headline === 'Same', r);
await call(tab, 'PUT', '/me/headline', { headline: '' });
done('people');
