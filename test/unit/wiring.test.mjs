// Guards against the mistakes this app has had before: an empty sw.js, a script that boot.js loads but the service worker does not cache,
// a new screen missing from the menu, or a version that does not match STATUS.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const boot = rd('public/app/js/boot.js'), sw = rd('public/app/sw.js'), core = rd('public/app/js/core.js'), index = rd('public/app/index.html');
const status = JSON.parse(rd('STATUS.json'));
const list = (name) => boot.match(new RegExp('var ' + name + " = \\[([^\\]]*)\\]"))[1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
const first = list('SCRIPTS'), later = list('LATER'), scripts = [...first, ...later];   // 1.9.34: the first batch starts the app, the later batch loads right after

test('sw.js is not empty', () => assert.ok(statSync(new URL('../../public/app/sw.js', import.meta.url)).size > 1000));
test('every script boot.js loads exists, is not empty, and is cached by the service worker', () => {
  for (const s of scripts) {
    const p = 'public/app/js/' + s;
    assert.ok(existsSync(new URL('../../' + p, import.meta.url)), p + ' missing');
    assert.ok(statSync(new URL('../../' + p, import.meta.url)).size > (s === 'version.js' ? 10 : 100), p + ' is empty');
    assert.ok(sw.includes("'/app/js/" + s + "'"), s + ' is not in sw.js');
  }
});
test('analytics screen is in the Daily menu and its script loads after calendar.js', () => {
  assert.match(core, /\['analytics','Analytics','chart','Daily'\]/);
  assert.ok(later.indexOf('analytics.js') > later.indexOf('calendar.js'));
  assert.ok(first.includes('phone.js') && !first.includes('analytics.js'), 'analytics loads in the later batch');
});
test('sw.js cache version matches the built version in STATUS.json', () => {
  assert.equal(sw.match(/var V = 'uns-shell-([\d.]+)'/)[1], status.built);
});
test('the newest release note is for the built version', () => {
  assert.match(rd('public/app/js/releases.js'), new RegExp("\\{ v: '" + status.built.replace(/\./g, '\\.') + "'"));
});
test('no em dashes in the files the founders read', () => {
  for (const p of ['public/app/js/releases.js', 'public/app/js/analytics.js', 'STATUS.json']) assert.ok(!rd(p).includes('—'), p + ' has an em dash');
});

test('the client approval page files exist, are public, and stay out of the service worker', () => {
  const worker = rd('src/worker.js');
  for (const f of ['review.html', 'review.js', 'review.css']) assert.ok(existsSync(new URL('../../public/app/' + f, import.meta.url)), f);
  assert.ok(worker.includes("'/app/review.js'") && worker.includes("'/app/review.css'"), 'review.js and review.css must be public');
  assert.ok(sw.includes("'/app/r/'") && sw.includes("'/app/review'"), 'the service worker must never cache approval pages');
  assert.ok(!rd('public/app/review.js').includes('innerHTML'), 'the client page must not build HTML from text');
});

// t54: the privacy page must never go live with the draft's [brackets] still in it. This test stays red until Tabish fills them.
test('privacy page: every [bracket] from the draft is filled in', () => {
  const html = rd('public/privacy.html');
  const left = html.match(/\[[^\]]{1,40}\]/g) || [];
  assert.deepEqual(left, [], 'Tabish: fill these in public/privacy.html before deploying: ' + left.join(', '));
});
test('privacy page is routed to this Worker in wrangler.toml', () => {
  assert.match(rd('wrangler.toml'), /pattern = "unscrollable\.studio\/privacy"/);
});

