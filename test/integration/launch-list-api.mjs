// 1.9.3.1: the launch list count in the Command center (GET /admin/build). Counts only, never the emails.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { ok, done, login, call } from '../helpers.mjs';

const STATE = process.env.UNS_STATE;
function sql(q) {
  const f = join(STATE, 'launch-list.sql'); writeFileSync(f, q);
  const r = spawnSync(process.execPath, [join('node_modules', 'wrangler', 'bin', 'wrangler.js'), 'd1', 'execute', 'uns-app', '--local', '--persist-to', STATE, '--file', f], { encoding: 'utf8' });
  return r.status === 0;
}
const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie, con = (await login('contractor1')).cookie;

let r = await call(tab, 'GET', '/admin/build');
ok('the Command center gets a launch list summary', r.s === 200 && r.j.launch && r.j.launch.total === 0 && r.j.launch.today === 0 && r.j.launch.week === 0, r.j && r.j.launch);
ok('it says how many days are left', typeof r.j.launch.days_left === 'number' && r.j.launch.launched === false, r.j.launch);

const now = Date.now(), iso = (ms) => new Date(ms).toISOString();
ok('three sign-ups added for the test', sql(
  "INSERT INTO launch_signups(email, created_at, ip_hash) VALUES ('lltest.one@example.org', '" + iso(now - 60000) + "', 'a1'), "
  + "('lltest.two@example.org', '" + iso(now - 3 * 86400000) + "', 'a2'), ('lltest.<b>three</b>@example.org', '" + iso(now - 20 * 86400000) + "', 'a3');"));
r = await call(tab, 'GET', '/admin/build');
const L = r.j.launch;
ok('total counts everyone', L.total === 3, L);
ok('last 7 days counts two', L.week === 2, L);
ok('today counts at least the one from a minute ago', L.today >= 1 && L.today <= 2, L);
ok('latest is the newest sign-up time', L.latest === iso(now - 60000), L);
const text = JSON.stringify(r.j);
ok('no email address is ever sent to the screen', !/lltest/.test(text) && !/@example\.org/.test(text));

r = await call(ali, 'GET', '/admin/build'); ok('another founder without the developer flag is refused', r.s === 403, r.s);
r = await call(con,'GET', '/admin/build'); ok('a contractor is refused', r.s === 403, r.s);
r = await call('', 'GET', '/admin/build'); ok('signed out is 401', r.s === 401, r.s);
r = await call('uns_app=' + 'c'.repeat(64), 'GET', '/admin/build'); ok('a made-up session is 401', r.s === 401, r.s);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30 })).j.token;
r = await call('', 'GET', '/admin/build', undefined, { authorization: 'Bearer ' + tk });
ok('a Claude token never sees the launch list', r.s !== 200 || !r.j.launch, r.s);
await call(tab, 'POST', '/admin/claude-token/revoke');

sql("DELETE FROM launch_signups WHERE email LIKE 'lltest%';");
done('launch list count');
