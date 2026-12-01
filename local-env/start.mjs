// One command to build the whole local UNS environment, with fake LinkedIn, fake Google, a mail and Discord catcher, the launch site and seeded data.
//   node local-env/start.mjs            start (keeps data from last time)
//   node local-env/start.mjs --fresh    wipe the data and seed again
//   node local-env/start.mjs --site     also start the launch site (unscrollable.studio root page and its signup)
//   node local-env/stop.mjs             stop it
// Everything is local. Data lives in E:\uns-local-env (not synced to Google Drive). No secret here is real. Never point this at the live site.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync, openSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const STATE = process.env.UNS_ENV_DIR || 'E:\\uns-local-env';
const P = { app: Number(process.env.UNS_ENV_PORT || 8860), li: 8861, google: 8862, site: 8863, sink: 8864 };
const PW = 'test-pass-123456';
const node = process.execPath, wr = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const fresh = process.argv.includes('--fresh'), withSite = process.argv.includes('--site');   // the launch site is optional: it costs about 400 MB of memory
const URLS = { app: 'http://localhost:' + P.app, li: 'http://127.0.0.1:' + P.li, google: 'http://127.0.0.1:' + P.google, site: 'http://localhost:' + P.site, sink: 'http://127.0.0.1:' + P.sink };

if (fresh && existsSync(STATE)) {
  const stop = spawnSync(node, [join(root, 'local-env', 'stop.mjs')], { encoding: 'utf8', env: { ...process.env, UNS_ENV_DIR: STATE } });
  process.stdout.write(stop.stdout);
  let wiped = false, why = '';
  for (let i = 0; i < 8 && !wiped; i++) { try { rmSync(STATE, { recursive: true, force: true }); wiped = true; } catch (e) { why = e.message; await new Promise((r) => setTimeout(r, 2000)); } }   // the servers need a moment to let go of their files
  if (!wiped) { console.error('Could not wipe ' + STATE + ': ' + why); process.exit(1); }
}
mkdirSync(join(STATE, 'logs'), { recursive: true });
const d1 = join(STATE, 'd1'), siteState = join(STATE, 'site');
const run = (args, o = {}) => spawnSync(node, [wr, ...args], { cwd: root, encoding: 'utf8', ...o });
const up = async (url, tries = 120) => { for (let i = 0; i < tries; i++) { try { if ((await fetch(url)).status > 0) return true; } catch { await new Promise((r) => setTimeout(r, 1000)); } } return false; };
const start = (name, args) => {
  const out = openSync(join(STATE, 'logs', name + '.log'), 'a');
  const c = spawn(node, args, { cwd: root, detached: true, stdio: ['ignore', out, out], windowsHide: true });
  c.unref(); return c.pid;
};

// 1. the database and the people
let r = run(['d1', 'migrations', 'apply', 'uns-app', '--local', '--persist-to', d1]);
if (r.status !== 0) { console.error('migrations failed\n' + r.stdout + r.stderr); process.exit(1); }
const flag = join(STATE, 'people.done');
if (!existsSync(flag)) {
  const users = [['tabish', 'Tabish', '--dev'], ['ali', 'Ali Hamza'], ['mehak', 'Mehak Nisar'], ['contractor1', 'Contractor One'], ['lockme', 'Lock Me']];
  let sql = '';
  for (const [l, n, f] of users) {
    const c = spawnSync(node, [join(root, 'scripts', 'create-user.mjs'), l, n, ...(f ? [f] : [])], { cwd: root, encoding: 'utf8', env: { ...process.env, UNS_PASSWORD: PW } });
    if (c.status !== 0) { console.error('create-user failed: ' + c.stderr); process.exit(1); }
    sql += c.stdout;
  }
  sql += "UPDATE users SET role='contractor' WHERE login_id='contractor1';\n";
  for (const [l, e] of [['tabish', 'tabish@example.test'], ['ali', 'ali@example.test'], ['mehak', 'mehak@example.test'], ['contractor1', 'contractor@example.test']]) sql += "UPDATE users SET email='" + e + "' WHERE login_id='" + l + "';\n";
  writeFileSync(join(STATE, 'people.sql'), sql);
  r = run(['d1', 'execute', 'uns-app', '--local', '--persist-to', d1, '--file', join(STATE, 'people.sql')]);
  if (r.status !== 0) { console.error('people failed\n' + r.stdout + r.stderr); process.exit(1); }
  writeFileSync(flag, 'ok');
}
r = run(['d1', 'migrations', 'apply', 'uns-app', '--local', '--persist-to', siteState, '-c', 'site/wrangler.toml']);
if (r.status !== 0) { console.error('site migrations failed\n' + r.stdout + r.stderr); process.exit(1); }

