// Slow-network plan, Stage 1: sw.js carries a hash for every app file, written by scripts/build-assets.mjs.
// If a file changes and the hashes are not rebuilt, phones would keep the old copy. This test is the guard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { computeManifest, applyToSw, parseBlock, versionJs, sameEol } from '../../scripts/build-assets.mjs';

const root = new URL('../../', import.meta.url);
const rd = (p) => readFileSync(new URL(p, root), 'utf8');
const pub = new URL('public/', root).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const sw = rd('public/app/sw.js'), boot = rd('public/app/js/boot.js'), index = rd('public/app/index.html');

test('sw.js has a BUILD block with a hash for every file', () => {
  const b = parseBlock(sw);
  assert.ok(b, 'BUILD block found');
  assert.ok(Object.keys(b.files).length >= 30);
  for (const [p, h] of Object.entries(b.files)) assert.match(h, /^[0-9a-f]{8}$/, p);
});
test('the hashes in sw.js match the files on disk (run: node scripts/build-assets.mjs)', () => {
  const want = computeManifest(pub), have = parseBlock(sw);
  assert.deepEqual(have.files, want.files, 'sw.js hashes are stale: run node scripts/build-assets.mjs');
  assert.deepEqual(have.core, want.core);
});
test('every script boot.js loads, and every file index.html preloads, is in the manifest', () => {
  const files = parseBlock(sw).files;
  for (const s of boot.match(/SCRIPTS = \[([^\]]*)\]/)[1].match(/'[^']+'/g).map((x) => x.slice(1, -1))) assert.ok(files['/app/js/' + s], s);
  for (const m of index.matchAll(/(?:href|src)="(\/app\/[^"]+\.(?:js|css))"/g)) assert.ok(files[m[1]] || /fonts/.test(m[1]), m[1] + ' is not in the manifest');
});
test('the core list is a subset of the files, and always has boot, core and the stylesheet', () => {
  const b = parseBlock(sw);
  for (const c of b.core) assert.ok(b.files[c], c);
  for (const must of ['/app/js/boot.js', '/app/js/core.js', '/app/app.css']) assert.ok(b.core.includes(must), must);
});
test('the manifest never lists sign-in, client or approval pages', () => {
  for (const p of Object.keys(parseBlock(sw).files)) assert.ok(!/login|forgot|reset|door|review|sign|\/c\/|\/r\/|\/s\//.test(p), p);
});
test('a changed file gets a new hash, an unchanged one keeps its hash', () => {
  const d = mkdtempSync(join(tmpdir(), 'uns-assets-'));
  try {
    mkdirSync(join(d, 'app', 'js'), { recursive: true });
    for (const f of ['boot.js', 'core.js', 'a.js']) writeFileSync(join(d, 'app', 'js', f), 'var x = "' + f + '";\n');
    writeFileSync(join(d, 'app', 'app.css'), 'a{}'); for (const f of ['eye.js', 'early.js']) writeFileSync(join(d, 'app', f), '//' + f);
    const m1 = computeManifest(d, { scripts: ['core.js', 'a.js'], strict: false });
    writeFileSync(join(d, 'app', 'js', 'a.js'), 'var x = "changed";\n');
    const m2 = computeManifest(d, { scripts: ['core.js', 'a.js'], strict: false });
    assert.notEqual(m1.files['/app/js/a.js'], m2.files['/app/js/a.js']);
    assert.equal(m1.files['/app/js/core.js'], m2.files['/app/js/core.js']);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('applying the manifest twice gives the same sw.js, and nothing outside the BUILD block changes', () => {
  const m = computeManifest(pub);
  const once = applyToSw(sw, m), twice = applyToSw(once, m);
  assert.equal(once, twice);
  assert.equal(once.replace(/\/\* BUILD:START[\s\S]*?BUILD:END \*\//, ''), sw.replace(/\/\* BUILD:START[\s\S]*?BUILD:END \*\//, ''));
});
test('npm run deploy rebuilds the hashes first', () => {
  const pkg = JSON.parse(rd('package.json'));
  assert.match(pkg.scripts.deploy, /build-assets\.mjs/);
  assert.ok(pkg.scripts.deploy.indexOf('build-assets') < pkg.scripts.deploy.indexOf('wrangler deploy'));
});
test('version.js is made from the newest release note, and a release note without a version is refused', () => {
  assert.equal(versionJs("window.UNS_RELEASES = [\n  { v: '2.0.1', date: 'x' },\n  { v: '2.0.0' }\n];"), "window.UNS_V = '2.0.1';\n");
  assert.throws(() => versionJs('nothing here'));
});
test('the install list stays small: only the first batch, the stylesheet and the page scripts', () => {
  const core = parseBlock(sw).core;
  assert.ok(!core.includes('/app/js/releases.js') && !core.includes('/app/js/delivery.js') && !core.includes('/app/icon-192.png'));
  assert.ok(core.includes('/app/js/version.js') && core.includes('/app/js/live.js'));
});

test('a file written by the build keeps the line endings the file on disk already has (the live copy is the CRLF one on the PC)', () => {
  assert.equal(sameEol('a\nb\n', 'x\r\ny\r\n'), 'a\r\nb\r\n');
  assert.equal(sameEol('a\r\nb\n', 'x\r\ny\r\n'), 'a\r\nb\r\n');   // no double conversion
  assert.equal(sameEol('a\r\nb\n', 'x\ny\n'), 'a\nb\n');
  assert.equal(sameEol('a\nb\n', null), 'a\nb\n');       // a file that is not there yet stays as it is
  assert.equal(sameEol('a\nb\n', ''), 'a\nb\n');
});

test('a file has the same hash whatever its line endings (LF, CRLF or mixed): every checkout of the project gives the same sw.js', () => {
  const hashes = [];
  for (const body of ['var a = 1;\nvar b = 2;\n', 'var a = 1;\r\nvar b = 2;\r\n', 'var a = 1;\r\nvar b = 2;\n']) {
    const d = mkdtempSync(join(tmpdir(), 'uns-eol-'));
    try {
      mkdirSync(join(d, 'app', 'js'), { recursive: true });
      for (const f of ['boot.js', 'core.js', 'a.js']) writeFileSync(join(d, 'app', 'js', f), body);
      writeFileSync(join(d, 'app', 'app.css'), 'a{}'); for (const f of ['eye.js', 'early.js']) writeFileSync(join(d, 'app', f), '//' + f);
      hashes.push(computeManifest(d, { scripts: ['core.js', 'a.js'], strict: false }).files['/app/js/a.js']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }
  assert.equal(new Set(hashes).size, 1, hashes.join(' '));
  const d2 = mkdtempSync(join(tmpdir(), 'uns-eol-'));
  try {
    mkdirSync(join(d2, 'app', 'js'), { recursive: true });
    for (const f of ['boot.js', 'core.js']) writeFileSync(join(d2, 'app', 'js', f), 'var a = 1;\nvar b = 3;\n');
    writeFileSync(join(d2, 'app', 'app.css'), 'a{}'); for (const f of ['eye.js', 'early.js']) writeFileSync(join(d2, 'app', f), '//' + f);
    assert.notEqual(computeManifest(d2, { scripts: ['core.js'], strict: false }).files['/app/js/core.js'], hashes[0], 'a real change still changes the hash');
  } finally { rmSync(d2, { recursive: true, force: true }); }
});
