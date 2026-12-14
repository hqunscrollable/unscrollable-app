// The phone case: the app is already open on the old release, the new one goes live, the founder taps Update now on a shaky mobile line.
// Real Chrome, the real old and new Workers behind one address, a line that is slow and drops some requests. The page must come back styled.
import fs from 'node:fs'; import http from 'node:http'; import { spawn, spawnSync } from 'node:child_process'; import { createRequire } from 'node:module';
import { ok, done, login, B } from '../helpers.mjs';
let chromium;
try { chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium; } catch { /* none */ }
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
const OLD = process.env.UNS_OLD_TREE;
if (!chromium || !chrome || !OLD || !process.env.UNS_STATE) { console.log('SKIP upgrade-style: needs Chrome, UNS_OLD_TREE and the test runner'); process.exit(0); }
const STATE = process.env.UNS_STATE, OLDSTATE = STATE + '-old', OLDPORT = 8995, PROXY = 8996, root = process.cwd();
const node = process.execPath, wr = root + '/node_modules/wrangler/bin/wrangler.js';
const sess = await login('tabish'); const cookie = sess.cookie.split(';')[0], eq = cookie.indexOf('=');
fs.cpSync(STATE, OLDSTATE, { recursive: true });   // after the sign-in, so the old Worker knows the session
const oldSrv = spawn(node, [wr, 'dev', '--local', '--persist-to', OLDSTATE, '--port', OLDPORT, '--env-file', STATE + '/test.env', '--infer-origin-from-routes=false'], { cwd: OLD, stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { if ((await fetch('http://localhost:' + OLDPORT + '/app/login.html')).status > 0) break; } catch { await new Promise((r) => setTimeout(r, 1000)); } }
let drop = false; let target = 'http://localhost:' + OLDPORT;
const DROP = Number(process.env.UNS_DROP || 0.08);
const proxy = http.createServer((q, r) => {
  if (!q.url.startsWith('/app/api/') && Math.random() < DROP && drop) { q.socket.destroy(); return; }
  const u = new URL(target); const h = { ...q.headers, host: u.host };
  setTimeout(() => {
    const p = http.request({ host: u.hostname, port: u.port, path: q.url, method: q.method, headers: h }, (s) => { r.writeHead(s.statusCode, s.headers); s.pipe(r); });
    p.on('error', () => { r.writeHead(502); r.end(); }); q.pipe(p);
  }, 300 + Math.random() * 1200);   // a slow mobile line
}).listen(PROXY);
const P = 'http://localhost:' + PROXY;
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const styledNow = (pg) => pg.evaluate(() => ({ styled: getComputedStyle(document.body).fontFamily.indexOf('Inter') >= 0, nav: !!document.querySelector('#nav [data-id=home]'), v: window.UNS_V })).catch((e) => ({ err: String(e).slice(0, 80) }));
try {
  for (let trial = 1; trial <= 5; trial++) {
    target = 'http://localhost:' + OLDPORT; drop = false;
    const ctx = await browser.newContext({ serviceWorkers: 'allow', viewport: { width: 420, height: 820 } });
    await ctx.addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: P }]);
    const page = await ctx.newPage(); const fails = [];
    page.on('requestfailed', (r) => { if (drop) fails.push('fail ' + new URL(r.url()).pathname + ' ' + (r.failure() || {}).errorText); });
    page.on('response', (r) => { if (drop && r.status() !== 200) fails.push(r.status() + ' ' + new URL(r.url()).pathname + (r.fromServiceWorker() ? ' (service worker)' : '')); });
    await page.goto(P + '/app/', { waitUntil: 'commit' }); await page.waitForSelector('#nav [data-id=home]', { state: 'attached', timeout: 30000 });
    await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(3000);
    target = B;   // new release live
    await page.evaluate(() => window.U.checkUpdate(true)); await page.waitForSelector('#updbar:not([hidden]) [data-act=applyupdate]', { timeout: 20000 });
    drop = true;   // the line starts dropping requests as the founder taps
    await page.click('[data-act=applyupdate]');
    let last = {}; for (let i = 0; i < 24; i++) { await page.waitForTimeout(3000); last = await styledNow(page); if (last.styled && last.nav && last.v === '1.9.34') break; }
    drop = false;
    if (process.env.UNS_HEAL && !(last.styled && last.nav)) {   // the release before this one wipes the phone's files before it reloads, so a drop can break that one load. The next open must heal it.
      await page.reload({ waitUntil: 'commit' }); for (let i = 0; i < 10; i++) { await page.waitForTimeout(3000); last = await styledNow(page); if (last.styled && last.nav) break; }
    }
    console.log('  trial ' + trial + ' problems: ' + (fails.join(', ') || 'none') + ' | controller: ' + await page.evaluate(() => navigator.serviceWorker.controller && navigator.serviceWorker.controller.state).catch(() => '?'));
    ok('trial ' + trial + ': after Update now the page is whole, styled with its screens (' + JSON.stringify(last) + ')', last.styled && last.nav);   // a dropped line may leave the old version running: fine, as long as it is whole
    await ctx.close();
  }
} finally { await browser.close(); proxy.close(); spawnSync('taskkill', ['/pid', String(oldSrv.pid), '/T', '/F'], { stdio: 'ignore' }); try { fs.rmSync(OLDSTATE, { recursive: true, force: true }); } catch { /* temp */ } }
done('upgrade-update-button');
