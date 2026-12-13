// Slow-network plan, Stage 3: edits that survive a bad connection. Real Chrome against the throw-away test server.
// Change a client with no connection, reconnect, see it saved. A save the server did but the phone never heard about is saved exactly once.
// Waiting edits survive a reload, and signing out clears them. Skips (does not fail) when no Chrome or playwright-core is on this computer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ok, done, login, call, B } from '../helpers.mjs';

let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* no playwright here */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chromium || !chrome) { console.log('SKIP outbox-offline: no playwright-core or Chrome on this computer'); process.exit(0); }

const sess = await login('tabish'); let tab = sess.cookie;
const cookie = tab.split(';')[0], eq = cookie.indexOf('=');
const name0 = 'Outbox Client ' + Date.now();
const cid = (await call(tab, 'POST', '/clients', { name: name0, owner: 'Tabish' })).j.id;
const clientRow = async () => ((await call(tab, 'GET', '/clients')).j.clients || []).find((c) => c.id === cid);
const touches = async () => ((await call(tab, 'GET', '/clients')).j.events || []).filter((e) => e.client_id === cid && e.kind === 'touch').length;
const J = { 'content-type': 'application/json', 'x-uns': '1' };

const browser = await chromium.launch({ executablePath: chrome, headless: true });
async function open() {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 420, height: 820 } });
  await ctx.addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: B }]);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  await page.goto(B + '/app/', { waitUntil: 'commit' });
  await page.waitForSelector('#nav [data-id=home]', { state: 'attached', timeout: 15000 });
  await page.waitForFunction(() => window.UNS_LAZY && window.UNS_LAZY.pending === false, null, { timeout: 15000 });
  return { ctx, page, errs };
}
const send = (page, method, path, body) => page.evaluate(async ([m, p, b, h]) => { const r = await fetch('/app/api' + p, { method: m, credentials: 'same-origin', headers: h, body: JSON.stringify(b) }); return { s: r.status, j: await r.json().catch(() => null) }; }, [method, path, body, J]);
const waitEmpty = (page) => page.waitForFunction(() => window.UNS_OUTBOX.pending() === 0, null, { timeout: 15000 });

try {
  // 1. no connection: the edit is kept, the server is untouched, the screen says it is waiting
  let a = await open();
  await a.ctx.setOffline(true);
  let r = await send(a.page, 'PATCH', '/clients/' + cid, { name: name0 + ' renamed' });
  ok('an edit with no connection is answered as waiting, not as an error', r.s === 202 && r.j && r.j.queued === true, r);
  ok('the phone shows "waiting to send"', /1 waiting to send/.test(await a.page.evaluate(() => (document.getElementById('uns-outbox-pill') || {}).textContent || '')));
  ok('the server has not changed yet', (await clientRow()).name === name0);
  await a.ctx.setOffline(false);
  await waitEmpty(a.page);
  ok('when the signal is back it is sent, once, and the list is empty', (await clientRow()).name === name0 + ' renamed' && !(await a.page.$('#uns-outbox-pill')));

  // 2. the server did the save, but the phone never heard back: it sends again and the server does not do it twice
  let first = true;
  await a.page.route('**/app/api/clients/' + cid + '/touch', async (route) => { if (first) { first = false; await route.fetch(); return route.abort(); } return route.continue(); });
  r = await send(a.page, 'POST', '/clients/' + cid + '/touch', { note: 'once' });
  ok('a save whose answer was lost is kept as waiting', r.s === 202, r);
  ok('and the server did it already', (await touches()) === 1, await touches());
  await a.page.evaluate(() => window.UNS_OUTBOX.flush()); await waitEmpty(a.page);
  ok('sending it again does not do it twice', (await touches()) === 1, await touches());
  await a.page.unroute('**/app/api/clients/' + cid + '/touch');

  // 3. waiting edits survive closing the page (same phone, so the same storage, a new page)
  const block = (route) => (route.request().method() === 'PATCH' ? route.abort() : route.continue());
  await a.ctx.route('**/app/api/clients/' + cid, block);
  r = await send(a.page, 'PATCH', '/clients/' + cid, { name: name0 + ' after reload' });
  ok('an edit is kept while the connection to the server fails', r.s === 202, r);
  await a.page.close();
  a.page = await a.ctx.newPage(); a.page.on('pageerror', (e) => a.errs.push(String(e.message)));
  await a.page.goto(B + '/app/', { waitUntil: 'commit' });
  await a.page.waitForFunction(() => window.UNS_OUTBOX && window.UNS_LAZY && window.UNS_LAZY.pending === false, null, { timeout: 15000 });
  ok('after closing and opening the app the edit is still waiting, with its pill', (await a.page.evaluate(() => window.UNS_OUTBOX.pending())) === 1 && !!(await a.page.waitForSelector('#uns-outbox-pill', { state: 'attached', timeout: 5000 })));
  await a.ctx.unroute('**/app/api/clients/' + cid, block);
  await a.page.evaluate(() => window.UNS_OUTBOX.flush()); await waitEmpty(a.page);
  ok('and it is sent once the connection works', (await clientRow()).name === name0 + ' after reload');

  // 4. a refused edit is not lost: it moves aside so it can be copied
  await a.page.route('**/app/api/tasks/nope', (route) => route.abort());
  r = await send(a.page, 'PATCH', '/tasks/nope', { title: 'my words' });
  await a.page.unroute('**/app/api/tasks/nope');
  await a.page.evaluate(() => window.UNS_OUTBOX.flush());
  await a.page.waitForFunction(() => window.UNS_OUTBOX.pending() === 0 && window.UNS_OUTBOX.failedCount() === 1, null, { timeout: 15000 });
  ok('an edit the server refuses is kept aside with its words', /my words/.test(await a.page.evaluate(() => localStorage.getItem('uns-outbox-failed'))) && /not sent/.test(await a.page.evaluate(() => document.getElementById('uns-outbox-pill').textContent)));

  // 5. signing out clears the waiting list and what was kept aside
  await a.ctx.route('**/app/api/clients/' + cid, block);
  await send(a.page, 'PATCH', '/clients/' + cid, { name: 'should not survive sign-out' });
  await a.page.evaluate(() => fetch('/app/api/logout', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: '{}' }));
  ok('signing out clears the waiting edits and the kept-aside ones', await a.page.evaluate(() => localStorage.getItem('uns-outbox') === null && localStorage.getItem('uns-outbox-failed') === null));
  tab = (await login('tabish')).cookie;
  ok('and never sent them', (await clientRow()).name === name0 + ' after reload');
  ok('no script errors', a.errs.length === 0, a.errs.join(' | '));
  await a.ctx.close();
} finally { await browser.close(); }
done('outbox-offline');
