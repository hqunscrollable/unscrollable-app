// Approval link (1.8.4): a private link tied to one draft, valid 24 hours, client page API with no sign-in, comments, and the attack list.
import { ok, done, login, call, sql, B } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie, con = await login('contractor1');
const ANON = { cookie: '' };
const pub = (token, method = 'GET', path = '', body, extra = {}) => call('', method, '/review/' + token + path, body, extra);
const get = async (id) => (await call(tab, 'GET', '/delivery')).j.posts.find(p => p.id === id);
const move = (id, status) => call(tab, 'PATCH', '/posts/' + id, { status });
const tokenOf = (url) => url.split('/r/')[1];
let r = await call(tab, 'POST', '/clients', { name: 'Link client ' + Date.now(), owner: 'Ali' }); const cid = r.j.id, cname = (await call(tab, 'GET', '/delivery')).j.clients.find(c => c.id === cid).name;
async function sent(body = 'We cut onboarding from three weeks to four days.\n\nHere is the playbook.') {
  const p = await call(tab, 'POST', '/posts', { title: 'Secret internal title ' + Date.now(), body, client_id: cid, post_time: '09:30', tz: 'Europe/Copenhagen', scheduled_date: '2030-02-02', first_comment: 'Link below' });
  await move(p.j.id, 'review'); return p.j.id;
}

// ---- creating a link (founders only, only while the draft is waiting for approval)
const dr = await call(tab, 'POST', '/posts', { title: 'Draft only', body: 'x', client_id: cid }); const draftId = dr.j.id;
r = await call(tab, 'POST', '/posts/' + draftId + '/link', {}); ok('no link for a draft that was not sent for approval', r.s === 409, r);
r = await call(tab, 'POST', '/posts/po_nope/link', {}); ok('link for a missing post is 404', r.s === 404);
r = await call('', 'POST', '/posts/' + draftId + '/link', {}); ok('signed out cannot create a link', r.s === 401);
r = await call(con.cookie, 'POST', '/posts/' + draftId + '/link', {}); ok('contractor cannot create a link', r.s === 403);
const cl = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
r = await call('', 'POST', '/posts/' + draftId + '/link', {}, { authorization: 'Bearer ' + cl }); ok('Claude token cannot create a link', r.s === 403);
r = await call('', 'POST', '/posts/' + draftId + '/comments', { text: 'hello there' }, { authorization: 'Bearer ' + cl }); ok('Claude token cannot comment on a post', r.s === 403);
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'POST', '/posts/' + draftId + '/link', {}, { 'x-uns': null }); ok('no x-uns header is 403', r.s === 403);
await call(tab, 'DELETE', '/posts/' + draftId);

const pid = await sent();
r = await call(tab, 'POST', '/posts/' + pid + '/link', {}); ok('link created for a post waiting for approval', r.s === 200 && /\/app\/r\/pl_[0-9a-f]{64}$/.test(r.j.url), r);
const url1 = r.j.url, tok1 = tokenOf(url1);
const hrs = (Date.parse(r.j.expires_at) - Date.now()) / 3600000; ok('the link is valid for 24 hours', hrs > 23.9 && hrs < 24.1, r.j.expires_at);
ok('the link is a full https-style address on this site', /^https?:\/\/[^/]+\/app\/r\/pl_/.test(url1), url1);
ok('the token is not stored or returned anywhere in the post list', !JSON.stringify((await call(tab, 'GET', '/delivery')).j).includes(tok1));
r = await call(tab, 'GET', '/posts/' + pid); ok('founders see the link status without the token', r.j.links.length === 1 && r.j.links[0].state === 'open' && r.j.links[0].version === 1 && !JSON.stringify(r.j).includes(tok1), r.j.links);

