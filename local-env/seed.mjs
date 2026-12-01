// Fills the local environment so every live feature has something to look at and break.
// Local only. Sample names. Safe to run once; start.mjs runs it for you.
import { login, call, day, B, PW } from '../test/helpers.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

if (!/localhost|127\.0\.0\.1/.test(B)) { console.error('Refusing to seed anything but a local server.'); process.exit(1); }
const STATE = process.env.UNS_ENV_DIR || 'E:\\uns-local-env';
const LI = process.env.UNS_FAKE_LI, GG = process.env.UNS_FAKE_G, SITE = process.env.UNS_SITE;
const steps = [], made = {};
const step = async (name, fn) => { try { const v = await fn(); steps.push({ name, ok: true }); return v; } catch (e) { steps.push({ name, ok: false, err: String((e && e.message) || e).slice(0, 220) }); console.log('SEED PROBLEM:', name, '->', String((e && e.message) || e).slice(0, 220)); return null; } };
const must = (r, what) => { if (!(r.s >= 200 && r.s < 300)) throw new Error(what + ' gave ' + r.s + ' ' + JSON.stringify(r.j).slice(0, 160)); return r; };
const local = (u) => String(u).replace(/^https?:\/\/[^/]+/, B);

const ck = {}; for (const u of ['tabish', 'ali', 'mehak', 'contractor1']) ck[u] = (await login(u)).cookie;
const tab = ck.tabish;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 4, 56, 0, 0, 5, 70, 8, 6, 0, 0, 0, 1, 2, 3, 4]);
const mk = async (b) => must(await call(tab, 'POST', '/posts', { tz: 'Europe/Warsaw', ...b }), 'create post').j.id;
const mv = async (id, status, x = {}) => must(await call(tab, 'PATCH', '/posts/' + id, { status, ...x }), 'move post to ' + status);

