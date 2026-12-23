// 1.9.51: Download all. Every saved post of one writer as a plain text file, pressed in real Chrome against the local server.
// Skips (does not fail) when no Chrome or playwright-core is on this computer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ok, done, login, call, B } from '../helpers.mjs';

let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* no playwright here */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chromium || !chrome) { console.log('SKIP inspiration-download: no playwright-core or Chrome on this computer'); process.exit(0); }

const run = Date.now().toString(36);
const sess = await login('tabish');
const cookie = sess.cookie.split(';')[0], eq = cookie.indexOf('=');
const key = (await call(sess.cookie, 'POST', '/save-keys', { label: 'dl ' + run })).j.key;
const idAt = (ms) => String((BigInt(ms) << 22n) + BigInt(Math.floor(Math.random() * 4e6)));
const liUrl = (id) => 'https://www.linkedin.com/feed/update/urn:li:activity:' + id + '/';
const save = (author, text, ago) => call('', 'POST', '/save/inspiration', { url: liUrl(idAt(Date.now() - ago)), text, author }, { authorization: 'Bearer ' + key, 'x-uns': null, origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop' });
/* a writer whose name tries to be a folder path and some HTML */
const writer = 'Dl Writer <b>../x</b> ' + run, other = 'Dl Other ' + run, k = writer.toLowerCase();
await save(writer, 'first <script>alert(1)</script>', 3600000);
await save(writer, 'second\nline \u2764', 7200000);
await save(other, 'not yours', 1800000);
await call(sess.cookie, 'POST', '/inspiration/people', { name: writer, fav: true });

const browser = await chromium.launch({ executablePath: chrome, headless: true });
try {
  for (const width of [1280, 390]) {
    const w = width + 'px: ';
    const ctx = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, viewport: { width, height: 800 } });
    await ctx.addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: B }]);
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    await page.goto(B + '/app/', { waitUntil: 'commit' });
    await page.waitForFunction(() => window.UNS_LAZY && window.UNS_LAZY.pending === false, null, { timeout: 20000 });
    await page.evaluate(() => window.U.go('inspiration'));
    await page.locator('[data-act="inspview_tab"][data-v="fav"]').click({ timeout: 10000 });
    const card = page.locator('.ins-p', { hasText: writer });
    const fromCard = card.locator('[data-act="inspdl"]');
    ok(w + 'a favorite writer has a Download button on their card', (await fromCard.count()) === 1);
    const grab = async (button) => {
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), button.click({ timeout: 3000 })]);
      return { name: d.suggestedFilename(), body: fs.readFileSync(await d.path(), 'utf8') };
    };
    let f = null; try { f = await grab(fromCard); } catch (e) { f = { name: '', body: String(e.message) }; }
    ok(w + 'pressing it downloads a text file with a safe name', f.name === 'uns-posts-dl-writer-b-x-b-' + run + '.txt', f.name);
    ok(w + 'with both posts, newest first, exactly as written', f.body.indexOf('first <script>alert(1)</script>') > 0 && f.body.indexOf('second\nline \u2764') > f.body.indexOf('first <script>'), f.body.slice(0, 300));
    ok(w + 'with their links, and nothing from anyone else', (f.body.match(/https:\/\/www\.linkedin\.com\/feed\/update\//g) || []).length === 2 && !f.body.includes('not yours'));

    await page.locator('[data-act="inspview_tab"][data-v="people"]').click();
    ok(w + 'a writer who is not a favorite has no button on the card', (await page.locator('.ins-p', { hasText: other }).locator('[data-act="inspdl"]').count()) === 0);
    await page.locator('[data-act="insppers"][data-v="' + k.replace(/"/g, '\\"') + '"]').first().click();
    const all = page.locator('[data-act="inspdl"]', { hasText: 'Download all (2)' });
    ok(w + 'their page has Download all with the number of posts', (await all.count()) === 1);
    let g = null; try { g = await grab(all); } catch (e) { g = { name: '', body: String(e.message) }; }
    ok(w + 'and it downloads the same file', g.name === f.name && g.body === f.body, g.name);
    ok(w + 'the page does not scroll sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    ok(w + 'no script errors', errs.length === 0, errs);
    await ctx.close();
  }
} catch (e) { ok('the download run finished', false, String(e.message)); }
await browser.close();
done('inspiration download');
