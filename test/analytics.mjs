// Analytics screen test (1.8.1). Playwright, like test/calendar.mjs. Written but not run where Claude works (Playwright is not installed there).
// Run on your PC with the local server up:  node test/analytics.mjs   (default http://localhost:8787, user tabish / test-pass-123456)
import { chromium } from 'playwright';
const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) process.exitCode = 1; };
const B = process.env.UNS_BASE || 'http://localhost:8787', PW = 'test-pass-123456';
const br = await chromium.launch();
for (const [label, vp] of [['desktop', { width: 1100, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const pg = await (await br.newContext({ viewport: vp })).newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(B + '/app/login.html'); await pg.fill('#id', 'tabish'); await pg.fill('#pw', PW); await pg.click('#go'); await pg.waitForURL('**/app/');
  await pg.waitForTimeout(700);
  await pg.evaluate(() => { location.hash = '#analytics'; }); await pg.waitForTimeout(1800);
  ok(label + ': Analytics opens live, no Demo banner', /Analytics/.test(await pg.textContent('#main h1')) && !/Demo screen/.test(await pg.textContent('#main')));
  ok(label + ': shows numbers or the empty message', (await pg.locator('.nm-t').count()) > 0 || /Nothing to count yet/.test(await pg.textContent('#main')));
  ok(label + ': no sideways scroll', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await pg.click('[data-act=anwho][data-id=Ali]'); await pg.waitForTimeout(1500);
  ok(label + ': person filter switches', (await pg.getAttribute('[data-act=anwho][data-id=Ali]', 'aria-pressed')) === 'true');
  if (label === 'desktop') for (const s of ['leads', 'tasks', 'calendar', 'home', 'inbox', 'clients', 'templates']) {
    await pg.evaluate((x) => { location.hash = '#' + x; }, s); await pg.waitForTimeout(1800);
    const has = (await pg.locator('.nm-strip, .nm-wk').count()) > 0 || /Nothing/.test(await pg.textContent('#main'));
    ok(label + ': ' + s + ' shows the Numbers strip (or nothing yet)', has);
  }
  ok(label + ': no script errors', errs.length === 0);
}
await br.close();
