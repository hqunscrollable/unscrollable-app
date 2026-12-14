// Slow-network plan, Stage 2: after one visit, every daily screen still opens with its saved data when the connection is cut,
// says the copy is saved, and swaps in fresh data when the line is back. Signing out (or a signed-out answer) erases it.
// Real Chrome with the real service worker against the throw-away test server. Skips (does not fail) when no Chrome or playwright-core is here.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ok, done, login, call, B } from '../helpers.mjs';

let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* no playwright here */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chromium || !chrome) { console.log('SKIP saved-data: no playwright-core or Chrome on this computer'); process.exit(0); }

const sess = await login('tabish'); const tab = sess.cookie;
const cookie = tab.split(';')[0], eq = cookie.indexOf('=');
const NAME = 'Saved Data Client ' + Date.now();
await call(tab, 'POST', '/clients', { name: NAME, owner: 'Tabish' });

const SCREENS = [['clients', '/clients'], ['calendar', '/calendar?'], ['posts', '/delivery'], ['pillars', '/pillars'], ['inspiration', '/inspiration'], ['intake', '/intake'], ['analytics', '/analytics?owner=']];
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const ctx = await browser.newContext({ serviceWorkers: 'allow', viewport: { width: 420, height: 820 } });
await ctx.addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: B }]);
await ctx.addInitScript(() => { window.UNS_API_FRESH_WAITS = [400, 800, 1600]; });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message)));
const ready = async () => { await page.waitForSelector('#nav [data-id=home]', { state: 'attached', timeout: 20000 }); await page.waitForFunction(() => window.UNS_LAZY && window.UNS_LAZY.pending === false, null, { timeout: 20000 }); };
const mainText = () => page.evaluate(() => (document.getElementById('main') || {}).innerText || '');
const go = async (id) => { await page.evaluate((i) => window.U.go(i), id); await page.waitForTimeout(700); };
const pillText = () => page.evaluate(() => (document.getElementById('uns-saved-pill') || {}).textContent || '');
const keysSaved = () => page.evaluate(async () => { const out = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) out.push(n + ' ' + new URL(r.url).pathname + new URL(r.url).search); } return out; });

try {
  // 1. visit once with a good line: the service worker is active and keeps each list
  await page.goto(B + '/app/', { waitUntil: 'commit' }); await ready();
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload({ waitUntil: 'commit' }); await ready();
  ok('the service worker controls the page', await page.evaluate(() => !!navigator.serviceWorker.controller));
  for (const [id] of SCREENS) await go(id);
  await page.waitForTimeout(600);
  const saved = await keysSaved();
  for (const [id, frag] of SCREENS) ok('saved after one visit: ' + id, saved.some((k) => k.startsWith('uns-data ') && k.includes('/app/api' + frag)), saved.filter((k) => k.startsWith('uns-data')).join(' | '));
  ok('no pill while the data is fresh', (await pillText()) === '');

  // 2. cut the connection, open the app again: every screen opens with its saved data and says so
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'commit' }); await ready();
  await go('clients');
  ok('Clients shows the saved client with no connection', (await mainText()).includes(NAME), (await mainText()).slice(0, 200));
  ok('and says the copy is saved, in words, with its age', /Showing the copy saved .*(just now|min ago|hour)/.test(await pillText()), await pillText());
  for (const [id] of SCREENS) {
    await go(id); const t = await mainText();
    ok('opens offline with saved data: ' + id, t.length > 40 && !/No connection|Try again when you are back online/i.test(t), t.slice(0, 160));
  }
  ok('no script errors while offline', errs.length === 0, errs.join(' | '));

  // 3. line is back: the saved mark goes and fresh data is on screen (a client added meanwhile appears)
  const NAME2 = 'Added While Offline ' + Date.now();
  await call(tab, 'POST', '/clients', { name: NAME2, owner: 'Tabish' });
  await ctx.setOffline(false); await go('clients');
  await page.waitForFunction(() => !document.getElementById('uns-saved-pill'), null, { timeout: 15000 });
  await page.waitForFunction((n) => (document.getElementById('main') || {}).innerText.includes(n), NAME2, { timeout: 15000 });
  ok('when the line is back the saved mark goes and the fresh client appears, with no reload', true);

  // 4. a signed-out answer erases every saved read (another person on this phone sees nothing of the last one)
  await ctx.clearCookies();
  const st = await page.evaluate(async () => { const r = await fetch('/app/api/clients', { credentials: 'same-origin', headers: { 'x-uns': '1', 'x-uns-fresh': '1' } }); return r.status; });
  ok('without a session the server says signed out', st === 401, st);
  await page.waitForTimeout(300);
  const left = (await keysSaved()).filter((k) => k.startsWith('uns-data ') && k.includes('/app/api/'));
  ok('every saved read was erased by the signed-out answer', left.length === 0, left.join(' | '));
  ok('no script errors in the whole run', errs.length === 0, errs.join(' | '));
} catch (e) {
  ok('saved-data run finished without a crash', false, String(e && e.stack || e));
} finally {
  await browser.close();
}
done('saved-data');
