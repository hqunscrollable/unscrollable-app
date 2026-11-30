// Local demo data for looking at the calendar by eye. Sample names only. Run against YOUR local server, never the live site:
//   UNS_BASE=http://localhost:8802 node test/seed-calendar-demo.mjs
// Prints the client door link (swap the domain for http://localhost:8802 if it shows the live one).
import { login, call, day } from './helpers.mjs';
if (!/localhost|127\.0\.0\.1/.test(process.env.UNS_BASE || '')) { console.error('Set UNS_BASE to a local server first.'); process.exit(1); }
const tab = (await login('tabish')).cookie;
const mk = async (b, extra = {}) => (await call(tab, 'POST', '/posts', { tz: 'Europe/Warsaw', ...b, ...extra })).j.id;
const mv = (id, status, x = {}) => call(tab, 'PATCH', '/posts/' + id, { status, ...x });
const c = await call(tab, 'POST', '/clients', { name: 'Test Client', company: 'Sample Co', owner: 'Tabish' });
const cid = c.j.id;
// founders' own posts
for (const [who, n, t] of [['Tabish', 0, '09:00'], ['Ali', 2, '10:30'], ['Mehak', 2, '17:00'], ['Tabish', 4, '09:00'], ['Ali', 8, '11:00'], ['Mehak', 9, '12:00'], ['Tabish', 16, '09:00']]) {
  const id = await mk({ title: 'Founder post ' + who + ' ' + n, body: 'Sample post text for ' + who, for_founder: who, scheduled_date: day(n), post_time: t }); await mv(id, 'scheduled');
}
await call(tab, 'POST', '/calendar', { title: 'Check-in call: Test Client', kind: 'call', date: day(1), start_time: '14:00', owner: 'Tabish', client_id: cid, visible_to_client: true });
await call(tab, 'POST', '/calendar', { title: 'Plan the week', kind: 'meeting', date: day(3), start_time: '09:30', owner: 'Ali', location: 'Zoom', notes: 'Sample note for founders only' });
await call(tab, 'POST', '/calendar', { title: 'Write case study', kind: 'deadline', date: day(7), owner: 'Mehak' });
// the client's posts in every state
const p1 = await mk({ title: 'Why your feed lies', body: 'Why your feed lies', client_id: cid, scheduled_date: day(2), post_time: '09:00' }); await mv(p1, 'review');
const p2 = await mk({ title: 'How we plan one week of posts', body: 'How we plan one week of posts', client_id: cid, scheduled_date: day(4), post_time: '10:30' }); await mv(p2, 'review'); await call(tab, 'POST', '/posts/' + p2 + '/approve', { note: 'yes' }); await mv(p2, 'scheduled');
await mk({ title: 'SECRET draft words that she must not see', body: 'SECRET draft words that she must not see', client_id: cid, scheduled_date: day(7), post_time: '09:30' });
const p4 = await mk({ title: 'Satire: the 5am club', body: 'Satire: the 5am club', client_id: cid }); await mv(p4, 'review'); await call(tab, 'POST', '/posts/' + p4 + '/approve', { note: 'yes' }); await mv(p4, 'published', { url: 'https://www.linkedin.com/posts/sample-1' });
const d = await call(tab, 'POST', '/clients/' + cid + '/door', {});
console.log('Client door link:', d.j.url);