// 2. the settings for the local server only (the encryption key is random and kept, so a restart still opens the data)
const keyFile = join(STATE, 'totp.key');
if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32).toString('base64'));
const envFile = join(STATE, 'local.env');
writeFileSync(envFile, [
  'TOTP_KEY=' + readFileSync(keyFile, 'utf8').trim(),
  'LINKEDIN_CLIENT_ID=test-client-id', 'LINKEDIN_CLIENT_SECRET=test-client-secret-not-real',
  'LINKEDIN_AUTH_URL=' + URLS.li + '/authorize', 'LINKEDIN_TOKEN_URL=' + URLS.li + '/token', 'LINKEDIN_USERINFO_URL=' + URLS.li + '/userinfo', 'LINKEDIN_REVOKE_URL=' + URLS.li + '/revoke', 'LINKEDIN_API_URL=' + URLS.li + '/rest',
  'GOOGLE_CLIENT_ID=fake-google-client-id.apps.googleusercontent.test', 'GOOGLE_CLIENT_SECRET=fake-google-secret-not-real', 'GOOGLE_AUTH_URL=' + URLS.google + '/authorize', 'GOOGLE_TOKEN_URL=' + URLS.google + '/token',
  'DISCORD_ALERTS=' + URLS.sink + '/discord/alerts', 'DISCORD_ERRORS=' + URLS.sink + '/discord/errors', 'DISCORD_CLIENTS=' + URLS.sink + '/discord/clients',
  'RESEND_API_KEY=local-key', 'RESEND_URL=' + URLS.sink + '/emails', 'RESEND_FROM=Unscrollable local <local@example.test>'
].join('\n') + '\n');

// 3. start everything
const pids = {};
pids.sink = start('sink', [join('local-env', 'sink.mjs'), String(P.sink), join(STATE, 'sink.jsonl')]);
pids.linkedin = start('fake-linkedin', [join('test', 'fake-linkedin.mjs'), String(P.li)]);
pids.google = start('fake-google', [join('test', 'fake-google.mjs'), String(P.google)]);
pids.app = start('app', [wr, 'dev', '--local', '--persist-to', d1, '--port', String(P.app), '--env-file', envFile, '--infer-origin-from-routes=false', '--test-scheduled']);
if (withSite) pids.site = start('site', [wr, 'dev', '-c', 'site/wrangler.toml', '--local', '--persist-to', siteState, '--port', String(P.site), '--infer-origin-from-routes=false']);
writeFileSync(join(STATE, 'pids.json'), JSON.stringify(pids, null, 2));
const ready = await Promise.all([up(URLS.sink + '/_log'), up(URLS.li + '/_last'), up(URLS.google + '/_last'), up(URLS.app + '/app/login.html'), withSite ? up(URLS.site + '/') : true]);
console.log('ready: sink', ready[0], 'linkedin', ready[1], 'google', ready[2], 'app', ready[3], withSite ? 'site ' + ready[4] : '(site not started: add --site)');
if (ready.includes(false)) { console.error('Something did not start. Look in ' + join(STATE, 'logs')); process.exit(1); }

// 4. the data
if (!existsSync(join(STATE, 'seeded.done'))) {
  const s = spawnSync(node, [join(root, 'local-env', 'seed.mjs')], { cwd: root, stdio: 'inherit', env: { ...process.env, UNS_BASE: URLS.app, UNS_FAKE_LI: URLS.li, UNS_FAKE_G: URLS.google, UNS_SITE: withSite ? URLS.site : '', UNS_SINK: URLS.sink, UNS_ENV_DIR: STATE } });
  if (s.status === 0) writeFileSync(join(STATE, 'seeded.done'), new Date().toISOString());
}
console.log('\nLocal UNS is up. Read ' + join(STATE, 'LOCAL_ENV.md'));
