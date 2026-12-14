// A phone that holds the old release (1.9.32 service worker) opens the app after the new release went live.
// Real Chrome, a real old Worker and the real new Worker behind one address, slow line. The page must keep its styling and screens.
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
let target = 'http://localhost:' + OLDPORT;
const proxy = http.createServer((q, r) => {
  const u = new URL(target); const h = { ...q.headers, host: u.host };
  setTimeout(() => {
    const p = http.request({ host: u.hostname, port: u.port, path: q.url, method: q.method, headers: h }, (s) => { r.writeHead(s.statusCode, s.headers); s.pipe(r); });
    p.on('error', () => { r.writeHead(502); r.end(); }); q.pipe(p);
  }, 150 + Math.random() * 450);   // a slow mobile line
}).listen(PROXY);
const P = 'http://localhost:' + PROXY;
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const ctx = await browser.newContext({ serviceWorkers: 'allow', viewport: { width: 420, height: 820 } });
await ctx.addCookies([{ name: cookie.slice(0, eq), value: cookie.slice(eq + 1), url: P }]);
const page = await ctx.newPage(); const errs = [], bad = [];
page.on('pageerror', (e) => errs.push(String(e.message)));
page.on('response', (r) => { const u = new URL(r.url()); if (/\.(css|js)$/.test(u.pathname) && (r.status() !== 200 || !/css|javascript/.test(r.headers()['content-type'] || ''))) bad.push(r.status() + ' ' + u.pathname + ' ' + r.headers()['content-type']); });
const state = () => page.evaluate(() => ({
  styled: getComputedStyle(document.body).fontFamily.indexOf('Inter') >= 0,
  sheets: [...document.styleSheets].map((s) => { try { return s.cssRules.length; } catch (e) { return -1; } }),
  nav: !!document.querySelector('#nav [data-id=home]'), v: window.UNS_V, sw: navigator.serviceWorker.controller ? 'controlled' : 'none' }));
const look = async (name) => { await page.waitForTimeout(6000); const s = await state().catch((e) => ({ err: String(e) })); console.log(name, JSON.stringify(s)); ok(name + ': styled and screens loaded', s.styled && s.nav && !(s.sheets || []).includes(0), JSON.stringify(s)); };
try {
  await page.goto(P + '/app/', { waitUntil: 'commit' }); await look('old release first open');
  await page.evaluate(() => navigator.serviceWorker.ready); await page.reload({ waitUntil: 'commit' }); await look('old release, second open');
  const swOld = await page.evaluate(() => fetch('/app/sw.js').then((r) => r.text())); ok('phase 1 is the old service worker', /uns-shell-1\.9\.32/.test(swOld) && !/FILES_CACHE/.test(swOld));
  target = B;   // the new release goes live
  await page.reload({ waitUntil: 'commit' }); await look('new release, first open');
  await page.reload({ waitUntil: 'commit' }); await look('new release, second open');
  await page.goto(P + '/app/', { waitUntil: 'commit' }); await look('new release, third open');
  const p2 = await ctx.newPage(); p2.on('pageerror', (e) => errs.push(String(e.message))); await p2.goto(P + '/app/', { waitUntil: 'commit' }); await p2.waitForTimeout(8000);
  const s2 = await p2.evaluate(() => ({ styled: getComputedStyle(document.body).fontFamily.indexOf('Inter') >= 0, nav: !!document.querySelector('#nav [data-id=home]') })); ok('a new tab is styled too', s2.styled && s2.nav, JSON.stringify(s2));
  ok('no stylesheet or script answered with a wrong status or type', bad.length === 0, bad.join(' | '));
  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally { await browser.close(); proxy.close(); spawnSync('taskkill', ['/pid', String(oldSrv.pid), '/T', '/F'], { stdio: 'ignore' }); try { fs.rmSync(OLDSTATE, { recursive: true, force: true }); } catch { /* temp */ } }
done('upgrade-style');