// the LinkedIn dance against the fake LinkedIn
async function liConnect(cookie, path, sub, name) {
  const r = await fetch(B + '/app/api' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', cookie }, body: '{}' });
  const j = await r.json(); if (!j.url) throw new Error('no LinkedIn address: ' + JSON.stringify(j));
  const lis = (r.headers.getSetCookie() || []).map((c) => c.split(';')[0]).find((c) => c.startsWith('uns_lis='));
  const u = new URL(j.url); u.searchParams.set('sub', sub); u.searchParams.set('name', name);
  const a = await fetch(u, { redirect: 'manual' });
  const b = await fetch(a.headers.get('location'), { redirect: 'manual', headers: { cookie: [cookie, lis].filter(Boolean).join('; ') } });
  return b.headers.get('location');
}

// ---- people and settings
await step('founders and the contractor can sign in', async () => { for (const u of Object.keys(ck)) if (!ck[u]) throw new Error(u + ' cannot sign in'); });

// ---- leads and the funnel
const leads = [];
await step('leads in every stage, three owners, two at one company', async () => {
  const spec = [['Omar Rahim', 'Brightside Law', 'Tabish', 'sent'], ['Lena Fischer', 'Northwind Studio', 'Ali', 'accepted'], ['Marek Nowak', 'Northwind Studio', 'Ali', 'comment'], ['Priya Nair', 'Lumen Health', 'Mehak', 'dm'],
    ['Diego Alvarez', 'Altiplano SaaS', 'Tabish', 'guide'], ['Sofia Costa', 'Costa Coaching', 'Ali', 'audit'], ['Jonas Berg', 'Berg Advisory', 'Mehak', 'booked'], ['Amira Khan', 'Khan & Co', 'Tabish', 'away'],
    ['Tom Becker', 'Becker Labs', 'Ali', 'sent'], ['Yuki Tanaka', 'Tanaka Design', 'Mehak', 'accepted'], ['Nina Petrova', 'Petrova PR', 'Tabish', 'dm'], ['Carlos Ruiz', 'Ruiz Fitness', 'Ali', 'booked']];
  for (const [name, company, owner, stage] of spec) {
    const r = must(await call(tab, 'POST', '/leads', { name, company, owner, stage: 'sent', list: 'any', industry: 'Sample', profile_url: 'https://www.linkedin.com/in/' + name.toLowerCase().replace(/\W+/g, '-'), why_fit: 'Sample lead for the local test environment' }), 'lead ' + name);
    if (stage !== 'sent') await call(tab, 'PATCH', '/leads/' + r.j.id, stage === 'away' ? { stage, away_reason: 'no reply' } : { stage });
    if (stage === 'audit' || stage === 'booked') await call(tab, 'PATCH', '/leads/' + r.j.id, { next_due: day(stage === 'audit' ? -2 : 3), next_action: 'Send the audit' });
    leads.push(r.j.id);
  }
  made.leads = leads.length;
});
await step('tasks: open, late, done, blocked', async () => {
  const k1 = must(await call(tab, 'POST', '/tasks', { title: 'Send Lena the guide', owner: 'Ali', due: day(1) }), 'task').j.id;
  await call(tab, 'POST', '/tasks', { title: 'Late: follow up with Omar', owner: 'Tabish', due: day(-3) });
  const k3 = must(await call(tab, 'POST', '/tasks', { title: 'Write the case study', owner: 'Mehak', due: day(5) }), 'task').j.id;
  const k4 = must(await call(tab, 'POST', '/tasks', { title: 'Waiting on a client photo', owner: 'Ali' }), 'task').j.id;
  await call(tab, 'PATCH', '/tasks/' + k3, { status: 'done' }); await call(tab, 'PATCH', '/tasks/' + k4, { status: 'blocked' }); void k1;
});
await step('watchlist', async () => { must(await call(tab, 'POST', '/watch', { items: ['https://www.linkedin.com/in/watch-one', 'https://www.linkedin.com/in/watch-two', 'https://www.linkedin.com/in/watch-three'], owner: 'Tabish', kind: 'outlier' }), 'watch'); });

// ---- calendar
await step('calendar events (calls, meetings, deadlines)', async () => {
  for (const [title, kind, n, t, owner] of [['Plan the week', 'meeting', 0, '09:30', 'Ali'], ['Founders sync', 'meeting', 2, '15:00', 'Tabish'], ['Write the case study', 'deadline', 6, '', 'Mehak'], ['Content review', 'call', 9, '11:00', 'Mehak']])
    must(await call(tab, 'POST', '/calendar', { title, kind, date: day(n), start_time: t || undefined, owner, notes: 'Founders only note' }), 'event ' + title);
});

// ---- clients, doors, sign-ins, LinkedIn
const clients = {};
await step('three clients: onboarding, pilot, active', async () => {
  for (const [key, name, company, owner, stage] of [['A', 'Alex Sample', 'Sample Studio', 'Tabish', 'pilot'], ['B', 'Bea Example', 'Example Works', 'Ali', 'onboarding'], ['C', 'Cam Demo', 'Demo Labs', 'Mehak', 'active']]) {
    const c = must(await call(tab, 'POST', '/clients', { name, company, owner }), 'client ' + name); clients[key] = c.j.id;
    await call(tab, 'PATCH', '/clients/' + c.j.id, { stage, next_checkin: day(key === 'A' ? 4 : 10), pilot_end: day(30) });
  }
  made.clients = clients;
});
await step('client A: private door link (no sign-in)', async () => { const d = must(await call(tab, 'POST', '/clients/' + clients.A + '/door', {}), 'door'); made.doorA = local(d.j.url); });
await step('client B: sign-in with a setup link', async () => { const s = must(await call(tab, 'POST', '/clients/' + clients.B + '/signin', { login_id: 'bea' }), 'signin'); made.beaSetup = B + s.j.path; });
await step('client C: sign-in already set up (password) plus Google email', async () => {
  const s = must(await call(tab, 'POST', '/clients/' + clients.C + '/signin', { login_id: 'cam' }), 'signin');
  must(await call('', 'POST', '/reset', { token: s.j.path.split('#')[1], password: PW }), 'set password');
  must(await call(tab, 'POST', '/admin/user-email', { login_id: 'cam', email: 'cam@example.test' }), 'email');
  made.camLogin = 'cam';
});
await step('LinkedIn connected for Tabish and for client C (fake LinkedIn)', async () => {
  await liConnect(tab, '/linkedin/me/connect', 'member-tabish', 'Tabish Local');
  await liConnect(tab, '/linkedin/clients/' + clients.C + '/connect', 'member-cam', 'Cam Demo');
});

// ---- posts in every state
await step('founders\' own posts: draft, scheduled, published (with numbers and a takeaway)', async () => {
  const types = ['text', 'static', 'carousel', 'motion', 'video', 'gif', 'link'];
  let i = 0;
  for (const [who, n, t] of [['Tabish', 0, '09:00'], ['Ali', 2, '10:30'], ['Mehak', 3, '17:00'], ['Tabish', 5, '09:00'], ['Ali', 8, '11:00']]) {
    const id = await mk({ title: 'Founder post ' + who + ' ' + n, body: 'Sample post text for ' + who + '. Line two.\n\nLine three.', for_founder: who, scheduled_date: day(n), post_time: t, type: types[i++ % types.length] });
    await mv(id, 'scheduled');
  }
  await mk({ title: 'An unfinished draft', body: 'Still writing this one', for_founder: 'Mehak' });
  const live = await mk({ title: 'Live post with numbers', body: 'This one is live.', for_founder: 'Tabish', type: 'static', scheduled_date: day(-1), post_time: '09:00' });
  await mv(live, 'published', { url: 'https://www.linkedin.com/feed/update/urn:li:activity:7000000000000000001/' });
  await call(tab, 'PUT', '/posts/' + live + '/stats', { impressions: 4200, reactions: 130, comments: 31, reposts: 4, saves: 12, profile_views: 40, dms: 3 });
  await call(tab, 'PUT', '/posts/' + live + '/takeaway', { verdict: 'hit', note: 'The first line did the work.' });
  made.livePost = live;
});
await step('client A\'s posts: review (with approval link and comment plan), approved, scheduled, changes asked, secret draft, published', async () => {
  const p1 = await mk({ title: 'Why your feed lies', body: 'Why your feed lies.\n\nMost feeds are noisy for one reason.', client_id: clients.A, scheduled_date: day(2), post_time: '09:00', type: 'text' });
  const up = await fetch(B + '/app/api/posts/' + p1 + '/files', { method: 'POST', headers: { 'x-uns': '1', cookie: tab, 'content-type': 'application/octet-stream', 'x-file-name': 'photo.png' }, body: PNG });
  if (up.status !== 200) throw new Error('image upload gave ' + up.status);
  must(await call(tab, 'PUT', '/posts/' + p1 + '/comment-plan', { comments: [{ text: 'What is your take?', after_min: 5, pin: true }, { text: 'Thanks all for the replies', after_min: 180 }] }), 'comment plan');
  await mv(p1, 'review');
  const lk = must(await call(tab, 'POST', '/posts/' + p1 + '/link', {}), 'approval link'); made.approvalLink = local(lk.j.url || (B + lk.j.path));
  const p2 = await mk({ title: 'How we plan one week of posts', body: 'One week of posts, planned in 20 minutes.', client_id: clients.A, scheduled_date: day(4), post_time: '10:30', type: 'static' });
  await mv(p2, 'review'); await call(tab, 'POST', '/posts/' + p2 + '/approve', { note: 'yes' }); await mv(p2, 'scheduled');
  const p3 = await mk({ title: 'Needs changes', body: 'First draft the client did not like', client_id: clients.A, scheduled_date: day(6), post_time: '09:30' });
  await mv(p3, 'review'); await call(tab, 'PATCH', '/posts/' + p3, { status: 'feedback' });
  await mk({ title: 'SECRET draft the client must not see', body: 'SECRET draft the client must not see', client_id: clients.A, scheduled_date: day(7) });
  const p5 = await mk({ title: 'Satire: the 5am club', body: 'Satire: the 5am club', client_id: clients.A });
  await mv(p5, 'review'); await call(tab, 'POST', '/posts/' + p5 + '/approve', { note: 'yes' }); await mv(p5, 'published', { url: 'https://www.linkedin.com/posts/sample-1' });
  made.clientAPosts = [p1, p2, p3, p5];
});
await step('client C: an approved post ready to Publish now, and one due now for the automatic publish', async () => {
  const p = await mk({ title: 'Ready to go out', body: 'This client post is approved and the client LinkedIn is connected.', client_id: clients.C });
  await mv(p, 'review'); must(await call(tab, 'POST', '/posts/' + p + '/approve', { note: 'said yes on the call' }), 'approve'); made.publishNow = p;
  const q = await mk({ title: 'Due for the automatic publish', body: 'Scheduled for a moment ago.', client_id: clients.C, scheduled_date: day(0), post_time: '00:01' });
  await mv(q, 'review'); must(await call(tab, 'POST', '/posts/' + q + '/approve', { note: 'said yes on the call' }), 'approve'); await mv(q, 'scheduled'); made.autoPublish = q;
});
await step('a past post logged by hand', async () => { must(await call(tab, 'POST', '/posts/log', { for_founder: 'Ali', url: 'https://www.linkedin.com/feed/update/urn:li:activity:7000000000000000002/', date: day(-9), time: '09:00', tz: 'Europe/Warsaw', title: 'Logged by hand', body: 'A post from last week' }), 'log'); });

// ---- inbox, templates, audits, intake
await step('inbox items, a template, an audit', async () => {
  await call(tab, 'POST', '/inbox', { kind: 'reply', text: 'Lena replied: yes please send it', lead_id: leads[1], client_id: clients.A });
  await call(tab, 'POST', '/inbox', { kind: 'feedback', text: 'Alex wants a shorter first line', client_id: clients.A });
  await call(tab, 'POST', '/templates', { kind: 'Welcome', title: 'Welcome note', owner: 'Tabish', body: 'Hi {first}, thanks for connecting.' });
  must(await call(tab, 'POST', '/audits', { lead_id: leads[5], fixes: ['Banner', 'Headline', 'About'], angle: 'Open with the price page' }), 'audit');
});

// ---- Save to UNS and Inspiration
await step('a Save to UNS button key and an Inspiration item', async () => {
  const k = must(await call(tab, 'POST', '/save-keys', { label: 'Local Chrome' }), 'key'); made.saveKey = k.j.key;
  const id = (n) => String((BigInt(Date.now() - n) << 22n) + BigInt(Math.floor(Math.random() * 4e6)));
  const r = await fetch(B + '/app/api/save/inspiration', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + k.j.key, origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop' }, body: JSON.stringify({ url: 'https://www.linkedin.com/feed/update/urn:li:activity:' + id(5000) + '/', author: 'Sample Author', text: 'A post we like, saved from LinkedIn.', tag: 'Hook' }) });
  if (r.status >= 300) throw new Error('save/inspiration gave ' + r.status + ' ' + (await r.text()).slice(0, 120));
});

// ---- sign-in doors: Google and LinkedIn, the launch site
await step('Google sign-in works for a founder (fake Google)', async () => {
  const s = await fetch(B + '/app/api/google/signin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1', 'cf-connecting-ip': '10.1.1.1' }, body: '{}' });
  const j = await s.json(); const gs = (s.headers.getSetCookie() || []).map((c) => c.split(';')[0]).find((c) => c.startsWith('uns_gs='));
  const u = new URL(j.url); u.searchParams.set('email', 'ali@example.test'); u.searchParams.set('sub', 'g-ali');
  const a = await fetch(u, { redirect: 'manual' }); const b = await fetch(a.headers.get('location'), { redirect: 'manual', headers: { cookie: gs } });
  if (!/\/app\/$/.test(b.headers.get('location') || '')) throw new Error('Google sign-in ended at ' + b.headers.get('location'));
});
await step('launch site: a signup on the launch list', async () => {
  if (!SITE) return;   // the launch site was not started
  const r = await fetch(SITE + '/launch/signup', { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE }, body: JSON.stringify({ email: 'first.signup@example.test', website: '' }) });
  if (r.status >= 300) throw new Error('signup gave ' + r.status);
});

