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
  assert.ok(/window\.UNSEditor/.test(d) && /E\.sections\(f\)/.test(d) && /class="dv-sec/.test(d), 'sections in the editor');
  assert.ok(/U\.postOpen/.test(d) && /U\.postOpen/.test(a), 'strip hidden while editing');
  assert.ok(boot.indexOf("'editorview.js'") >= 0 && boot.indexOf("'editorview.js'") < boot.indexOf("'delivery.js'"));
  assert.ok(sw.includes("'/app/js/editorview.js'"));
});
test('1.9.12.1: a live post can be removed from UNS, only after a confirm', () => {
  const d = rd('public/app/js/delivery.js');
  assert.ok(/dvplivedelask/.test(d) && /'\?confirm=live'/.test(d), 'Remove from UNS asks first, then sends the confirm');
});
