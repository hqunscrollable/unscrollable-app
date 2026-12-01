// npm test: unit tests, then integration tests against a throw-away local server.
// Nothing here touches the live site or your real local data: the database lives in a temp folder.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { FAKE_CLIENT_ID, FAKE_CLIENT_SECRET } from './fake-linkedin.mjs';
import { FAKE_G_ID, FAKE_G_SECRET } from './fake-google.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const node = process.execPath, wr = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const PORT = process.env.UNS_TEST_PORT || '8791', BASE = 'http://localhost:' + PORT, PW = 'test-pass-123456';
let failed = false;
// node test/run.mjs linkedin: run only the integration files whose name has that word (npm test runs them all).
const ONLY = process.argv[2] || '';
// 1.9.3: a fake LinkedIn on its own port, so npm test never calls the real LinkedIn.
const LI_PORT = process.env.UNS_TEST_LI_PORT || '8796', LI = 'http://127.0.0.1:' + LI_PORT;
// 1.9.15: a fake Google on its own port.
const G_PORT = process.env.UNS_TEST_G_PORT || '8798', GG = 'http://127.0.0.1:' + G_PORT;
// site 1.0.0: the launch page Worker (site/wrangler.toml) runs as a second server with its own throw-away database.
const SITE_PORT = process.env.UNS_TEST_SITE_PORT || '8797', SITE = 'http://localhost:' + SITE_PORT;

// 1. unit tests (pure logic, no server)
const unitFiles = readdirSync(join(root, 'test', 'unit')).filter(f => f.endsWith('.mjs')).map(f => join('test', 'unit', f));
console.log('== unit tests ==');
if (spawnSync(node, ['--test', ...unitFiles], { cwd: root, stdio: 'inherit' }).status !== 0) failed = true;

