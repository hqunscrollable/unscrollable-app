// 1.9.49: My account in tabs, the Save to UNS store steps, and LinkedIn photos as avatars, in real Chrome against the throw-away test server.
// Skips (does not fail) when no Chrome or playwright-core is on this computer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ok, done, login, B } from '../helpers.mjs';

let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* no playwright here */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chromium || !chrome) { console.log('SKIP account-tabs: no playwright-core or Chrome on this computer'); process.exit(0); }
const STORE = 'https://chromewebstore.google.com/detail/hkecilapbfgbjpbjdgoaamdjbmjpjnni';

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
  return { ctx, page, errs };
}
const main = (p) => p.evaluate(() => document.getElementById('main').innerHTML);
const go = async (p, r) => { await p.evaluate((r) => window.U.go(r), r); await p.waitForTimeout(150); };
const tabBtn = (p, k) => p.locator('[data-act="acctab"][data-v="' + k + '"]');
const h3s = (p) => p.evaluate(() => [...document.querySelectorAll('#main h3')].map((h) => h.textContent.trim()));

try {
  for (const width of [1280, 390]) {
    const { ctx, page, errs } = await open(width), w = width + 'px: ';
    await go(page, 'account'); await page.waitForTimeout(400);
    const tabs = await page.locator('[data-act="acctab"]').allTextContents();
    ok(w + 'four tabs in order', JSON.stringify(tabs) === JSON.stringify(['Profile', 'Security', 'LinkedIn', 'Save to UNS']), tabs);
    ok(w + 'Profile is open first, with the profile card and no password card', (await h3s(page)).includes('Your profile') && !(await h3s(page)).includes('Change password'), await h3s(page));
    ok(w + 'a profile strip shows who is signed in', await page.locator('.ac-who').count() === 1 && /Founder/.test(await page.locator('.ac-who').innerText()));
    ok(w + 'Security has a dot while two-factor is off', (await page.locator('[data-act="acctab"][data-v="security"] .ac-dot').count()) === 1 || !/Two-factor is on/.test(await main(page)));
    await tabBtn(page, 'security').click(); await page.waitForTimeout(200);
    const s = await h3s(page);
    ok(w + 'Security holds password, two-factor and the reset email', ['Change password', 'Two-factor sign-in', 'Email for password reset'].every((t) => s.includes(t)), s);
    ok(w + 'Security is grouped: how you sign in, then if you get locked out', /How you sign in/.test(await main(page)) && /If you get locked out/.test(await main(page)));
    ok(w + 'no card sits inside another card on Security', (await page.locator('#main .card .card').count()) === 0);
    ok(w + 'the tab shows as pressed', (await tabBtn(page, 'security').getAttribute('aria-pressed')) === 'true' && (await tabBtn(page, 'profile').getAttribute('aria-pressed')) === 'false');
    await tabBtn(page, 'linkedin').click(); await page.waitForTimeout(500);
    ok(w + 'LinkedIn holds the LinkedIn card and, for a founder, Fetch latest photos', (await h3s(page)).includes('LinkedIn') && /data-act="lipics"/.test(await main(page)), await h3s(page));
    await tabBtn(page, 'save').click(); await page.waitForTimeout(600);
    const sv = await h3s(page), html = await main(page);
    ok(w + 'Save to UNS shows the store card and the photo bookmark', sv.includes('Save to UNS for Chrome') && sv.includes('Photo bookmark'), sv);
    ok(w + 'three numbered steps, the photo bookmark folded away until opened', (await page.locator('.ac-step').count()) === 3 && (await page.locator('details.ac-more').evaluate((d) => !d.open)));
    const link = await page.locator('a[href^="https://chromewebstore.google.com/"]').first();
    ok(w + 'the store link is exactly the Save to UNS page, opens in a new tab, safely', (await link.getAttribute('href')) === STORE && (await link.getAttribute('target')) === '_blank' && /noopener/.test(await link.getAttribute('rel') || ''));
    ok(w + 'no zip, no Load unpacked, no Developer mode on the screen', !/save-to-uns\.zip|Load unpacked|Developer mode/i.test(html));
    ok(w + 'the steps and the key maker are there for a founder', /Add to Chrome/.test(html) && /data-act="skmake"/.test(html) && /Check it works/.test(html) && /Make your key/.test(html));
    ok(w + 'the photo bookmark is called Save photo', />Save photo<\/a>/.test(html) && !/>Save to UNS<\/a>/.test(html));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(w + 'nothing sticks out sideways', over <= 1, over);
    await page.reload({ waitUntil: 'commit' }); await page.waitForFunction(() => window.UNS_LAZY && window.UNS_LAZY.pending === false, null, { timeout: 20000 }); await page.waitForTimeout(600);
    await go(page, 'account'); await page.waitForTimeout(300);
    ok(w + 'the tab is remembered after a reload', (await tabBtn(page, 'save').getAttribute('aria-pressed')) === 'true', await page.evaluate(() => localStorage.getItem('uns-last')));
    await page.evaluate(() => { window.U.S.ui.atab = '<img src=x onerror=alert(1)>'; window.U.render(); });
    ok(w + 'a made-up tab name falls back to Profile, nothing runs', (await h3s(page)).includes('Your profile'));
    ok(w + 'no script errors', errs.length === 0, errs.join(' | '));
    // photos on Posts and Analytics
    await go(page, 'posts'); await page.waitForSelector('.pb-tab', { timeout: 8000 });
    const ph = await page.evaluate(() => [...document.querySelectorAll('.pb-tab .av .ph')].map((i) => i.style.backgroundImage));
    ok(w + 'the founder tabs on Posts carry the saved photo', ph.some((x) => /\/app\/people\/tabish\.png/.test(x)) && ph.some((x) => /\/app\/people\/ali\.png/.test(x)), ph);
    const img = await page.evaluate(async () => (await fetch('/app/people/tabish.png')).status);
    ok(w + 'and that photo file is served', img === 200, img);
    await go(page, 'analytics'); await page.waitForSelector('.an-pp', { timeout: 10000 });
    ok(w + 'the people on Analytics carry the same photos', (await page.locator('.an-pp .av .ph').count()) >= 3);
    ok(w + 'no script errors on Posts and Analytics', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally { await browser.close(); }
done('account tabs');
