// Slow-network plan, Stage 4: several saves in a row read /data once or twice, not once each. And the Tasks screen says how many old finished tasks it does not load.
// Real Chrome against the throw-away test server. Skips (does not fail) when no Chrome or playwright-core is on this computer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ok, done, login, call, sql, B } from '../helpers.mjs';

let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* no playwright here */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chromium || !chrome) { console.log('SKIP reload-once: no playwright-core or Chrome on this computer'); process.exit(0); }

const sess = await login('tabish'); const tab = sess.cookie;
const cookie = tab.split(';')[0], eq = cookie.indexOf('=');
const tag = Date.now();
const tid = (await call(tab, 'POST', '/tasks', { title: 'Ancient finished ' + tag, owner: 'Tabish' })).j.id;
await call(tab, 'PATCH', '/tasks/' + tid, { status: 'done' });
sql("UPDATE tasks SET done_at = '" + new Date(Date.now() - 60 * 864e5).toISOString() + "' WHERE id = '" + tid + "'");

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
await ctx.addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: B }]);
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message)));
let reads = 0; page.on('request', (r) => { if (new URL(r.url()).pathname === '/app/api/data') reads++; });
try {
  await page.goto(B + '/app/', { waitUntil: 'commit' });
  await page.waitForSelector('#nav [data-id=home]', { state: 'attached', timeout: 20000 });
  await page.waitForFunction(() => window.UNS_LAZY && window.UNS_LAZY.pending === false && window.U.reloadLive, null, { timeout: 20000 });
  await page.waitForTimeout(500); reads = 0;
  const outcome = await page.evaluate(async () => { const p = []; for (let i = 0; i < 6; i++) p.push(window.U.reloadLive()); const r = await Promise.all(p); return r.length; });
  await page.waitForTimeout(800);
  ok('six reloads at once all finish', outcome === 6);
  ok('and read /data at most twice (one in flight, one for anything saved meanwhile)', reads >= 1 && reads <= 2, reads);
  reads = 0;
  await page.evaluate(() => window.U.reloadLive()); await page.waitForTimeout(500);
  await page.evaluate(() => window.U.reloadLive()); await page.waitForTimeout(500);
  ok('reloads one after another are each read (nothing is held back)', reads === 2, reads);
  const t = await page.evaluate(() => { window.U.S.ui.tkDone = 'show'; window.U.go('tasks'); return 1; });
  await page.waitForTimeout(500);
  const txt = await page.evaluate(() => document.getElementById('main').innerText);
  ok('the Tasks screen says old finished tasks are not loaded', /finished tasks? older than 30 days/i.test(txt), txt.slice(0, 300));
  ok('and does not list the ancient one', !txt.includes('Ancient finished ' + tag));
  ok('no script errors', errs.length === 0, errs.join(' | '));
} catch (e) { ok('reload-once finished without a crash', false, String(e && e.stack || e)); }
finally { await browser.close(); }
done('reload-once');