// 2. integration tests against a fresh local database
const state = mkdtempSync(join(tmpdir(), 'uns-test-')), siteState = mkdtempSync(join(tmpdir(), 'uns-site-test-'));
const run = (args, opts = {}) => spawnSync(node, [wr, ...args], { cwd: root, encoding: 'utf8', ...opts });
let server, fake, fakeG, site;
try {
  let r = run(['d1', 'migrations', 'apply', 'uns-app', '--local', '--persist-to', state]);
  if (r.status !== 0) throw new Error('migrations failed\n' + r.stdout + r.stderr);
  const users = [['tabish', 'Tabish', '--dev'], ['ali', 'Ali Hamza'], ['mehak', 'Mehak Nisar'], ['lockme', 'Lock Me'], ['contractor1', 'Contractor One']];
  let sql = '';
  for (const [l, n, f] of users) {
    const c = spawnSync(node, ['scripts/create-user.mjs', l, n, ...(f ? [f] : [])], { cwd: root, encoding: 'utf8', env: { ...process.env, UNS_PASSWORD: PW } });
    if (c.status !== 0) throw new Error('create-user failed: ' + c.stderr);
    sql += c.stdout;
  }
  sql += "UPDATE users SET role='contractor' WHERE login_id='contractor1';\n";
  const f = join(state, 'users.sql'); writeFileSync(f, sql);
  r = run(['d1', 'execute', 'uns-app', '--local', '--persist-to', state, '--file', f]);
  if (r.status !== 0) throw new Error('seeding failed\n' + r.stdout + r.stderr);

  // Settings for the throw-away server only: a fresh random encryption key and the fake LinkedIn. Nothing real, nothing kept.
  const envFile = join(state, 'test.env');
  writeFileSync(envFile, [
    'TOTP_KEY=' + randomBytes(32).toString('base64'),
    'GOOGLE_CLIENT_ID=' + FAKE_G_ID, 'GOOGLE_CLIENT_SECRET=' + FAKE_G_SECRET, 'GOOGLE_AUTH_URL=' + GG + '/authorize', 'GOOGLE_TOKEN_URL=' + GG + '/token',
    'LINKEDIN_CLIENT_ID=' + FAKE_CLIENT_ID, 'LINKEDIN_CLIENT_SECRET=' + FAKE_CLIENT_SECRET,
    'LINKEDIN_AUTH_URL=' + LI + '/authorize', 'LINKEDIN_TOKEN_URL=' + LI + '/token',
    'LINKEDIN_USERINFO_URL=' + LI + '/userinfo', 'LINKEDIN_REVOKE_URL=' + LI + '/revoke', 'LINKEDIN_API_URL=' + LI + '/rest'
  ].join(String.fromCharCode(10)) + String.fromCharCode(10));
  // Its own process: the integration tests below run with spawnSync, which would freeze a server living in this process.
  fake = spawn(node, [join('test', 'fake-linkedin.mjs'), LI_PORT], { cwd: root, stdio: 'ignore' });
  let liUp = false;
  for (let i = 0; i < 30 && !liUp; i++) { try { liUp = (await fetch(LI + '/_last')).status === 200; } catch { await new Promise(r => setTimeout(r, 300)); } }
  if (!liUp) throw new Error('fake LinkedIn did not start');
  fakeG = spawn(node, [join('test', 'fake-google.mjs'), G_PORT], { cwd: root, stdio: 'ignore' });
  let gUp = false;
  for (let i = 0; i < 30 && !gUp; i++) { try { gUp = (await fetch(GG + '/_last')).status === 200; } catch { await new Promise(r => setTimeout(r, 300)); } }
  if (!gUp) throw new Error('fake Google did not start');
  server = spawn(node, [wr, 'dev', '--local', '--persist-to', state, '--port', PORT, '--env-file', envFile, '--infer-origin-from-routes=false', '--test-scheduled'], { cwd: root, stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 90 && !up; i++) { try { up = (await fetch(BASE + '/app/login.html')).status > 0; } catch { await new Promise(r => setTimeout(r, 1000)); } }
  if (!up) throw new Error('local server did not start');

  // The launch site server only starts when a launch-site test is going to run (it costs about 400 MB), so a small selection runs on a small computer.
  const files = readdirSync(join(root, 'test', 'integration')).filter(f => f.endsWith('.mjs')).filter(f => !ONLY || f.includes(ONLY)).sort();
  if (files.some(f => f.startsWith('launch'))) {
    r = run(['d1', 'migrations', 'apply', 'uns-app', '--local', '--persist-to', siteState, '-c', 'site/wrangler.toml']);
    if (r.status !== 0) throw new Error('site migrations failed: ' + r.stdout + r.stderr);
    site = spawn(node, [wr, 'dev', '-c', 'site/wrangler.toml', '--local', '--persist-to', siteState, '--port', SITE_PORT, '--infer-origin-from-routes=false'], { cwd: root, stdio: 'ignore' });
    let siteUp = false;
    for (let i = 0; i < 90 && !siteUp; i++) { try { siteUp = (await fetch(SITE + '/')).status > 0; } catch { await new Promise(r => setTimeout(r, 1000)); } }
    if (!siteUp) throw new Error('local launch site server did not start');
  }
  for (const file of files) {
    console.log('\n== integration: ' + file + ' ==');
    const p = spawnSync(node, [join('test', 'integration', file)], { cwd: root, stdio: 'inherit', env: { ...process.env, UNS_BASE: BASE, UNS_STATE: state, UNS_FAKE_LI: LI, UNS_FAKE_G: GG, UNS_SITE: SITE, UNS_SITE_STATE: siteState } });
    if (p.status !== 0) failed = true;
  }
} catch (e) {
  console.error(String(e.message || e)); failed = true;
} finally {
  if (server) { spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); try { server.kill(); } catch { /* gone */ } }
  if (site) { spawnSync('taskkill', ['/pid', String(site.pid), '/T', '/F'], { stdio: 'ignore' }); try { site.kill(); } catch { /* gone */ } }
  if (fakeG) { spawnSync('taskkill', ['/pid', String(fakeG.pid), '/T', '/F'], { stdio: 'ignore' }); try { fakeG.kill(); } catch { /* gone */ } }
  if (fake) { spawnSync('taskkill', ['/pid', String(fake.pid), '/T', '/F'], { stdio: 'ignore' }); try { fake.kill(); } catch { /* gone */ } }
  await new Promise(r => setTimeout(r, 1500));
  for (const d of [state, siteState]) { try { rmSync(d, { recursive: true, force: true }); } catch { /* temp folder, fine */ } }
}
console.log(failed ? '\nTESTS FAILED' : '\nALL TESTS PASSED');
process.exit(failed ? 1 : 0);
