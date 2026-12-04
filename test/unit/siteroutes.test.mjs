// site 1.1.2: the launch site answers every address on the domain except the app's own, so links with extras
// (?utm_source=..., /index.html) never fall through to the old parked page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const routes = (file) => [...readFileSync(new URL('../../' + file, import.meta.url), 'utf8').matchAll(/pattern = "([^"]+)"/g)].map((m) => m[1]);

test('the launch site takes the whole domain', () => {
  assert.deepEqual(routes('site/wrangler.toml'), ['unscrollable.studio/*']);
});

test('the app keeps its own, more exact routes, so they win over the site', () => {
  const app = routes('wrangler.toml');
  assert.ok(app.includes('unscrollable.studio/app*'));
  assert.ok(app.includes('unscrollable.studio/privacy'));
  for (const p of app) assert.notEqual(p, 'unscrollable.studio/*');
});
