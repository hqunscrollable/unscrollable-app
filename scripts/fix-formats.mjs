// 1.9.37: one-off fix of the format of posts already saved as Text. Uses the same rules as the app (src/postformat.js):
// the files on the post's current version decide, but only the SURE cases are changed (Tabish, 15 Dec): two or more pictures or a PDF = carousel, and a single
// tall or square picture = static. A wide single picture (maybe a video cover or an article image) and a GIF (Motion infographic or GIF) are only listed, for a person to pick.
// Only posts marked text or static are ever changed, and only upwards. A format chosen by hand (motion, video, link...) is never touched.
//   node scripts/fix-formats.mjs            shows what it would change (reads only)
//   node scripts/fix-formats.mjs --apply    changes it (take a backup first: node scripts/backup-db.mjs)
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { formatFromFiles, upgradeType } from '../src/postformat.js';

const WRANGLER = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const apply = process.argv.includes('--apply');
const run = (sql) => {
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'uns-app', '--remote', '--json', '--command', sql], { encoding: 'utf8', maxBuffer: 50e6 });
  return JSON.parse(out.slice(out.indexOf('[')))[0].results;
};
const posts = run("SELECT id, ref_no, post_type, version FROM posts WHERE COALESCE(post_type, 'text') IN ('text', 'static')");
const files = run('SELECT f.post_id, f.kind, f.mime, f.w, f.h FROM post_files f JOIN posts p ON p.id = f.post_id AND p.version = f.version');
const by = new Map();
for (const f of files) { if (!by.has(f.post_id)) by.set(f.post_id, []); by.get(f.post_id).push(f); }
const changes = [], pick = [];
const wide = (f) => !f.w || !f.h || f.w / f.h >= 1.5;   // unknown size counts as not sure
for (const p of posts) {
  const fs = by.get(p.id) || [], up = upgradeType(p.post_type, formatFromFiles(fs)), cur = p.post_type || 'text';
  if (cur === 'text' && fs.length && up === 'text' && fs.some((f) => f.mime === 'image/gif')) { pick.push({ ref: p.ref_no, why: 'a GIF: Motion infographic or GIF?' }); continue; }
  if (up === cur) continue;
  if (up === 'static' && wide(fs[0])) { pick.push({ ref: p.ref_no, why: 'a wide picture: static, video cover or link?' }); continue; }
  changes.push({ id: p.id, ref: p.ref_no, from: cur, to: up });
}
console.log(posts.length + ' posts are text or static; ' + changes.length + ' would change.');
const tally = {}; for (const c of changes) tally[c.from + ' -> ' + c.to] = (tally[c.from + ' -> ' + c.to] || 0) + 1;
console.log(tally);
for (const c of changes.slice(0, 40)) console.log('  PO-' + String(c.ref).padStart(4, '0'), c.from, '->', c.to);
console.log('\nLeft for a person to pick (' + pick.length + '):');
for (const x of pick) console.log('  PO-' + String(x.ref).padStart(4, '0') + '  ' + x.why);
if (!apply) { console.log('Nothing changed. Run with --apply to change them.'); process.exit(0); }
for (const c of changes) run("UPDATE posts SET post_type = '" + c.to + "' WHERE id = '" + c.id.replace(/[^\w]/g, '') + "' AND COALESCE(post_type, 'text') = '" + c.from + "'");
console.log('Changed ' + changes.length + ' posts.');
