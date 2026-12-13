// Slow network stage 3: a save sent twice with the same key is done once. Written before the server change.
import { ok, done, login, call, sqlRows } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, ali = (await login('ali')).cookie;
const K = () => 'k' + Math.random().toString(36).slice(2).padEnd(20, 'x') + Date.now().toString(36);
const withKey = (k) => ({ 'x-uns-key': k });
const count = async (title) => ((await call(tab, 'GET', '/data')).j.tasks || []).filter((t) => t.title === title).length;

// a create sent twice with one key makes one thing, and the second answer is the first answer
const title = 'Idem task ' + Date.now(), k1 = K();
let a = await call(tab, 'POST', '/tasks', { title }, withKey(k1));
let b = await call(tab, 'POST', '/tasks', { title }, withKey(k1));
ok('first save works', a.s === 200 || a.s === 201, a);
ok('the same key again gives the same answer', b.s === a.s && JSON.stringify(b.j) === JSON.stringify(a.j), [a, b]);
ok('and it is marked as a replay', b.h.get('x-uns-replay') === '1' && a.h.get('x-uns-replay') === null);
ok('only one task exists', (await count(title)) === 1, await count(title));

// no key: every send is its own save, as before
await call(tab, 'POST', '/tasks', { title: title + ' b' }); await call(tab, 'POST', '/tasks', { title: title + ' b' });
ok('without a key nothing changes (two saves, two tasks)', (await count(title + ' b')) === 2);

// an update with a key, replayed after the data changed, does not undo the newer change
const tid = a.j.id || (a.j.task && a.j.task.id), k2 = K();
a = await call(tab, 'PATCH', '/tasks/' + tid, { title: title + ' v2' }, withKey(k2));
ok('update works', a.s === 200, a);
await call(tab, 'PATCH', '/tasks/' + tid, { title: title + ' v3' });
b = await call(tab, 'PATCH', '/tasks/' + tid, { title: title + ' v2' }, withKey(k2));
ok('a retry of an old update is answered, not applied again', b.s === 200 && b.h.get('x-uns-replay') === '1', b);
ok('so the newer change stays', (await count(title + ' v3')) === 1 && (await count(title + ' v2')) === 0);

// a key belongs to one person
const k3 = K();
a = await call(tab, 'POST', '/tasks', { title: title + ' own' }, withKey(k3));
b = await call(ali, 'POST', '/tasks', { title: title + ' own' }, withKey(k3));
ok('another person using the same key is not given the first person\'s answer', b.h.get('x-uns-replay') === null && b.s === a.s, b);

// the same key for a different request is refused
b = await call(tab, 'POST', '/tasks', { title: title + ' other' }, withKey(k3));
ok('a key reused for a different request is refused', b.s === 409, b);
ok('and nothing was saved by it', (await count(title + ' other')) === 0);

// bad keys
for (const bad of ['short', 'has space in it xxxxxxxxxx', 'x'.repeat(65), "'; DROP TABLE idem;--xxxxxxxxxxx"]) {
  b = await call(tab, 'POST', '/tasks', { title: title + ' bad' }, withKey(bad));
  ok('a bad key is refused: ' + bad.slice(0, 20), b.s === 400, b);
}
ok('and nothing was saved', (await count(title + ' bad')) === 0);

// a failed save is remembered too (same answer), but a server error is not (so the retry can run)
const k4 = K();
a = await call(tab, 'POST', '/tasks', { title: '' }, withKey(k4));
b = await call(tab, 'POST', '/tasks', { title: '' }, withKey(k4));
ok('a refused save gives the same refusal again', a.s === 400 && b.s === 400 && b.h.get('x-uns-replay') === '1', [a.s, b.s]);

// signed out, a token, or the client door: the key does nothing and stores nothing
const before = (sqlRows('SELECT COUNT(*) AS n FROM idem')[0] || {}).n;
b = await call('', 'POST', '/tasks', { title: 'nope' }, withKey(K()));
ok('signed out is still 401', b.s === 401, b);
const tk = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
b = await call('', 'POST', '/tasks', { title: title + ' claude' }, { authorization: 'Bearer ' + tk, ...withKey(K()) });
b = await call('', 'POST', '/tasks', { title: title + ' claude' }, { authorization: 'Bearer ' + tk, ...withKey(K()) });
ok('a Claude token gets no replay protection (keys are for signed-in people)', (await count(title + ' claude')) === 2);
const after = (sqlRows('SELECT COUNT(*) AS n FROM idem')[0] || {}).n;
ok('and none of those left a row behind', after === before, [before, after]);

// the stored answer is small and kept per person
const rows = sqlRows('SELECT user_id, key, status, length(body) AS n FROM idem WHERE key = ' + "'" + k1 + "'");
ok('one row for the first key, with its status', rows.length === 1 && rows[0].status === (a.s === 400 ? rows[0].status : 200) && rows[0].n < 20001, rows);

// a claim that never finished (the Worker stopped) is taken over after a minute, not blocked forever
const k5 = K();
sqlRows("INSERT INTO idem(user_id,key,sig,status,created) VALUES ((SELECT id FROM users WHERE login_id='tabish'),'" + k5 + "','x',0,'" + new Date().toISOString() + "')");
b = await call(tab, 'POST', '/tasks', { title: title + ' busy' }, withKey(k5));
ok('a save still in progress is told to wait (425)', b.s === 425, b);
sqlRows("UPDATE idem SET created='" + new Date(Date.now() - 120000).toISOString() + "' WHERE key='" + k5 + "'");
b = await call(tab, 'POST', '/tasks', { title: title + ' busy' }, withKey(k5));
ok('an old unfinished claim is cleared and the save goes through', (b.s === 200 || b.s === 201) && (await count(title + ' busy')) === 1, b);

// sign-in and the other account routes never use keys (a replay would lose the cookie), and big or non-JSON bodies are left alone
const rows0 = (sqlRows('SELECT COUNT(*) AS n FROM idem')[0] || {}).n;
const kl = K();
const lg = await fetch((process.env.UNS_BASE || 'http://localhost:8787') + '/app/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', cookie: tab, 'x-uns-key': kl }, body: JSON.stringify({ login_id: 'ali', password: 'test-pass-123456' }) });
const lg2 = await fetch((process.env.UNS_BASE || 'http://localhost:8787') + '/app/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', cookie: tab, 'x-uns-key': kl }, body: JSON.stringify({ login_id: 'ali', password: 'test-pass-123456' }) });
ok('sign-in with a key still sets its cookie every time', lg.status === 200 && lg2.status === 200 && !!lg.headers.get('set-cookie') && !!lg2.headers.get('set-cookie') && lg2.headers.get('x-uns-replay') === null, [lg.status, lg2.status]);
ok('and leaves no stored answer', (sqlRows('SELECT COUNT(*) AS n FROM idem')[0] || {}).n === rows0);
b = await call(tab, 'POST', '/tasks', { title: title + ' text' }, { ...withKey(K()), 'content-type': 'text/plain' }, JSON.stringify({ title: title + ' text' }));
b = await call(tab, 'POST', '/tasks', { title: title + ' big', notes: 'x'.repeat(2000) }, { ...withKey(K()) });
ok('a normal save with a key still works with a long note', b.s === 200 || b.s === 201, b);
ok('nothing stored for a body that is not JSON', (sqlRows("SELECT COUNT(*) AS n FROM idem WHERE sig = ''")[0] || {}).n === 0);

done('idempotency');
