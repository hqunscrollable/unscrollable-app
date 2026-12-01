// Stops everything local-env/start.mjs started (it only touches the process ids it wrote down).
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
const STATE = process.env.UNS_ENV_DIR || 'E:\\uns-local-env';
const f = join(STATE, 'pids.json');
if (!existsSync(f)) { console.log('Nothing to stop (no pids.json in ' + STATE + ').'); process.exit(0); }
const pids = JSON.parse(readFileSync(f, 'utf8'));
for (const [name, pid] of Object.entries(pids)) {
  const r = spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { encoding: 'utf8' });
  console.log(name.padEnd(8), pid, (r.stdout + r.stderr).trim().split('\n')[0] || 'done');
}
