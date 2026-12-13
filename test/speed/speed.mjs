// Speed test for slow connections. Run: node test/speed/speed.mjs [bad|awful]
// Serves public/ from a tiny local server that behaves like a slow phone connection (limited speed, delay per request, gzip),
// then drives real Chrome with the real service worker (public/app/sw.js) and counts the bytes the phone would download.
// Nothing here touches the live site, your database or any login. No downloads, no network beyond localhost.
//
// What it measures (the app files only, not your data, which needs a signed-in session):
//   1. first open: bytes and seconds until the app files are saved on the phone
//   2. repeat open: bytes and seconds when nothing changed
//   3. open after a release: bytes and seconds when the version changed (V in sw.js)
// Targets below are PROPOSALS for the restructure (docs/SLOW_NETWORK_PLAN.md). Today's numbers are the baseline, expect FAIL.
import http from 'node:http';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(here, '..', '..', 'public');
const PROFILES = { bad: { kbps: 50, latency: 400 }, awful: { kbps: 13, latency: 800 } };
const profName = process.argv[2] || 'bad';
const P = PROFILES[profName];
if (!P) { console.log('Use: node test/speed/speed.mjs [bad|awful]'); process.exit(2); }
const TARGETS = { firstKB: 90, repeatKB: 5, releaseKB: 25, repeatSec: 3 };   // proposals

