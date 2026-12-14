// node docs/web-store/creatives/render.mjs : makes the Chrome Web Store images in ../screenshots from the HTML here (UNS fonts, grounds and mark).
import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { dirname, join } from 'node:path'; import { mkdirSync } from 'node:fs';
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '..', 'screenshots'); mkdirSync(out, { recursive: true });
const chromium = createRequire('D:/Projects/brand/tools/render/package.json')('playwright-core').chromium;
const b = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
for (const [f, w, h, name] of [['1-settings', 1280, 800, '1-settings-1280x800'], ['2-buttons', 1280, 800, '2-buttons-1280x800'], ['3-privacy', 1280, 800, '3-privacy-1280x800'], ['promo-440x280', 440, 280, 'promo-tile-440x280']]) {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(pathToFileURL(join(here, f + '.html')).href); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  await p.screenshot({ path: join(out, name + '.png') }); await p.close(); console.log(name);
}
await b.close();
