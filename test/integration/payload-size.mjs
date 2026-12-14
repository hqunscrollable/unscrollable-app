// Slow-network plan, Stage 4: how big is each list the phone downloads, for a realistic busy account? Prints the sizes (gzip, as sent).
// Seeds 300 leads, 600 tasks (most done), 40 clients and 150 posts, then reads each list.
import { gzipSync } from 'node:zlib';
import { ok, done, login, call, B } from '../helpers.mjs';
const tab = (await login('tabish')).cookie;
const N = (n, f) => Promise.all(Array.from({ length: n }, (_, i) => f(i)));
const batches = async (n, f) => { for (let i = 0; i < n; i += 25) await N(Math.min(25, n - i), (k) => f(i + k)); };
await batches(300, (i) => call(tab, 'POST', '/leads', { name: 'Lead Person ' + i, company: 'Company ' + i, headline: 'Founder and CEO at Company ' + i + ', helping teams grow', profile_url: 'https://www.linkedin.com/in/lead-person-' + i, owner: 'Tabish', notes: 'Met at an event. Asked about ghostwriting. '.repeat(3) }));
const tids = []; await batches(600, async (i) => { const r = await call(tab, 'POST', '/tasks', { title: 'Task number ' + i + ' follow up with the client', owner: 'Tabish', notes: 'Some notes about this task. '.repeat(4) }); if (r.j && r.j.id) tids.push(r.j.id); });
await batches(540, (i) => call(tab, 'PATCH', '/tasks/' + tids[i], { status: 'done' }));
const cids = []; await batches(40, async (i) => { const r = await call(tab, 'POST', '/clients', { name: 'Client ' + i, owner: 'Tabish' }); if (r.j && r.j.id) cids.push(r.j.id); });
await batches(150, (i) => call(tab, 'POST', '/posts', { client_id: cids[i % cids.length], body: 'A LinkedIn post body. '.repeat(40), title: 'Post ' + i }));
const size = async (path) => { const r = await fetch(B + '/app/api' + path, { headers: { cookie: tab, 'x-uns': '1' } }); const t = Buffer.from(await r.arrayBuffer()); return { raw: t.length, gz: gzipSync(t).length, s: r.status }; };
for (const p of ['/me', '/data', '/clients', '/delivery', '/calendar?from=2026-11-24&to=2027-01-07', '/pillars', '/inspiration', '/intake', '/analytics?owner=All']) {
  const z = await size(p); console.log('SIZE ' + p.padEnd(44) + String(z.gz).padStart(8) + ' B gzip   ' + String(z.raw).padStart(8) + ' B raw   ' + z.s);
}
ok('sizes measured', true); done('payload-size');