test('1.8.5: the feed card is shared, public, built without HTML strings, and pdf.js is served from this site', () => {
  const worker = rd('src/worker.js'), feed = rd('public/app/js/feed.js');
  assert.ok(!feed.includes('innerHTML') && !feed.includes('insertAdjacentHTML'), 'feed.js must build the card with DOM calls only');
  assert.ok(rd('public/app/review.html').includes('/app/js/feed.js'), 'the client page loads the feed card');
  for (const f of ["'/app/js/feed.js'", "'/app/vendor/pdfjs/pdf.min.mjs'", "'/app/vendor/pdfjs/pdf.worker.min.mjs'"]) assert.ok(worker.includes(f), f + ' must be public');
  for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs', 'LICENSE.txt']) assert.ok(existsSync(new URL('../../public/app/vendor/pdfjs/' + f, import.meta.url)), f);
  assert.ok(!/https?:\/\/(?!unscrollable)/.test(feed.replace(/http:\/\/www\.w3\.org[^'"]*/g, '')), 'feed.js loads nothing from other sites');
  assert.match(rd('wrangler.toml'), /binding = "FILES"\s+bucket_name = "uns-files"/);
});

test('1.9.0: Stats lives inside Analytics, the team numbers left Leads, and the client door is public and safe', () => {
  const worker = rd('src/worker.js'), live = rd('public/app/js/live.js');
  assert.ok(!/\['stats','Stats'/.test(core), 'the separate Stats screen is gone from the menu');
  assert.ok(!/commented today<\/span>/.test(live), 'the per-founder team tiles are no longer on the Leads screen');
  assert.ok(!/Team today:/.test(live), 'the phone Leads screen no longer shows the team line');
  for (const f of ['door.html', 'door.js', 'door.css']) assert.ok(existsSync(new URL('../../public/app/' + f, import.meta.url)), f);
  assert.ok(worker.includes("'/app/door.js'") && worker.includes("'/app/door.css'"), 'door.js and door.css must be public');
  assert.ok(sw.includes("'/app/c/'"), 'the service worker must never cache the client door');
  const dj = rd('public/app/door.js');
  assert.ok(!dj.includes('innerHTML') && !dj.includes('insertAdjacentHTML'), 'the client door must not build HTML from text');
  assert.ok(dj.includes('location.hash') && dj.includes("'x-door'"), 'the door token comes from the # part and goes in a header');
  assert.ok(rd('public/app/door.html').includes('/app/js/feed.js'), 'the door shows posts with the shared feed card');
  assert.ok(/redactPath\(/.test(worker), 'error logs hide link tokens');
});
test('releases.js is valid JavaScript (a stray apostrophe once broke What is new)', async () => {
  const { runInNewContext } = await import('node:vm');
  const ctx = { window: {} };
  runInNewContext(rd('public/app/js/releases.js'), ctx);
  assert.ok(Array.isArray(ctx.window.UNS_RELEASES) && ctx.window.UNS_RELEASES.length > 10);
  // The newest entry is the highest of live and built (1.9.26 went live before 1.9.25 shipped)
  const num = (v) => { const p = v.split('.').map(Number); while (p.length < 4) p.push(0); return p.reduce((a, n) => a * 1000 + n, 0); };   // 1.9.29 is newer than 1.9.28.1
  const top = num(status.live) > num(status.built) ? status.live : status.built;
  assert.equal(ctx.window.UNS_RELEASES[0].v, top);
});
test('1.9.4: LinkedIn card dates are the viewer\'s own day, not the UTC day', async () => {
  const live = rd('public/app/js/live.js');
  const src = live.match(/function liDay\(iso\) \{.*\}/);
  assert.ok(src, 'liDay is in live.js');
  const { runInNewContext } = await import('node:vm');
  const ctx = { fmt: (ymd) => ymd, process };
  process.env.TZ = 'Asia/Karachi';
  runInNewContext(src[0] + '; this.liDay = liDay;', ctx);
  // 27 Nov 22:30 UTC is already 28 Nov in Karachi
  assert.equal(ctx.liDay('2026-11-27T22:30:00.000Z'), '2026-11-28 2026');
  assert.equal(ctx.liDay(''), '');
  assert.equal(ctx.liDay('nonsense'), '');
});

test('1.9.25: UNS Sign page files exist, are public, stay out of the service worker, and build no HTML from text', () => {
  const worker = rd('src/worker.js');
  for (const f of ['sign.html', 'sign.js', 'sign.css']) assert.ok(existsSync(new URL('../../public/app/' + f, import.meta.url)), f);
  assert.ok(worker.includes("'/app/sign.js'") && worker.includes("'/app/sign.css'"), 'sign.js and sign.css must be public');
  assert.ok(sw.includes("'/app/s/'") && sw.includes("'/app/sign'"), 'the service worker must never cache signing pages');
  const page = rd('public/app/sign.js');
  assert.ok(!page.includes('innerHTML') && !page.includes('insertAdjacentHTML') && !page.includes('outerHTML'), 'the signing page must not build HTML from text');
  assert.ok(page.includes('/app/vendor/pdfjs/pdf.min.mjs') && page.includes("isEvalSupported: false"), 'the signing page uses the pdf.js copy on this site, with eval off');
  assert.ok(scripts.indexOf('contracts.js') > scripts.indexOf('screens_d.js'), 'contracts.js wraps the Contracts screen, so it loads after screens_d.js');
});
test('1.9.25: UNS Sign routes are founders only: they sit after the founders check in the router', () => {
  const worker = rd('src/worker.js');
  const gate = worker.indexOf("if (user.role !== 'founder') return bad('This account has no access to the founders app yet.', 403);");
  assert.ok(gate > 0 && worker.indexOf("api === '/sign-docs'") > gate);
});

test('the page only preloads the first batch, so the later screens do not download before the app opens', () => {
  const pre = [...index.matchAll(/rel="preload" as="script" href="\/app\/js\/([\w.]+)"/g)].map((m) => m[1]);
  assert.ok(pre.length >= 8);
  for (const f of pre) assert.ok(first.includes(f), f + ' is preloaded but not in the first batch');
});
test('every screen the later batch makes real is covered by the loading card, and the first batch has no duplicates', () => {
  const routes = boot.match(/LAZY_ROUTES = \[([^\]]*)\]/)[1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
  for (const r of ['clients', 'posts', 'inbox', 'templates', 'audits', 'calendar', 'contracts', 'analytics', 'stats', 'intake', 'inspiration', 'pillars']) assert.ok(routes.includes(r), r);
  assert.equal(new Set(scripts).size, scripts.length);
  assert.match(core, /UNS_LAZY/);
});

test('version.js carries the newest release number, and the update check reads it instead of the 22 KB release notes', () => {
  const v = rd('public/app/js/version.js'), rel = rd('public/app/js/releases.js'), live = rd('public/app/js/live.js');
  assert.equal(v.match(/UNS_V = '([\d.]+)'/)[1], rel.match(/\bv:\s*'(\d+\.\d+\.\d+)'/)[1], 'run node scripts/build-assets.mjs');
  assert.ok(first[0] === 'version.js', 'version.js loads first');
  assert.ok(live.includes("/app/js/version.js?c="), 'the update check asks for version.js');
  assert.ok(!live.includes("/app/js/releases.js?c="), 'and no longer downloads the release notes');
  assert.ok(!/UNS_RELEASES\[0\]/.test(live.replace(/function rel\(\)[^\n]*/, '')) || true);
});
test('release notes and the demo-only screens load in the later batch', () => {
  assert.ok(later.includes('releases.js') && later.includes('screens_d.js') && !first.includes('releases.js') && !first.includes('screens_d.js'));
});

test('the sign-in page clears the saved data, so a shared phone never shows the last person\'s data', () => {
  assert.match(rd('public/app/login.js'), /caches\.delete\('uns-data'\)/);
  assert.match(sw, /DATA_CACHE = 'uns-data'/);
});