const req = createRequire('D:/Projects/brand/tools/render/package.json');   // playwright-core lives with the brand render tools
const { chromium } = req('playwright-core');
const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
if (!chrome) { console.log('FAIL: Chrome not found'); process.exit(2); }

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
let bytes = 0, count = 0, released = '';
const server = http.createServer((q, res) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/__stats') { res.end(JSON.stringify({ bytes, count })); if (u.searchParams.get('reset')) { bytes = 0; count = 0; } return; }
  let rel = u.pathname === '/app/' || u.pathname === '/app' ? '/app/index.html' : u.pathname;
  const file = path.join(pub, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(pub) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; res.end('no'); return; }
  if (process.env.SPEED_LOG) console.log('  req', rel, q.headers['sec-fetch-dest'] || '');
  let body = fs.readFileSync(file);
  // ?v=b pretends a release where the release notes changed; ?v=c is the worst case: the biggest first-batch file (live.js) changed too.
  // The changed bytes are served, and their hashes are rewritten inside sw.js, the way scripts/build-assets.mjs would.
  const CHANGED = { b: ['releases.js'], c: ['releases.js', 'live.js'] };
  const touched = (name) => released && (CHANGED[released] || []).includes(name);
  const bump = (name, buf) => touched(name) ? Buffer.concat([buf, Buffer.from('\n// release ' + released + '\n')]) : buf;
  const m = /^\/app\/js\/([\w.]+\.js)$/.exec(rel); if (m) body = bump(m[1], body);
  if (rel === '/app/sw.js') {
    let t = String(body).replace(/var V = '[^']*'/, "var V = 'uns-shell-" + (u.searchParams.get('v') || 'x') + "'");
    const v = u.searchParams.get('v');
    for (const name of CHANGED[v] || []) {
      const nb = Buffer.concat([fs.readFileSync(path.join(pub, 'app', 'js', name)), Buffer.from('\n// release ' + v + '\n')]);
      t = t.replace(new RegExp("('/app/js/" + name.replace('.', '\\.') + "': ')[0-9a-f]+"), '$1' + createHash('sha256').update(nb).digest('hex').slice(0, 8));
    }
    body = Buffer.from(t);
  }
  const ext = path.extname(file), gz = /gzip/.test(q.headers['accept-encoding'] || '') && /\.(js|css|html|svg|json|webmanifest)$/.test(ext);
  if (gz) body = zlib.gzipSync(body);
  const h = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-cache', 'content-length': body.length };
  if (gz) h['content-encoding'] = 'gzip';
  res.writeHead(200, h);
  bytes += body.length; count++;
  setTimeout(() => {   // the slow phone: wait one round trip, then drip the bytes out at the profile speed
    const chunk = Math.max(256, Math.floor(P.kbps * 1024 / 20)); let i = 0;
    (function drip() { if (i >= body.length) return res.end(); res.write(body.subarray(i, i + chunk)); i += chunk; setTimeout(drip, 50); })();
  }, P.latency);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + server.address().port;
const stats = async (reset) => (await fetch(BASE + '/__stats' + (reset ? '?reset=1' : ''))).json();

const swSrc = fs.readFileSync(path.join(pub, 'app', 'sw.js'), 'utf8');
const coreBlock = (swSrc.match(/var CORE = \[([\s\S]*?)\];/) || [, ''])[1];   // the files the app downloads when it installs
const SHELL = [...coreBlock.matchAll(/'(\/app\/[^']+)'/g)].map((m) => m[1]);

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const ctx = await browser.newContext();   // fresh phone: nothing saved
const page = await ctx.newPage();
const secs = (t0) => +((Date.now() - t0) / 1000).toFixed(1);
const register = (v) => page.evaluate(async (v) => {
  const reg = await navigator.serviceWorker.register('/app/sw.js?v=' + v, { scope: '/app/' });
  const sw = reg.installing || reg.waiting || reg.active;
  await new Promise((res) => { if (sw.state === 'activated') return res(); sw.addEventListener('statechange', () => { if (sw.state === 'activated') res(); }); });
}, v);
const results = [];
try {
  await page.goto(BASE + '/app/favicon.svg');   // any page on the origin, only to get a document

  // 1. first open
  await stats(true); let t0 = Date.now();
  await register('a');
  let s = await stats(true);
  results.push({ name: 'First open: app files saved', kb: Math.round(s.bytes / 1024), sec: secs(t0), target: TARGETS.firstKB, files: s.count });

  // 2. repeat open: the page asks for every app file the way boot.js does, then we wait for background refreshes to settle
  await page.reload(); await stats(true); t0 = Date.now();
  await page.evaluate(async (list) => { await Promise.all(list.map((u) => fetch(u))); }, SHELL);
  const ready = secs(t0);
  await new Promise((r) => setTimeout(r, Math.min(30000, 5000 + (SHELL.length * 6000) / Math.max(1, P.kbps / 10))));   // let background refreshes finish
  s = await stats(true);
  results.push({ name: 'Repeat open: nothing changed', kb: Math.round(s.bytes / 1024), sec: ready, target: TARGETS.repeatKB, files: s.count, secTarget: TARGETS.repeatSec });

  // 3. open after a release (version in sw.js changes)
  t0 = Date.now(); await stats(true);
  released = 'b';
  await register('b');
  s = await stats(true);
  results.push({ name: 'Open after a release: version changed', kb: Math.round(s.bytes / 1024), sec: secs(t0), target: TARGETS.releaseKB, files: s.count });

  // 4. info only: a release that also changes live.js, the biggest file the app needs to open
  t0 = Date.now(); await stats(true); released = 'c';
  await register('c');
  s = await stats(true);
  results.push({ name: 'Worst case: live.js changed too', kb: Math.round(s.bytes / 1024), sec: secs(t0), target: 9999, files: s.count, info: true });
} finally { await browser.close(); server.close(); }

console.log('\nSpeed test, profile "' + profName + '": ' + P.kbps + ' KB/s, ' + P.latency + ' ms per request. App files: ' + SHELL.length + '.');
let fail = false;
for (const r of results) {
  const okKB = r.kb <= r.target, okSec = r.secTarget ? r.sec <= r.secTarget : true, ok = okKB && okSec; if (!ok) fail = true;
  console.log((r.info ? 'INFO ' : ok ? 'PASS ' : 'FAIL ') + r.name.padEnd(42) + String(r.kb).padStart(5) + ' KB (target ' + (r.info ? 'none' : r.target) + ')  ' + String(r.sec).padStart(5) + ' s' + (r.secTarget ? ' (target ' + r.secTarget + ')' : '') + '  ' + r.files + ' requests');
}
console.log(fail ? '\nFAIL: above the proposed targets.' : '\nPASS');
process.exit(fail ? 1 : 0);
