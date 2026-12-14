// Slow-network plan, Stage 4: /data no longer sends tasks that were finished more than 30 days ago. It says how many it left out.
// Open tasks are never left out, however old. A task finished recently, or finished with no date, stays.
import { ok, done, login, call, sql } from '../helpers.mjs';
const tab = (await login('tabish')).cookie;
const mk = async (title) => (await call(tab, 'POST', '/tasks', { title, owner: 'Tabish' })).j.id;
const tag = Date.now();
const old = await mk('old done ' + tag), edge = await mk('edge done ' + tag), fresh = await mk('fresh done ' + tag), nodate = await mk('no date done ' + tag), open = await mk('ancient open ' + tag);
for (const id of [old, edge, fresh, nodate]) await call(tab, 'PATCH', '/tasks/' + id, { status: 'done' });
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
sql("UPDATE tasks SET done_at = '" + ago(45) + "' WHERE id = '" + old + "'");
sql("UPDATE tasks SET done_at = '" + ago(29) + "' WHERE id = '" + edge + "'");
sql("UPDATE tasks SET done_at = '" + ago(2) + "' WHERE id = '" + fresh + "'");
sql("UPDATE tasks SET done_at = NULL WHERE id = '" + nodate + "'");
sql("UPDATE tasks SET created_at = '" + ago(400) + "' WHERE id = '" + open + "'");
const d = (await call(tab, 'GET', '/data')).j; const ids = new Set(d.tasks.map((t) => t.id));
ok('a task finished 45 days ago is left out', !ids.has(old));
ok('finished 29 days ago stays', ids.has(edge));
ok('finished 2 days ago stays', ids.has(fresh));
ok('finished with no date stays', ids.has(nodate));
ok('an open task stays however old', ids.has(open));
ok('the answer says how many were left out', typeof d.tasks_hidden === 'number' && d.tasks_hidden >= 1, d.tasks_hidden);
const before = d.tasks_hidden;
await call(tab, 'PATCH', '/tasks/' + old, { status: 'todo' });
const d2 = (await call(tab, 'GET', '/data')).j;
ok('a task that is opened again comes back', d2.tasks.some((t) => t.id === old) && d2.tasks_hidden === before - 1, d2.tasks_hidden);
ok('the left-out count never goes below zero or holds a name', d2.tasks_hidden >= 0 && !JSON.stringify(d2).includes('old done ' + tag + ' hidden'));
done('data-trim-api');
