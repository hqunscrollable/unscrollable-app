// Guards against the mistakes this app has had before: an empty sw.js, a script that boot.js loads but the service worker does not cache,
// a new screen missing from the menu, or a version that does not match STATUS.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

const rd = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const boot = rd('public/app/js/boot.js'), sw = rd('public/app/sw.js'), core = rd('public/app/js/core.js'), index = rd('public/app/index.html');
const status = JSON.parse(rd('STATUS.json'));
const scripts = [...boot.matchAll(/SCRIPTS = \[([^\]]*)\]/g)][0][1].match(/'[^']+'/g).map((s) => s.slice(1, -1));

test('sw.js is not empty', () => assert.ok(statSync(new URL('../../public/app/sw.js', import.meta.url)).size > 1000));
test('every script boot.js loads exists, is not empty, and is cached by the service worker', () => {
  for (const s of scripts) {
    const p = 'public/app/js/' + s;
    assert.ok(existsSync(new URL('../../' + p, import.meta.url)), p + ' missing');
    assert.ok(statSync(new URL('../../' + p, import.meta.url)).size > 100, p + ' is empty');
    assert.ok(sw.includes("'/app/js/" + s + "'"), s + ' is not in sw.js');
  }
});
test('analytics screen is in the Daily menu and its script loads after calendar.js', () => {
  assert.match(core, /\['analytics','Analytics','chart','Daily'\]/);
  assert.ok(scripts.indexOf('analytics.js') > scripts.indexOf('calendar.js'));
  assert.ok(scripts.indexOf('analytics.js') < scripts.indexOf('phone.js'));
  assert.ok(index.includes('/app/js/analytics.js'));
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
