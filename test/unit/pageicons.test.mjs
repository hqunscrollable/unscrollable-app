// Tabish's rule: never ship anything without icons. Every app page must carry a home screen icon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'app');
const pages = readdirSync(app).filter(f => f.endsWith('.html'));
const linkPages = ['door.html', 'review.html', 'sign.html', 'photo.html']; // opened from a private link

test('every app page has a tab icon and a home screen icon that exists', () => {
  assert.ok(pages.length >= 8);
  for (const f of pages) {
    const html = readFileSync(join(app, f), 'utf8');
    assert.match(html, /<link rel="icon"[^>]*href="\/app\//, f + ' tab icon');
    const m = /<link rel="apple-touch-icon"[^>]*href="\/app\/([\w-]+\.png)"/.exec(html);
    assert.ok(m, f + ' home screen icon');
    const png = readFileSync(join(app, m[1]));
    assert.equal(png.readUInt32BE(16), 180, f + ' icon is 180 wide');
  }
});

test('private link pages: Android icon and name, and no manifest that would drop the link after the #', () => {
  for (const f of linkPages) {
    const html = readFileSync(join(app, f), 'utf8');
    assert.match(html, /<link rel="icon" type="image\/png" sizes="192x192" href="\/app\/icon-192\.png">/, f + ' Android icon');
    assert.match(html, /<meta name="apple-mobile-web-app-title" content="Unscrollable">/, f + ' iPhone name');
    assert.match(html, /<meta name="application-name" content="Unscrollable">/, f + ' app name');
    assert.doesNotMatch(html, /rel="manifest"/, f + ' must not have a manifest');
  }
});
