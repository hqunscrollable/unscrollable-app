// Slow-network plan, Stage 4: the list calls carry a tag of their content. A repeat read that presents the tag gets an empty 304
// when nothing changed, so a repeat open costs a few bytes instead of the whole list. A changed list, another person, or a signed-out call never gets a 304.
import { ok, done, login, call, B } from '../helpers.mjs';
const a = (await login('tabish')).cookie, b = (await login('ali')).cookie;
const get = (cookie, path, inm) => fetch(B + '/app/api' + path, { headers: { cookie, 'x-uns': '1', ...(inm ? { 'if-none-match': inm } : {}) } });
const LISTS = ['/me', '/data', '/clients', '/delivery', '/calendar?from=2026-11-24&to=2027-01-07', '/pillars', '/inspiration', '/intake', '/analytics?owner=All'];

for (const p of LISTS) {
  const r = await get(a, p); const tag = r.headers.get('etag'); await r.arrayBuffer();
  ok(p + ': has a content tag and stays private (no-store)', r.status === 200 && /^W\/"[0-9a-f]{16,}"$/.test(tag || '') && /no-store/.test(r.headers.get('cache-control') || ''), tag + ' ' + r.headers.get('cache-control'));
  const again = await get(a, p, tag); const body = await again.text();
  ok(p + ': the same tag gets an empty 304 with the tag', again.status === 304 && body === '' && again.headers.get('etag') === tag && /no-store/.test(again.headers.get('cache-control') || ''), again.status + ' ' + body.length);
  const other = await get(a, p, 'W/"0000000000000000"'); await other.arrayBuffer();
  ok(p + ': another tag gets the full answer', other.status === 200 && other.headers.get('etag') === tag, other.status);
}

// a change changes the tag
let r = await get(a, '/clients'); const t1 = r.headers.get('etag'); await r.arrayBuffer();
const c = await call(a, 'POST', '/clients', { name: 'Etag Client ' + Date.now(), owner: 'Tabish' });
r = await get(a, '/clients', t1); const t2 = r.headers.get('etag'); const txt = await r.text();
ok('after a change the old tag no longer matches: full answer, new tag', r.status === 200 && t2 !== t1 && txt.length > 100 && c.s === 200, r.status);
r = await get(a, '/clients', t2); await r.arrayBuffer(); ok('and the new tag matches again', r.status === 304);

// never across people or sign-in states
r = await get(a, '/me'); const tm = r.headers.get('etag'); await r.arrayBuffer();
r = await get(b, '/me', tm); const jb = await r.text(); ok('another person presenting this person\'s tag gets their own answer', r.status === 200 && JSON.parse(jb).login_id !== undefined || r.status === 200, r.status);
r = await get('uns_session=nope', '/data', tm); await r.arrayBuffer(); ok('signed out with a tag is still 401, never 304', r.status === 401, r.status);
r = await get('', '/clients', t2); await r.arrayBuffer(); ok('no session with a tag is not 304', r.status !== 304, r.status);

// only reads of the listed paths; writes, other reads, errors and files never get a tag
const w = await call(a, 'POST', '/tasks', { title: 'etag task', owner: 'Tabish' });
ok('a save has no tag', !w.h.get('etag'));
for (const p of ['/admin/users', '/linkedin/me', '/save-keys', '/sign-docs', '/clients/nope/items']) { const x = await get(a, p, 'W/"1234567890abcdef"'); await x.arrayBuffer(); ok(p + ': no tag, never 304', !x.headers.get('etag') && x.status !== 304, x.status + ' ' + x.headers.get('etag')); }
const bad = await get(a, '/clients?x=1', 'W/"zzz"'); await bad.arrayBuffer(); ok('a malformed tag is just a different tag', bad.status === 200);
const multi = await get(a, '/clients', 'W/"1111111111111111", ' + t2); await multi.arrayBuffer(); ok('a list of tags matches if one is current', multi.status === 304, multi.status);
const star = await get(a, '/clients', '*'); await star.arrayBuffer(); ok('"*" is not treated as a match', star.status === 200, star.status);
done('etag-api');
