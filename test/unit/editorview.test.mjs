// 1.9.11: the post editor in clear sections. What shows, in what order, for each kind of post, and the one-line summary of a live post.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const ctx = { window: {} };
runInNewContext(rd('public/app/js/editorview.js'), ctx);
const E = ctx.window.UNSEditor;
const list = (p) => JSON.stringify(E.sections(p));

test('a new post: what it says first, then the details', () => {
  assert.equal(list({ id: null, status: 'draft' }), JSON.stringify(['post', 'details']));
});
test('a draft: the words, the visual, the details, the comments, then what happens next', () => {
  assert.equal(list({ id: 'p', status: 'draft' }), JSON.stringify(['next', 'post', 'visual', 'details', 'comments', 'history']));
  assert.equal(list({ id: 'p', status: 'review', client_id: 'c' }), JSON.stringify(['next', 'post', 'visual', 'details', 'comments', 'history']));
});
test('a live post: the results come first, the details shrink to one line', () => {
  assert.equal(list({ id: 'p', status: 'published' }), JSON.stringify(['results', 'post', 'visual', 'summary', 'comments', 'history']));
  assert.equal(list({ id: 'p', status: 'published', logged: true }), JSON.stringify(['results', 'post', 'visual', 'summary', 'history']));   // logged after the fact: no comment plan
});
test('the one-line summary of a live post', () => {
  assert.equal(E.summary({ scheduled_date: '2026-11-27', post_time: '20:15', tz: 'Asia/Karachi', post_type: 'static' }, 'Tabish'), 'Tabish · Static visual · Fri 27 Nov 2026, 20:15 (Karachi)');
  assert.equal(E.summary({ scheduled_date: '2026-11-27', post_type: 'video' }, 'Katarzyna Slezak'), 'Katarzyna Slezak · Video · Fri 27 Nov 2026');
  assert.equal(E.summary({}, ''), 'Single text post');
  assert.equal(E.summary({ scheduled_date: 'nonsense', post_type: 'nope' }, 'Ali'), 'Ali · Single text post');
});
test('the editor uses the sections and hides the team strip while a post is open', () => {
  const d = rd('public/app/js/delivery.js'), a = rd('public/app/js/analytics.js'), boot = rd('public/app/js/boot.js'), sw = rd('public/app/sw.js');
  assert.ok(/window\.UNSEditor/.test(d) && /E\.tabs\(f\)/.test(d) && /class="dv-sec/.test(d), '1.9.32: the editor is in tabs');
  assert.ok(/U\.postOpen/.test(d) && /U\.postOpen/.test(a), 'strip hidden while editing');
  assert.ok(boot.indexOf("'editorview.js'") >= 0 && boot.indexOf("'editorview.js'") < boot.indexOf("'delivery.js'"));
  assert.ok(sw.includes("'/app/js/editorview.js'"));
});
test('1.9.12.1: a live post can be removed from UNS, only after a confirm', () => {
  const d = rd('public/app/js/delivery.js');
  assert.ok(/dvplivedelask/.test(d) && /'\?confirm=live'/.test(d), 'Remove from UNS asks first, then sends the confirm');
});

// 1.9.12.3: the Posts list. Work first, then live posts newest first; one plain line per post; counts on the filters.
test('posts needing work come first by date, then live posts newest first', () => {
  const xs = [
    { id: 'a', status: 'published', published_at: '2026-11-20T10:00:00Z', scheduled_date: '2026-11-20' },
    { id: 'b', status: 'draft', scheduled_date: '2026-12-02' },
    { id: 'c', status: 'published', published_at: '2026-11-28T10:00:00Z', scheduled_date: '2026-11-28' },
    { id: 'd', status: 'scheduled', scheduled_date: '2026-11-30' },
    { id: 'e', status: 'draft', scheduled_date: null }
  ];
  assert.equal(E.listOrder(xs).map((x) => x.id).join(''), 'dbeca');
});
test('one plain line for each post, saying only what helps', () => {
  assert.equal(E.rowLine({ status: 'published', scheduled_date: '2026-11-28', post_time: '08:58', post_type: 'gif', owner: 'Tabish' }, 'Tabish'), 'Live · Sat 28 Nov, 08:58 · GIF');
  assert.equal(E.rowLine({ status: 'scheduled', scheduled_date: '2026-12-02', post_time: '09:00', post_type: 'text', owner: 'Ali' }, 'Tabish'), 'Scheduled · Wed 2 Dec, 09:00 · Ali writes');
  assert.equal(E.rowLine({ status: 'draft', scheduled_date: null, post_type: 'static', version: 3, owner: 'Tabish' }, 'Tabish'), 'No date yet · Static visual · draft 3');
  assert.equal(E.rowLine({ status: 'review', scheduled_date: '2026-12-02', post_type: 'text', version: 1, owner: 'Tabish' }, 'Katarzyna Slezak'), 'Wed 2 Dec · Tabish writes');
});
test('a group says what is in it', () => {
  assert.equal(E.groupLine([{ status: 'draft' }, { status: 'published' }, { status: 'published' }, { status: 'review' }]), '2 to do · 2 live');
  assert.equal(E.groupLine([{ status: 'published' }]), '1 live');
  assert.equal(E.groupLine([{ status: 'draft' }]), '1 to do');
});
test('the date block for each row', () => {
  assert.equal(JSON.stringify(E.dateChip({ scheduled_date: '2026-11-28' })), JSON.stringify({ d: '28', m: 'Nov' }));
  assert.equal(JSON.stringify(E.dateChip({ scheduled_date: null, published_at: '2026-11-08T10:07:42Z' })), JSON.stringify({ d: '8', m: 'Nov' }));
  assert.equal(JSON.stringify(E.dateChip({})), JSON.stringify({ d: '–', m: '' }));
});
test('the filter row stays on one line and scrolls on a phone, with counts', () => {
  const css = rd('public/app/app.css'), d = rd('public/app/js/delivery.js');
  assert.ok(/\.tabs\{[^}]*flex-wrap:nowrap[^}]*overflow-x:auto/.test(css), 'tabs never wrap, they scroll');
  assert.ok(/E\.listOrder\(/.test(d) && /E\.rowLine\(/.test(d), 'the list uses the new rules');
  // 1.9.44: the five big tiles became a slim status row (counts from E.postsSummary) that stays on one line and scrolls sideways on a phone
  assert.ok(/\.pb-chips\{[^}]*overflow-x:auto/.test(css) && !/\.pb-tiles\{/.test(css), 'a slim status row that scrolls, no tiles');
});

// ---- 1.9.32: the post screen in tabs, with one main button and the rest behind the ... menu
const J = (x) => JSON.parse(JSON.stringify(x));
test('tabs: a new post has Post and Details; a post has Post, Preview, Details, Comments, History; a live post adds Results', () => {
  assert.deepEqual(J(E.tabs({ id: null })), ['post', 'preview', 'details']);
  assert.deepEqual(J(E.tabs({ id: 'p', status: 'draft' })), ['post', 'preview', 'details', 'comments', 'history']);
  assert.deepEqual(J(E.tabs({ id: 'p', status: 'published' })), ['results', 'post', 'preview', 'details', 'comments', 'history']);
  assert.deepEqual(J(E.tabs({ id: 'p', status: 'published', logged: true })), ['results', 'post', 'preview', 'details', 'history']);
  assert.equal(E.firstTab({ id: 'p', status: 'draft' }), 'post');
  assert.equal(E.firstTab({ id: 'p', status: 'published' }), 'results');
  assert.equal(E.tabOk({ id: 'p', status: 'draft' }, 'results'), 'post', 'a tab the post does not have falls back');
  assert.equal(E.tabOk({ id: 'p', status: 'draft' }, 'history'), 'history');
});
const P = (o) => J(E.primary(Object.assign({ id: 'p' }, o.p), o.o));
test('main button: a client post goes Send for approval, Client approved, then Publish now', () => {
  assert.deepEqual(P({ p: { client_id: 'c', status: 'draft' } }), { act: 'move', to: 'review', label: 'Send for approval' });
  assert.deepEqual(P({ p: { client_id: 'c', status: 'feedback' } }), { act: 'move', to: 'review', label: 'Send for approval again' });
  assert.deepEqual(P({ p: { client_id: 'c', status: 'review' } }), { act: 'approve', label: 'Client approved' });
  assert.deepEqual(P({ p: { client_id: 'c', status: 'approved' } }), { act: 'publish', label: 'Publish now' });
  assert.deepEqual(P({ p: { client_id: 'c', status: 'approved', scheduled_date: '2026-12-20', post_time: '09:00' } }), { act: 'move', to: 'scheduled', label: 'Schedule' });
  assert.deepEqual(P({ p: { client_id: 'c', status: 'scheduled' } }), { act: 'publish', label: 'Publish now' });
});
test('main button: our own post skips approval; without a LinkedIn connection it is Mark published', () => {
  assert.deepEqual(P({ p: { for_founder: 'Ali', status: 'draft' } }), { act: 'publish', label: 'Publish now' });
  assert.deepEqual(P({ p: { for_founder: 'Ali', status: 'draft', scheduled_date: '2026-12-20', post_time: '09:00' } }), { act: 'move', to: 'scheduled', label: 'Schedule' });
  assert.deepEqual(P({ p: { for_founder: 'Ali', status: 'scheduled' }, o: { canPublish: false } }), { act: 'manual', label: 'Mark published' });
  assert.equal(E.primary({ id: 'p', status: 'published' }), null);
  assert.deepEqual(J(E.primary({ id: null })), { act: 'add', label: 'Add post' });
});
const M = (p, o) => J(E.menu(Object.assign({ id: 'p' }, p), o)).map((x) => x.act + (x.to ? ':' + x.to : ''));
test('the ... menu holds the other moves, never the main one twice', () => {
  assert.deepEqual(M({ client_id: 'c', status: 'review' }), ['move:feedback', 'move:draft', 'link', 'copy']);
  assert.deepEqual(M({ client_id: 'c', status: 'draft' }), ['copy', 'delete']);
  assert.deepEqual(M({ client_id: 'c', status: 'approved' }), ['move:scheduled', 'manual', 'move:draft', 'copy']);
  assert.deepEqual(M({ for_founder: 'Ali', status: 'draft' }), ['move:scheduled', 'manual', 'copy', 'delete']);
  assert.deepEqual(M({ for_founder: 'Ali', status: 'scheduled' }, { canPublish: false }), ['move:draft', 'copy']);
  assert.deepEqual(M({ for_founder: 'Ali', status: 'published' }), ['copy', 'remove']);
  assert.deepEqual(M({ id: null }), []);
});
test('the save note says what happened in plain words', () => {
  assert.equal(E.saveNote('saving'), 'Saving…');
  assert.equal(E.saveNote('saved'), 'Saved');
  assert.equal(E.saveNote('retry'), 'Not saved, retrying');
  assert.equal(E.saveNote('offline'), 'Not saved, no connection. It saves when you are back online.');
  assert.equal(E.saveNote('nope'), '');
});
