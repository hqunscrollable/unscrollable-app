// Slow-network plan, Stage 1: the app opens on its first batch of scripts and loads the rest right after.
// Real Chrome against the throw-away test server. Checks: every screen still opens with no script error, the loading card shows while the
// later files are held back, the menu does not say Demo meanwhile, and a failed load says so with Try again.
// Skips (does not fail) when no Chrome or playwright-core is on this computer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ok, done, login, B } from '../helpers.mjs';

let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* no playwright here */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chromium || !chrome) { console.log('SKIP lazy-screens: no playwright-core or Chrome on this computer'); process.exit(0); }

const LATER = ['build', 'intake', 'clients', 'contracts', 'calview', 'calendar', 'feed', 'fmt', 'clip', 'editorview', 'delivery', 'insview', 'inspire', 'pillars', 'anview', 'analytics'];
const ROUTES = ['home', 'leads', 'tasks', 'calendar', 'analytics', 'clients', 'posts', 'pillars', 'inspiration', 'contracts', 'inbox', 'templates', 'audits', 'testimonials', 'stats', 'intake', 'billing', 'settings', 'account'];
const LIVE_AFTER = ['clients', 'posts', 'calendar', 'analytics', 'pillars', 'inspiration', 'inbox', 'templates', 'audits', 'testimonials', 'stats', 'contracts', 'intake', 'billing'];

const sess = await login('tabish');
const cookie = sess.cookie.split(';')[0], eq = cookie.indexOf('=');
const browser = await chromium.launch({ executablePath: chrome, headless: true });
async function openApp({ hold, abort } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  await ctx.addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: B }]);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  let release; const gate = new Promise((r) => { release = r; });
  const laterRe = new RegExp('/app/js/(' + LATER.join('|') + ')\\.js');
  if (hold || abort) await page.route(laterRe, async (route) => { if (abort && /delivery\.js/.test(route.request().url())) return route.abort(); if (hold) await gate; return route.continue(); });
  await page.goto(B + '/app/', { waitUntil: 'commit' }); await page.waitForSelector('#nav [data-id=home]', { state: 'attached', timeout: 15000 });
  return { ctx, page, errs, release };
}
const main = (p) => p.evaluate(() => document.getElementById('main').innerHTML);
/* wait for the screen to be really there: the code (skwrap) and then the server's answer (.sk, the grey loading block). 80 ms alone was too short. */
const go = async (p, r) => { await p.evaluate((r) => window.U.go(r), r); await p.waitForTimeout(80); await p.waitForFunction(() => { if (window.UNS_LAZY.pending === true) return true; const m = document.getElementById('main'); return m && m.innerHTML.length > 0 && !/skwrap/.test(m.innerHTML) && !m.querySelector('.sk'); }, null, { timeout: 8000 }).catch(() => {}); };
async function everyScreen(page) {
  const bad = [];
  for (const r of ROUTES) {
    await go(page, r);
    const html = await main(page);
    if (html.length < 100) bad.push(r + ' empty');
    if (LIVE_AFTER.includes(r) && /Demo screen/.test(html)) bad.push(r + ' still Demo');
    if (/skwrap/.test(html)) bad.push(r + ' still loading');
    if (await page.evaluate(() => !!document.querySelector('#main .sk'))) bad.push(r + ' still waiting for data');
  }
  return bad;
}

try {
  // 1. later files held back: the app is already usable, the later screens show a loading card, nothing says Demo
  let a = await openApp({ hold: true });
  ok('the app opens before the later files arrive', await a.page.evaluate(() => !!window.U && window.UNS_LAZY.pending === true));
  await go(a.page, 'clients');
  ok('Clients shows the loading card, not the old Demo screen', /skwrap/.test(await main(a.page)) && !/Demo screen/.test(await main(a.page)));
  ok('the menu does not mark Clients or Posts as Demo while they load', await a.page.evaluate(() => { const b = (id) => document.querySelector('#nav [data-id=' + id + ']').textContent; return !/Demo/.test(b('clients')) && !/Demo/.test(b('posts')) && !/Demo/.test(b('calendar')); }));
  ok('Today still works while the rest loads', (await go(a.page, 'home'), (await main(a.page)).length > 200));
  a.release(); await a.page.waitForFunction(() => window.UNS_LAZY.pending === false, null, { timeout: 15000 });
  await go(a.page, 'clients');
  ok('after the files arrive Clients is the real screen', !/skwrap/.test(await main(a.page)) && (await main(a.page)).length > 200);
  ok('no script errors with the later files held, then released', a.errs.length === 0, a.errs.join(' | '));
  await a.ctx.close();

  // 2. every screen opens after a normal load, and the live ones are not Demo
  a = await openApp();
  await a.page.waitForFunction(() => window.UNS_LAZY.pending === false, null, { timeout: 15000 });
  const bad = await everyScreen(a.page);
  ok('every screen opens, and the live ones are the real screens', bad.length === 0, bad.join(', '));
  ok('no script errors on any screen', a.errs.length === 0, a.errs.join(' | '));
  ok('the menu marks only the still-demo screens as Demo', await a.page.evaluate(() => { const rb = document.querySelector('.railbtn'); if (rb && !document.documentElement.classList.contains('rail')) rb.click(); /* sidebar v2: groups fold, the icon rail shows every item */ const d = (id) => { const e = document.querySelector('#nav [data-id=' + id + ']'); return e ? /Demo/.test(e.textContent) : null; }; return d('clients') === false && d('posts') === false && d('calendar') === false && d('billing') === false && d('contractors') !== false; }));
  await a.ctx.close();

  // 2b. a slow server (every answer takes 0.4 s): each screen still ends up filled, nothing is left on its loading block
  a = await openApp();
  await a.page.route(/\/app\/api\//, async (route) => { await new Promise((r) => setTimeout(r, 400)); await route.continue().catch(() => {}); });
  await a.page.waitForFunction(() => window.UNS_LAZY.pending === false, null, { timeout: 15000 });
  const slow = await everyScreen(a.page);
  ok('with a slow server every screen still opens and fills', slow.length === 0, slow.join(', '));
  ok('no script errors with a slow server', a.errs.length === 0, a.errs.join(' | '));
  await a.page.unrouteAll({ behavior: 'ignoreErrors' });
  await a.ctx.close();

  // 3. a later file that cannot load: say so, offer Try again, never a blank screen
  a = await openApp({ abort: true });
  await a.page.waitForFunction(() => window.UNS_LAZY.failed === true, null, { timeout: 15000 });
  await go(a.page, 'clients');
  const f = await main(a.page);
  ok('a failed later file shows a message and Try again', /could not load on this connection/.test(f) && /data-act="lazyretry"/.test(f));
  await go(a.page, 'home');
  ok('Today still works after a later file failed', (await main(a.page)).length > 200);
  await a.ctx.close();
} finally { await browser.close(); }
done('lazy screens');
