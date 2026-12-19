// Slow-network plan, Stage 1: writes a content hash for every app file into the BUILD block of public/app/sw.js.
// The service worker keeps a file on the phone for as long as its hash stays the same, so a release only downloads what changed.
// Run: node scripts/build-assets.mjs          (writes sw.js when something changed; npm run deploy does this first)
//      node scripts/build-assets.mjs --check  (exits 1 when sw.js is stale, changes nothing)
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const BLOCK = /\/\* BUILD:START[\s\S]*?BUILD:END \*\//;
const ROOT_FILES = ['app.css', 'early.js', 'eye.js', 'favicon.svg', 'icon-180.png', 'icon-192.png', 'refresh.js'];
const CORE_BASE = ['/app/js/boot.js', '/app/app.css', '/app/eye.js', '/app/early.js', '/app/refresh.js'];   // the icon is not needed to open the app

/** 1.9.47.2: the hash ignores carriage returns, so every checkout (CRLF on the PC, LF elsewhere, mixed) gives the same sw.js. sw.js does the same on the phone. */
const h10 = (buf) => createHash('sha256').update(Buffer.from(buf).filter((b) => b !== 13)).digest('hex').slice(0, 8);

// version.js holds only the version number (a few bytes), taken from the newest release note, so the app can know its own
// version and check for a newer one without downloading the release notes. Returns the file text.
/** 1.9.47: text with the line endings of the file it replaces. The copy that goes live is the one on the PC (CRLF), and its hash is what sw.js must hold. */
export function sameEol(text, like) {
  const lf = String(text).replace(/\r\n/g, '\n');
  return typeof like === 'string' && like.includes('\r\n') ? lf.replace(/\n/g, '\r\n') : lf;
}
export function versionJs(releasesText) {
  const m = /\bv:\s*'(\d+\.\d+\.\d+)'/.exec(releasesText);
  if (!m) throw new Error('releases.js has no version');
  return "window.UNS_V = '" + m[1] + "';\n";
}

export function bootScripts(pub) {
  const m = readFileSync(join(pub, 'app', 'js', 'boot.js'), 'utf8').match(/SCRIPTS = \[([^\]]*)\]/);
  return m ? m[1].match(/'[^']+'/g).map((s) => s.slice(1, -1)) : [];
}

// pub = the public folder. Returns { files: { '/app/...': hash }, core: [paths downloaded when the app installs] }
export function computeManifest(pub, opts = {}) {
  const strict = opts.strict !== false;
  const files = {};
  const add = (urlPath, abs) => { if (existsSync(abs)) files[urlPath] = h10(readFileSync(abs)); else if (strict) throw new Error('missing app file ' + abs); };
  for (const f of ROOT_FILES) add('/app/' + f, join(pub, 'app', f));
  const jsDir = join(pub, 'app', 'js');
  for (const f of readdirSync(jsDir).filter((n) => n.endsWith('.js')).sort()) add('/app/js/' + f, join(jsDir, f));
  if (strict) for (const must of ['/app/js/boot.js', '/app/js/core.js', '/app/app.css']) if (!files[must]) throw new Error('missing ' + must);
  const scripts = opts.scripts || bootScripts(pub);
  const core = [...CORE_BASE, ...scripts.map((s) => '/app/js/' + s)].filter((p) => files[p]);
  const sorted = {}; for (const k of Object.keys(files).sort()) sorted[k] = files[k];
  return { files: sorted, core: [...new Set(core)] };
}

export function renderBlock(m) {
  const id = h10(JSON.stringify(m.files));
  return '/* BUILD:START (written by scripts/build-assets.mjs, do not edit by hand) */\n'
    + "var BUILD = '" + id + "';\n"
    + 'var FILES = {\n' + Object.entries(m.files).map(([p, h]) => "  '" + p + "': '" + h + "'").join(',\n') + '\n};\n'
    + 'var CORE = [\n' + m.core.map((p) => "  '" + p + "'").join(',\n') + '\n];\n'
    + '/* BUILD:END */';
}

export function applyToSw(sw, m) {
  if (!BLOCK.test(sw)) throw new Error('sw.js has no BUILD block');
  return sw.replace(BLOCK, () => renderBlock(m));
}

export function parseBlock(sw) {
  const b = sw.match(BLOCK); if (!b) return null;
  const text = b[0];
  const files = {};
  const fm = text.match(/var FILES = \{([\s\S]*?)\n\};/);
  if (fm) for (const m of fm[1].matchAll(/'([^']+)': '([0-9a-f]+)'/g)) files[m[1]] = m[2];
  const cm = text.match(/var CORE = \[([\s\S]*?)\n\];/);
  const core = cm ? [...cm[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
  return { files, core };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const pub = join(root, 'public'), swPath = join(pub, 'app', 'sw.js');
  const sw = readFileSync(swPath, 'utf8');
  const vp = join(pub, 'app', 'js', 'version.js'), vt = versionJs(readFileSync(join(pub, 'app', 'js', 'releases.js'), 'utf8'));
  const have = existsSync(vp) ? readFileSync(vp, 'utf8') : null, vOut = sameEol(vt, have);
  const vStale = have === null || have !== vOut;
  if (vStale && !process.argv.includes('--check')) { writeFileSync(vp, vOut); console.log('version.js written (' + vt.trim() + ').'); }
  const next = sameEol(applyToSw(sw, computeManifest(pub)), sw);
  if (process.argv.includes('--check')) {
    if (vStale || next !== sw) { console.error('sw.js hashes or version.js are stale. Run: node scripts/build-assets.mjs'); process.exit(1); }
    console.log('sw.js hashes are current.');
  } else if (next !== sw) {
    writeFileSync(swPath, next); console.log('sw.js hashes updated (' + Object.keys(parseBlock(next).files).length + ' files).');
  } else console.log('sw.js hashes already current.');
}
