// 1.9.50: an action button shows it is working (spinner, ignores a second press) and a thin bar runs along the top, in real Chrome.
// Skips (does not fail) when no Chrome or playwright-core is on this computer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ok, done, login, B } from '../helpers.mjs';

let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* no playwright here */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chromium || !chrome) { console.log('SKIP busy-buttons: no playwright-core or Chrome on this computer'); process.exit(0); }

const sess = await login('tabish');
const cookie = sess.cookie.split(';')[0], eq = cookie.indexOf('=');
const browser = await chromium.launch({ executablePath: chrome, headless: true });
async function open(width) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: width < 500 ? 800 : 900 } });
  await ctx.addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: B }]);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  await page.goto(B + '/app/', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.UNS_LAZY && window.UNS_LAZY.pending === false, null, { timeout: 20000 });
  await page.evaluate(() => window.U.go('account'));
  await page.waitForSelector('[data-act="headsave"]', { timeout: 10000 });
  return { ctx, page, errs };
}
const state = (p) => p.evaluate(() => {
  const b = document.querySelector('[data-act="headsave"]'), bar = document.getElementById('uns-bar');
  return {
    busy: b ? b.getAttribute('aria-busy') : 'gone',
    spin: b ? getComputedStyle(b, '::before').animationName : '',
    bar: !!bar && !bar.hidden && getComputedStyle(bar).display !== 'none'
  };
});

try {
  for (const width of [1280, 390]) {
    const { ctx, page, errs } = await open(width), w = width + 'px: ';
    ok(w + 'before any press: nothing busy, no bar', JSON.stringify(await state(page)) === JSON.stringify({ busy: null, spin: 'none', bar: false }), await state(page));

    /* a slow save: the server answers after 1.5 seconds */
    let hits = 0;
    await page.route('**/app/api/me/headline', async (route) => { hits++; await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
    await page.evaluate(() => { document.getElementById('me_headline').value = 'Founder at Unscrollable'; });
    await page.evaluate(() => document.querySelector('[data-act="headsave"]').click());
    await page.waitForTimeout(350);
    const mid = await state(page);
    ok(w + 'while it saves the button says busy and spins', mid.busy === 'true' && mid.spin === 'uns-spin', mid);
    ok(w + 'while it saves the thin bar runs along the top', mid.bar === true, mid);
    const bar = await page.evaluate(() => { const r = document.getElementById('uns-bar').getBoundingClientRect(); return { top: r.top, w: r.width, vw: innerWidth }; });
    ok(w + 'the bar sits at the very top and spans the screen', bar.top === 0 && bar.w >= bar.vw - 1, bar);
    ok(w + 'the bar is announced to screen readers', (await page.locator('#uns-bar').getAttribute('role')) === 'progressbar');

    /* a second and third press while busy: swallowed, only one request goes out */
    await page.evaluate(() => { const b = document.querySelector('[data-act="headsave"]'); b.click(); b.click(); });
    await page.waitForTimeout(200);
    ok(w + 'pressing again while busy sends nothing more', hits === 1, hits);

    await page.waitForTimeout(1800);
    const end = await state(page);
    ok(w + 'when it is saved the spinner and the bar go away', end.busy === null && end.bar === false, end);
    ok(w + 'and a toast says it saved', /Headline saved/.test(await page.evaluate(() => document.getElementById('toasts').innerText)));
    ok(w + 'pressing again after it finished works again', await (async () => { await page.evaluate(() => document.querySelector('[data-act="headsave"]').click()); await page.waitForTimeout(250); return hits === 2; })(), hits);
    await page.waitForTimeout(1800);
    await page.unroute('**/app/api/me/headline');

    /* a failed save must not leave the button stuck */
    await page.route('**/app/api/me/headline', (route) => route.abort());
    await page.evaluate(() => document.querySelector('[data-act="headsave"]').click());
    await page.waitForTimeout(600);
    const bad = await state(page);
    ok(w + 'a failed save frees the button and the bar', bad.busy === null && bad.bar === false, bad);
    await page.unroute('**/app/api/me/headline');

    /* moving around is the bar's job, not a spinner on the menu button */
    await page.route('**/app/api/leads*', async (route) => { await new Promise((r) => setTimeout(r, 900)); await route.continue(); });
    await page.evaluate(() => window.U.go('home'));
    await page.waitForTimeout(150);
    const navBusy = await page.evaluate(() => document.querySelectorAll('[data-act="nav"][aria-busy], .tabbar [aria-busy], nav [aria-busy]').length);
    ok(w + 'menu and tab buttons never get a spinner', navBusy === 0, navBusy);

    /* a request that nobody pressed for (a timer, a refresh) never marks an old button */
    await page.evaluate(() => window.U.go('account')); await page.waitForSelector('[data-act="headsave"]');
    await page.evaluate(() => document.querySelector('[data-act="headsave"]').click());
    await page.waitForTimeout(400);
    await page.evaluate(() => window.U.api('GET', '/me'));
    await page.waitForTimeout(100);
    ok(w + 'a later request that nobody pressed for marks no button', (await page.evaluate(() => document.querySelectorAll('[aria-busy="true"]').length)) === 0);
    await page.evaluate(() => window.U.go('account'));
    await page.waitForSelector('[data-act="headsave"]');
    ok(w + 'no script errors', errs.length === 0, errs);
    await ctx.close();
  }
} finally { await browser.close(); }
done('busy buttons');
