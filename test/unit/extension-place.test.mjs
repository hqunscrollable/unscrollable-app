// 1.9.36: the Save to UNS and Inspiration buttons must never sit on top of a post's text (Ali's phone-sized feed, 14 Dec).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('../../extension/content.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../extension/content.css', import.meta.url), 'utf8');
test('the fallback puts the buttons on their own line, not in the corner over the text', () => {
  const fn = js.slice(js.indexOf('function place('), js.indexOf('/* ---- 1.9.27'));
  assert.ok(!/position === 'static'/.test(fn), 'no absolute corner placement any more');
  assert.ok(/classList\.add\('inline'\); el\.appendChild\(box\)/.test(fn));
});
test('the Like and Repost buttons are also found by their aria-label when the row has icons only', () => {
  assert.ok(/getAttribute\('aria-label'\)/.test(js));
});
test('the inline class is a static line', () => {
  assert.ok(/\.uns-save\.inline \{ position: static/.test(css));
});