// ---- what the client sees
r = await pub(tok1); const pubRaw = JSON.stringify(r.j);
ok('client page data loads with no sign-in', r.s === 200 && r.j.state === 'open' && r.j.draft === 1 && /^PO-\d{4,}$/.test(r.j.ref) && r.j.who === cname && r.j.body.startsWith('We cut onboarding') && r.j.first_comment === 'Link below', r);
ok('it shows the planned time and zone', r.j.planned && r.j.planned.date === '2030-02-02' && r.j.planned.time === '09:30' && r.j.planned.tz === 'Europe/Copenhagen', r.j.planned);
ok('nothing internal leaks: no title, ids, owner, writer or notes', !/Secret internal title|"id":"po_|c_[0-9a-f]{12}|"owner"|"created_by"|Tabish|"client_id"|approved_note|"title"/.test(pubRaw), pubRaw.slice(0, 300));
r = await call('', 'GET', '/review/' + tok1); ok('answer is not cached and not indexed', /no-store/.test(r.h.get('cache-control') || '') && /noindex/.test(r.h.get('x-robots-tag') || '') && r.h.get('x-content-type-options') === 'nosniff');
let rr = await fetch(B + '/app/r/' + tok1); const html = await rr.text();
ok('the page itself opens with no sign-in and no redirect', rr.status === 200 && /text\/html/.test(rr.headers.get('content-type')) && !/login/.test(rr.url), rr.status);
ok('page is not cached and policies hold', /no-store/.test(rr.headers.get('cache-control') || '') && /script-src 'self'/.test(rr.headers.get('content-security-policy') || '') && rr.headers.get('referrer-policy') === 'no-referrer' && /noindex/.test(rr.headers.get('x-robots-tag') || ''));
ok('the page does not contain the token or private data', !html.includes(tok1) && !/Secret internal/.test(html));
for (const bad of ['pl_xyz', 'abc', 'pl_' + 'a'.repeat(63), '..%2F..%2Fapp%2Findex.html', 'pl_%00']) { rr = await fetch(B + '/app/r/' + bad, { redirect: 'manual' }); ok('page path with a bad token "' + bad.slice(0, 18) + '" is not found', rr.status === 404 || rr.status === 400, rr.status); }
r = await call(tab, 'GET', '/posts/' + pid); ok('opening the link was counted for the founders', r.j.links[0].opened >= 2, r.j.links);

// ---- comments: highlighted line, plain text, limits
const body = 'We cut onboarding from three weeks to four days.\n\nHere is the playbook.';
r = await pub(tok1, 'POST', '/comments', { text: 'Can we drop the exact figure?', quote: 'three weeks to four days', name: 'Nora' }); const c1 = r.j && r.j.id;
ok('client comments on a highlighted line', r.s === 200 && c1, r);
r = await pub(tok1); const cm = r.j.comments.find(x => x.id === c1);
ok('the comment is shown with its highlighted words, name and draft', cm && cm.quote === 'three weeks to four days' && cm.by === 'Nora' && cm.side === 'client' && cm.draft === 1 && !cm.resolved, r.j.comments);
r = await pub(tok1, 'POST', '/comments', { text: 'General remark', quote: 'words that are not in the post' }); ok('a highlight that is not in the post is dropped, comment kept', r.s === 200); const c2 = r.j.id;
r = await pub(tok1); ok('and it shows without a quote', r.j.comments.find(x => x.id === c2).quote === null);
for (const [b, name] of [[{ text: '' }, 'empty text'], [{ text: '   ' }, 'blank text'], [{}, 'no text'], [{ text: 5 }, 'number text'], [{ text: ['a'] }, 'list text'], [{ text: { a: 1 } }, 'object text'], [{ text: 'x'.repeat(501) }, 'text over 500'], [{ text: 'ok text', parent_id: 'cm_nope' }, 'unknown parent']])
  { r = await pub(tok1, 'POST', '/comments', b); ok('comment with ' + name + ' is refused', r.s === 400, r); }
for (const [b, name] of [[{ text: 'fine text', name: { a: 1 } }, 'object name'], [{ text: 'fine text', quote: ['x'] }, 'list quote'], [{ text: 'fine text', name: 'N'.repeat(500) }, 'long name']])
  { r = await pub(tok1, 'POST', '/comments', b); ok('comment with ' + name + ' gives 200 or 400, never 500', r.s === 200 || r.s === 400, r.s); }
const XSS = '<img src=x onerror=alert(1)><script>1</script>';
r = await pub(tok1, 'POST', '/comments', { text: XSS, name: XSS, quote: null }); const cx = r.j.id; r = await pub(tok1); const cxx = r.j.comments.find(x => x.id === cx);
ok('HTML in a comment and a name is kept as plain text', cxx && cxx.text === XSS && cxx.by === XSS.slice(0, 80), cxx);
r = await pub(tok1, 'POST', '/comments', undefined, {}, undefined); ok('comment with no body is 400', r.s === 400);
r = await call('', 'POST', '/review/' + tok1 + '/comments', undefined, {}, 'x'.repeat(150000)); ok('150 KB comment body is 413', r.s === 413, r.s);
r = await call('', 'POST', '/review/' + tok1 + '/comments', undefined, {}, '{bad'); ok('broken JSON is 400', r.s === 400);
for (const body2 of ['null', '[]', '"x"', '5']) { r = await call('', 'POST', '/review/' + tok1 + '/comments', undefined, {}, body2); ok('body ' + body2 + ' is 400', r.s === 400, r.s); }
r = await pub(tok1, 'POST', '/comments', { text: 'No header' }, { 'x-uns': null }); ok('public write without x-uns header is 403', r.s === 403);
r = await pub(tok1, 'POST', '/comments', { text: 'Wrong origin' }, { origin: 'https://evil.example' }); ok('public write from a foreign origin is 403', r.s === 403);
// founders reply and resolve
r = await call(ali, 'POST', '/posts/' + pid + '/comments', { text: 'Reworded, take a look.', parent_id: c1 }); const rep = r.j && r.j.id; ok('a founder replies under the comment', r.s === 200 && rep, r);
r = await pub(tok1); const reply = r.j.comments.find(x => x.id === rep); ok('the client sees the reply as from the team, without our names', reply && reply.side === 'us' && reply.by === 'Team' && reply.parent_id === c1 && !JSON.stringify(r.j).includes('Ali'), reply);
r = await call(tab, 'POST', '/posts/' + pid + '/comments', { text: 'x', parent_id: 'cm_nope' }); ok('reply to a missing comment is 400', r.s === 400);
r = await call(tab, 'POST', '/posts/' + pid + '/comments', { text: '' }); ok('empty founder comment is 400', r.s === 400);
r = await call(tab, 'PATCH', '/posts/' + pid + '/comments/' + c1, { resolved: true }); ok('a founder marks it resolved', r.s === 200);
r = await pub(tok1); ok('the client sees it resolved', r.j.comments.find(x => x.id === c1).resolved === true);
r = await call(tab, 'PATCH', '/posts/' + pid + '/comments/' + c1, { resolved: 'yes' }); ok('resolved must be true or false', r.s === 400);
r = await call(tab, 'PATCH', '/posts/' + pid + '/comments/cm_nope', { resolved: true }); ok('resolving a missing comment is 404', r.s === 404);
const other = await sent(); r = await call(tab, 'PATCH', '/posts/' + other + '/comments/' + c1, { resolved: false }); ok('a comment cannot be changed through a different post', r.s === 404, r);
r = await call(tab, 'POST', '/posts/' + other + '/comments', { text: 'cross post reply', parent_id: c1 }); ok('a reply cannot hang under another post\'s comment', r.s === 400, r);
r = await call(tab, 'GET', '/posts/' + pid); ok('founders see the whole thread', r.j.comments.length >= 4 && r.j.comments.some(x => x.id === rep && x.side === 'us'), r.j.comments.length);
r = await call(tab, 'GET', '/delivery'); ok('a client comment made an inbox item with the post number', r.j.inbox.some(i => i.post_id === pid && /PO-\d+/.test(i.text) && /comment/i.test(i.text)), r.j.inbox.filter(i => i.post_id === pid).map(i => i.text));
// the comment cap
let capped = 0; for (let i = 0; i < 60; i++) { const x = await pub(tok1, 'POST', '/comments', { text: 'flood ' + i }); if (x.s === 409) { capped++; break; } }
ok('the comment limit stops a flood (409)', capped === 1);

// ---- approving through the link
r = await pub(tok1, 'POST', '/approve', { name: 'Nora' }, { 'x-uns': null }); ok('approve without x-uns header is 403', r.s === 403);
r = await pub(tok1, 'POST', '/approve', { name: 'Nora' }, { origin: 'https://evil.example' }); ok('approve from a foreign origin is 403', r.s === 403);
r = await pub(tok1, 'POST', '/approve', { name: { a: 1 } }); ok('approve with an object name is 200 or 400, never 500', r.s === 200 || r.s === 400, r.s);
if (r.s === 200) { await move(pid, 'draft'); await call(tab, 'PATCH', '/posts/' + pid, { body: body + ' ' }); }
const pid2 = await sent(); r = await call(tab, 'POST', '/posts/' + pid2 + '/link', {}); const tok2 = tokenOf(r.j.url);
const par = await Promise.all([1, 2, 3, 4, 5].map(i => pub(tok2, 'POST', '/approve', { name: 'Nora ' + i })));
ok('five approvals at once: exactly one wins, the rest are 409, no 500', par.filter(x => x.s === 200).length === 1 && par.every(x => x.s === 200 || x.s === 409), par.map(x => x.s));
let p2 = await get(pid2);
ok('the post is approved for draft 1 by the client through the link', p2.status === 'approved' && p2.approved_version === 1 && /^Nora \d \(approval link\)$/.test(p2.approved_by) && p2.approved_note === 'Approved on the approval link' && !!p2.approved_at, p2);
r = await call(tab, 'GET', '/delivery'); ok('approval made an inbox item with the post number', r.j.inbox.some(i => i.post_id === pid2 && i.kind === 'approved' && i.text.includes(p2.ref)));
r = await pub(tok2); ok('the link now shows approved', r.s === 200 && r.j.state === 'approved' && r.j.approved && r.j.approved.by.startsWith('Nora'), r.j);
r = await pub(tok2, 'POST', '/approve', { name: 'Again' }); ok('approving twice is 409', r.s === 409);
r = await pub(tok2, 'POST', '/changes', { note: 'Changed my mind' }); ok('asking for changes after approval is 409', r.s === 409);
r = await pub(tok2, 'POST', '/comments', { text: 'late comment' }); ok('comments are still allowed on an approved draft', r.s === 200);
r = await call(tab, 'PATCH', '/posts/' + pid2, { scheduled_date: '2030-03-03' }); r = await move(pid2, 'scheduled'); ok('after the client approves, the post can be scheduled', r.s === 200, r);
r = await pub(tok2, 'POST', '/approve', { name: 'x' }); ok('approving a scheduled post again is 409', r.s === 409);
ok('the other post was not touched by that approval (links are per post)', (await get(other)).status === 'review');

// ---- asking for changes
const pid3 = await sent(); r = await call(tab, 'POST', '/posts/' + pid3 + '/link', {}); const tok3 = tokenOf(r.j.url);
r = await pub(tok3, 'POST', '/changes', {}); ok('ask for changes needs a note', r.s === 400);
r = await pub(tok3, 'POST', '/changes', { note: 'hi' }); ok('a two letter note is too short', r.s === 400);
r = await pub(tok3, 'POST', '/changes', { note: { a: 1 } }); ok('an object note is 400', r.s === 400);
r = await pub(tok3, 'POST', '/changes', { note: 'Please soften the second line', name: 'Nora' }); ok('client asks for changes', r.s === 200, r);
let p3 = await get(pid3); ok('the post is now Changes asked and not approved', p3.status === 'feedback' && !p3.approved_version);
r = await call(tab, 'GET', '/delivery'); ok('the note reached the inbox', r.j.inbox.some(i => i.post_id === pid3 && i.kind === 'feedback' && i.text.includes('Please soften the second line')));
r = await pub(tok3); ok('the link shows changes asked', r.j.state === 'changes');
r = await pub(tok3, 'POST', '/approve', { name: 'x' }); ok('approving after changes were asked is 409', r.s === 409);
r = await pub(tok3, 'POST', '/changes', { note: 'Second ask' }); ok('asking twice is 409', r.s === 409);

// ---- editing after the link was sent makes it stale
await call(tab, 'PATCH', '/posts/' + pid3, { body: 'A rewritten draft' }); await move(pid3, 'review');
r = await pub(tok3); ok('after a new draft the old link is stale (410)', r.s === 410 && r.j.state === 'stale' && !r.j.body, r);
r = await pub(tok3, 'POST', '/approve', { name: 'x' }); ok('approving through a stale link is 410', r.s === 410);
r = await pub(tok3, 'POST', '/comments', { text: 'comment on stale' }); ok('commenting through a stale link is 410', r.s === 410);
p3 = await get(pid3); ok('and the post stayed in review, unapproved', p3.status === 'review' && !p3.approved_version);

// ---- new link replaces the old one, revoke, expiry
r = await call(tab, 'POST', '/posts/' + pid3 + '/link', {}); const tok3b = tokenOf(r.j.url);
r = await pub(tok3b); ok('the new link works for draft 2', r.s === 200 && r.j.draft === 2 && r.j.body === 'A rewritten draft');
r = await call(tab, 'POST', '/posts/' + pid3 + '/link', {}); const tok3c = tokenOf(r.j.url);
r = await pub(tok3b); ok('making another link switches the earlier one off (410 revoked)', r.s === 410 && r.j.state === 'revoked');
r = await call(tab, 'POST', '/posts/' + pid3 + '/link/revoke', {}); ok('founders can stop sharing', r.s === 200 && r.j.revoked >= 1, r);
r = await pub(tok3c); ok('a stopped link answers 410', r.s === 410 && r.j.state === 'revoked');
r = await pub(tok3c, 'POST', '/approve', { name: 'x' }); ok('approving through a stopped link is 410', r.s === 410);
r = await call(tab, 'POST', '/posts/' + pid3 + '/link', {}); const tok3d = tokenOf(r.j.url);
sql("UPDATE post_links SET expires_at = '2020-01-01T00:00:00.000Z' WHERE post_id = '" + pid3 + "'");
r = await pub(tok3d); ok('after 24 hours the link is expired (410)', r.s === 410 && r.j.state === 'expired' && !r.j.body, r);
r = await pub(tok3d, 'POST', '/approve', { name: 'x' }); ok('approving through an expired link is 410', r.s === 410);
r = await pub(tok3d, 'POST', '/comments', { text: 'late' }); ok('commenting through an expired link is 410', r.s === 410);
p3 = await get(pid3); ok('an expired link changed nothing', p3.status === 'review' && !p3.approved_version);
r = await call(tab, 'GET', '/posts/' + pid3); ok('founders see expired and stopped links in the list', r.j.links.some(l => l.state === 'expired') && r.j.links.some(l => l.state === 'revoked'), r.j.links.map(l => l.state));

// ---- taking a post out of review switches its link off
const pid4 = await sent(); r = await call(tab, 'POST', '/posts/' + pid4 + '/link', {}); const tok4 = tokenOf(r.j.url);
r = await move(pid4, 'draft'); ok('post goes back to draft', r.s === 200);
r = await pub(tok4); ok('Back to draft switches its link off (410 revoked)', r.s === 410 && r.j.state === 'revoked', r);
await move(pid4, 'review'); r = await pub(tok4); ok('sending it again does not bring the old link back', r.s === 410, r.s);
r = await pub(tok4, 'POST', '/approve', { name: 'x' }); ok('approving through the old link is 410', r.s === 410);
r = await call(tab, 'POST', '/posts/' + pid4 + '/link', {}); const tok4b = tokenOf(r.j.url); await call(tab, 'PATCH', '/posts/' + pid4, { status: 'feedback' });
r = await pub(tok4b); ok('founder logging changes asked also switches the link off', r.s === 410 && r.j.state === 'revoked', r);

// ---- wrong tokens, wrong methods, nothing leaks
for (const t of ['pl_' + 'a'.repeat(63), 'pl_' + 'A'.repeat(64), 'pl_' + 'g'.repeat(64), "pl_' OR '1'='1", 'x'.repeat(3000), '%00', 'pl_%2e%2e']) { r = await pub(encodeURIComponent(t)); ok('bad token "' + t.slice(0, 16) + '" is 404, never 500', r.s === 404, r.s); r = await pub(encodeURIComponent(t), 'POST', '/approve', { name: 'x' }); ok('approve with bad token "' + t.slice(0, 16) + '" is 404', r.s === 404, r.s); }
r = await pub('pl_' + '0'.repeat(64)); ok('a well formed but unknown token is 404 with no hint', r.s === 404 && !r.j.state, r);
for (const m of ['PUT', 'DELETE', 'PATCH']) { r = await pub(tok2, m, '', {}); ok(m + ' on a link is not a write (404 or 405)', r.s === 404 || r.s === 405, r.s); }
r = await pub(tok2, 'GET', '/approve'); ok('GET on /approve is not found', r.s === 404);
r = await call(tab, 'GET', '/review/' + tok2); ok('a signed in founder gets the same plain client view', r.s === 200 && !r.j.title);
// the link cannot be used to read or write anything else
for (const path of ['/delivery', '/data', '/clients', '/posts/' + pid2, '/analytics', '/calendar']) { r = await call('', 'GET', path, undefined, { 'x-link': tok2, authorization: 'Bearer ' + tok2 }); ok('a link token opens no other API: ' + path, r.s === 401 || r.s === 403, r.s); }

// ---- the failure throttle comes last, so it cannot disturb the checks above
let blocked = 0; for (let i = 0; i < 80; i++) { const x = await pub('pl_' + String(i).padStart(64, '0')); if (x.s === 429) { blocked++; break; } }
ok('guessing many wrong links gets throttled (429)', blocked === 1);
r = await pub(tok2); ok('a real link still works while guesses are throttled', r.s === 200 && r.j.state === 'approved', r.s);

for (const x of [pid, pid2, pid3, other]) { /* posts that left draft stay: they are data, like any other */ }
done('approval link API');
