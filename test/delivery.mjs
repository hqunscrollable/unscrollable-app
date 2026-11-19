// Delivery screens test (1.8.2): Posts, Inbox, Templates, Audits. Playwright, like test/calendar.mjs.
// Written but not run where Claude works (Playwright is not installed there). Run on your PC with the local server up:
//   node test/delivery.mjs     (default http://localhost:8787, user tabish / test-pass-123456)
import { chromium } from 'playwright';
const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) process.exitCode = 1; };
const B = process.env.UNS_BASE || 'http://localhost:8787', PW = 'test-pass-123456';
const br = await chromium.launch();
for (const [label, vp] of [['desktop', { width: 1100, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const pg = await (await br.newContext({ viewport: vp })).newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(B + '/app/login.html'); await pg.fill('#id', 'tabish'); await pg.fill('#pw', PW); await pg.click('#go'); await pg.waitForURL('**/app/');
  await pg.waitForTimeout(900);
  const go = async (h) => { await pg.evaluate((x) => { location.hash = '#' + x; }, h); await pg.waitForTimeout(1800); };
  const N = label + ' ' + Date.now(), XSS = '<b>bold</b>';
  // posts: add, save, reload, move on, publish
  await go('posts'); ok(label + ': Posts is live, no Demo banner', !/Demo screen/.test(await pg.textContent('#main')));
  await pg.click('[data-act=dvpnew]'); await pg.selectOption('#p_owner', 'f:Tabish'); await pg.fill('#p_title', N + XSS); await pg.fill('#p_body', 'Body'); await pg.fill('#p_date', '2030-03-03'); await pg.click('[data-act=dvpsave]'); await pg.waitForTimeout(1800);
  ok(label + ': post saved and shown', (await pg.textContent('#main')).includes(N));
  ok(label + ': HTML in the title shows as text', (await pg.locator('#main b').count()) === 0);
  await pg.reload(); await pg.waitForTimeout(1500); await go('posts'); ok(label + ': post is still there after a reload', (await pg.textContent('#main')).includes(N));
  await pg.locator('[data-act=dvpopen]', { hasText: N }).first().click(); await pg.waitForTimeout(900);
  await pg.click('[data-act=dvpmove][data-to=review]'); await pg.waitForTimeout(1500);
  ok(label + ': moved to Sent for approval', /Sent for approval/.test(await pg.textContent('#main .card .sm')));
  // templates and inbox
  await go('templates'); await pg.click('[data-act=dvtnew]'); await pg.fill('#t_title', N); await pg.fill('#t_body', 'Hi {first}'); await pg.click('[data-act=dvtsave]'); await pg.waitForTimeout(1800);
  ok(label + ': template saved', (await pg.textContent('#main')).includes(N));
  await go('inbox'); await pg.click('[data-act=dvinew]'); await pg.fill('#in_text', N); await pg.click('[data-act=dvisave]'); await pg.waitForTimeout(1800);
  ok(label + ': inbox item logged', (await pg.textContent('#main')).includes(N));
  await pg.click('[data-act=dviread]'); await pg.waitForTimeout(1200); ok(label + ': mark all read clears the dots', (await pg.locator('.dv-dot:not(.r)').count()) === 0);
  await go('audits'); ok(label + ': Audits is live', !/Demo screen/.test(await pg.textContent('#main')));
  await go('analytics'); ok(label + ': Analytics shows the Posts block', /Posts/.test(await pg.textContent('#main')));
  ok(label + ': no sideways scroll', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  ok(label + ': no script errors', errs.length === 0);
}
await br.close();