// ---- report
const out = { at: new Date().toISOString(), steps, made };
writeFileSync(join(STATE, 'seed-report.json'), JSON.stringify(out, null, 2));
const bad = steps.filter((s) => !s.ok);
console.log('\nSEED DONE: ' + (steps.length - bad.length) + ' of ' + steps.length + ' steps worked.' + (bad.length ? ' Problems: ' + bad.map((b) => b.name).join('; ') : ''));

// ---- the guide for whoever uses the environment
const md = `# Local UNS environment (fake data, local only)

App ......... ${B}/app/        (sign-in page: ${B}/app/login.html)
Launch site . ${SITE}/
Fake LinkedIn ${LI}   (/_last shows the last request)
Fake Google .. ${GG}   (sign in with Google: the button sends you there; it signs in whoever the email matches)
Catcher ..... ${process.env.UNS_SINK}/_log  (every Discord alert and email the app sends; /_clear empties it)

Password for every local account: ${PW}
Founders: tabish (dev), ali, mehak. Contractor: contractor1. Lock test: lockme. Clients: cam (signed up), bea (setup link below), alex (private door link below).
Emails on file: tabish@example.test, ali@example.test, mehak@example.test, contractor@example.test, cam@example.test.

Client A (Alex Sample) private door link ..... ${made.doorA || '(not made)'}
Client B (Bea) setup link ................... ${made.beaSetup || '(not made)'}
Approval link (a post waiting for a yes) .... ${made.approvalLink || '(not made)'}
Save to UNS button key ...................... ${made.saveKey || '(not made)'}
Post ready for Publish now (client C) ....... ${made.publishNow || ''}
Post due for the automatic publish .......... ${made.autoPublish || ''}  (run the scheduler: GET ${B}/cdn-cgi/handler/scheduled)

Seed report: ${join(STATE, 'seed-report.json')}
`;
writeFileSync(join(STATE, 'LOCAL_ENV.md'), md);
