// The Chrome Web Store build of the Save to UNS extension (docs/web-store). Private listing for the team.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const root = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
spawnSync(process.execPath, ['scripts/pack-extension.mjs', '--store'], { cwd: root });
const zip = readFileSync(root + 'docs/web-store/save-to-uns-store.zip');
function entries(buf) {   // stored entries only, which is how pack-extension writes them
  const out = {}; let o = 0;
  while (buf.readUInt32LE(o) === 0x04034b50) { const size = buf.readUInt32LE(o + 18), n = buf.readUInt16LE(o + 26), x = buf.readUInt16LE(o + 28), name = buf.toString('utf8', o + 30, o + 30 + n); out[name] = buf.subarray(o + 30 + n + x, o + 30 + n + x + size); o += 30 + n + x + size; }
  return out;
}
const E = entries(zip);

test('the store zip has manifest.json at the top, not inside a folder', () => {
  assert.ok(E['manifest.json'] && E['content.js'] && E['icons/icon-128.png']);
  assert.ok(Object.keys(E).every((n) => !n.includes('save-to-uns/')));
});
test('the store manifest has no localhost permission and nothing beyond LinkedIn, its images and our app', () => {
  const m = JSON.parse(E['manifest.json'].toString('utf8'));
  assert.deepEqual(m.host_permissions, ['https://www.linkedin.com/*', 'https://media.licdn.com/*', 'https://unscrollable.studio/*']);
  assert.deepEqual(m.permissions, ['storage']);
  assert.equal(m.version, JSON.parse(readFileSync(root + 'extension/manifest.json', 'utf8')).version);
});
test('the store build is the same code as the extension folder, apart from the manifest', () => {
  for (const f of ['content.js', 'extract.js', 'background.js', 'page.js', 'options.js']) assert.equal(E[f].toString('utf8'), readFileSync(root + 'extension/' + f, 'utf8').replace(/\r\n/g, '\n'), f);
});
test('the privacy page tells people what the extension reads and where it goes', () => {
  const p = readFileSync(root + 'public/privacy.html', 'utf8');
  assert.ok(/Save to UNS Chrome extension/.test(p) && /only to the Unscrollable app/.test(p) && /never posts, likes or comments/.test(p));
  assert.ok(!p.includes('—'));
});
test('the listing text keeps the summary within the store limit of 132 characters', () => {
  const l = readFileSync(root + 'docs/web-store/LISTING.md', 'utf8'), m = /\*\*Summary[^\n]*\n([^\n]+)/.exec(l);
  assert.ok(m && m[1].length <= 132, 'summary length ' + (m && m[1].length));
  assert.ok(!l.includes('—'));
});

test('the extension\'s own buttons and settings box follow the UNS rules: periwinkle, radius 10, no shadows or gradients, Plus Jakarta Sans headline', () => {
  const css = readFileSync(root + 'extension/content.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), opt = readFileSync(root + 'extension/options.html', 'utf8');
  for (const [n, t] of [['content.css', css], ['options.html', opt]]) {
    assert.ok(!/box-shadow|text-shadow|gradient|border-radius:\s*999px/i.test(t), n + ': no shadows, gradients or pills');
    assert.ok(/#4A5BD6/i.test(t) && !/#4f5bd5/i.test(t), n + ': the UNS periwinkle #4A5BD6');
  }
  assert.ok(/@font-face/.test(opt) && /plus-jakarta-sans-800\.woff2/.test(opt));
  assert.ok(E['fonts/plus-jakarta-sans-800.woff2'] && E['fonts/plus-jakarta-sans-800.woff2'].length > 5000, 'the headline font is in the store zip');
});
