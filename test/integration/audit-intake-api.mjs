// 1.9.36 The audit intake form: a private link for a lead, one submission, answers for the founders only. Every name here is made up.
import { ok, done, login, call, sqlRows, B } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, meh = (await login('mehak')).cookie, con = await login('contractor1');
const ANS = () => ({ name: 'Dana <b>Example</b>', profile_url: 'https://www.linkedin.com/in/dana-example/', intent: ['audit', 'auditor'], goal: ['clients', 'known'], reach: ['founders', 'other'], reach_other: 'Fintech CTOs', offer: ['services'], feel: 2, tried: ['posting'], stuck: ['time'], headline_now: 'Head of Eng', proud: 'A <script>x</script> post', contact: 'dana@example.com' });
const pub = (m, path, body, h = {}) => fetch(B + '/app/api/intake-link/' + path, { method: m, headers: { 'content-type': 'application/json', 'x-uns': '1', ...h }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (x) => { let j = null; try { j = await x.json(); } catch {} return { s: x.status, j }; });
const lead = (await call(tab, 'POST', '/leads', { name: 'Intake Lead ' + Date.now(), owner: 'Tabish', stage: 'sent' })).j.id;

// ---- 1. founders make a link
let r = await call(tab, 'POST', '/audit-intakes', { name: 'Dana Example', lead_id: lead });
ok('a link on our own address with a short message', r.s === 200 && /^ii_/.test(r.j.id) && /^http.*\/app\/i\/ii_[0-9a-f]{48}$/.test(r.j.url) && r.j.url.startsWith(B) && r.j.message.includes(r.j.url) && r.j.message.startsWith('Hey Dana'), r);
const id = r.j.id, tk = r.j.url.split('/').pop();
r = await call(tab, 'POST', '/audit-intakes', {}); ok('a link with no name still works (the lead gives it)', r.s === 200, r);
r = await call(tab, 'POST', '/audit-intakes', { name: 'x', lead_id: 'l_nope' }); ok('an unknown lead is refused', r.s === 400, r);
r = await call(tab, 'POST', '/audit-intakes', { name: 'N'.repeat(1000) }); ok('a long name is cut', r.s === 200 && (await call(tab, 'GET', '/audit-intakes')).j.intakes.every((x) => x.name.length <= 80));

for (const f of ['intake-link.js', 'intake-link.css', 'intake-mark-on-brand.svg', 'intake-mark-on-white.svg']) { const x = await fetch(B + '/app/' + f); ok('the page file ' + f + ' opens with no login', x.status === 200 && (await x.arrayBuffer()).byteLength > 100, x.status); }
// ---- 2. the lead's page and questions, no login
let p = await fetch(B + '/app/i/' + tk); const html = await p.text();
ok('the page opens with no login, noindex, no referrer leak', p.status === 200 && /text\/html/.test(p.headers.get('content-type')) && /noindex/.test(p.headers.get('x-robots-tag') || '') && /no-referrer/.test(html), p.status);
for (const bad of ['ii_' + '0'.repeat(48), 'ii_x', 'II_' + tk.slice(3), tk + 'x', encodeURIComponent("ii_'; DROP TABLE audit_intakes;--"), 'ad_' + tk.slice(3)]) { p = await fetch(B + '/app/i/' + bad); ok('a wrong page link is 404: ' + bad.slice(0, 18), p.status === 404, p.status); }
r = await pub('GET', tk); ok('the questions come back, with the name we put in, and no one else\'s data', r.s === 200 && r.j.questions.length >= 6 && r.j.done === false && r.j.name === 'Dana Example' && !JSON.stringify(r.j).includes('Intake Lead') && !JSON.stringify(r.j).includes(lead), r);
ok('the questions carry the multi choices, limits and the auditor address', r.j.questions.some((q) => q.key === 'intent' && q.type === 'multi' && q.max === 3 && q.choices.length >= 4) && r.j.questions.some((q) => q.type === 'scale' && q.lo) && r.j.auditor === 'https://rungcheck.tabishhassan.com', r.j);
ok('opens were counted', sqlRows("SELECT opens FROM audit_intakes WHERE id = '" + id + "'")[0].opens >= 1);
r = await pub('GET', 'ii_' + '0'.repeat(48)); ok('unknown token: 404', r.s === 404, r.s);
r = await pub('GET', 'bad'); ok('bad token shape: 404', r.s === 404, r.s);

// ---- 3. answering
r = await pub('POST', tk, { answers: { name: '', profile_url: 'x' } }); ok('missing answers are refused in plain words', r.s === 400 && /answer|LinkedIn/i.test(r.j.error), r);
r = await pub('POST', tk, { answers: { ...ANS(), profile_url: 'https://evil.example/in/x' } }); ok('a non LinkedIn link is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: { ...ANS(), goal: ['hack'] } }); ok('a made-up goal is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: { ...ANS(), goal: 'clients' } }); ok('a multi answer that is plain text is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: { ...ANS(), goal: Array(5000).fill('clients') } }); ok('a huge list of picks is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: { ...ANS(), intent: ['audit', 'auditor', 'diy', 'looking'] } }); ok('more picks than the limit are refused', r.s === 400, r);
r = await pub('POST', tk, { answers: { ...ANS(), intent: [] } }); ok('no pick on a required multi question is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: { ...ANS(), feel: 9 } }); ok('a scale answer outside 1 to 5 is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: { ...ANS(), goal: [{ $ne: 1 }] } }); ok('an object in a pick list is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: 'text' }); ok('answers that are text are refused', r.s === 400, r);
r = await pub('POST', tk, {}, { 'x-uns': '' }); ok('no x-uns header: refused', r.s === 403, r.s);
r = await pub('POST', tk, { answers: ANS() }, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
r = await fetch(B + '/app/api/intake-link/' + tk, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: '{"answers":"' + 'x'.repeat(150000) + '"}' }); ok('a huge body is 413', r.status === 413, r.status);
ok('nothing was saved by the bad tries', sqlRows("SELECT submitted_at FROM audit_intakes WHERE id = '" + id + "'")[0].submitted_at === null);
const [a, b] = await Promise.all([pub('POST', tk, { answers: ANS() }), pub('POST', tk, { answers: ANS() })]);
ok('two at once: exactly one wins', [a.s, b.s].sort().join() === '200,409', [a.s, b.s]);
r = await pub('POST', tk, { answers: ANS() }); ok('answering twice is refused', r.s === 409, r);
r = await pub('GET', tk); ok('after answering the page says it is done and shows no answers', r.s === 200 && r.j.done === true && !JSON.stringify(r.j).includes('Fintech') && !JSON.stringify(r.j).includes('dana@example.com'), r);

// ---- 3b. break-it pass on a second link: odd keys, repeats, write-ins that look like code
{
  const l2 = (await call(tab, 'POST', '/audit-intakes', { name: 'Break It' })).j, t2 = l2.url.split('/').pop();
  const raw = '{"__proto__":{"admin":true},"constructor":{"prototype":{"x":1}},"name":"Rae","profile_url":"https://www.linkedin.com/in/rae/","intent":["audit","audit","audit"],"goal":["clients"],"reach":["other"],"reach_other":"<img src=x onerror=alert(1)>","stuck":["time"],"stuck_other":"ignored because Other was not picked","feel":"4","evil":{"a":1}}';
  const rr = await fetch(B + '/app/api/intake-link/' + t2, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: '{"answers":' + raw + '}' });
  const saved = JSON.parse(sqlRows("SELECT answers FROM audit_intakes WHERE id = '" + l2.id + "'")[0].answers || 'null');
  ok('odd keys (__proto__, constructor, unknown) are dropped, repeats collapse, a number as text is a number', rr.status === 200 && saved && !('admin' in saved) && !('evil' in saved) && !Object.prototype.hasOwnProperty.call(saved, 'constructor') && saved.intent.join() === 'audit' && saved.feel === 4, saved);
  ok('a write-in is kept as plain text, and dropped when Other was not picked', saved.reach_other === '<img src=x onerror=alert(1)>' && !('stuck_other' in saved), saved);
  ok('nothing leaked into the object prototype', ({}).admin === undefined && ({}).x === undefined);
  await call(tab, 'DELETE', '/audit-intakes/' + l2.id);
}

// ---- 4. the founders see the answers; they are plain text
r = await call(tab, 'GET', '/audit-intakes'); const mine = r.j.intakes.find((x) => x.id === id);
ok('the list has the answers, the link and the lead', r.s === 200 && mine.submitted_at && mine.answers.name === 'Dana <b>Example</b>' && mine.answers.proud.includes('<script>') && mine.lead_id === lead && mine.url.endsWith(tk) && !('evil' in mine.answers), mine);
ok('founders get a readable view and the start of the audit form', mine.view.some((x) => x.label === 'Here for' && /Ladder/.test(x.text)) && mine.view.some((x) => x.label === 'Wants to reach' && x.text.includes('Fintech CTOs')) && mine.doc.person.name === 'Dana <b>Example</b>' && mine.doc.big_point.text.includes('More inbound clients'), mine.view);
ok('an unopened one shows no answers', r.j.intakes.some((x) => x.id !== id && !x.submitted_at && x.answers === null));
r = await call(tab, 'GET', '/audit-intakes/' + id); ok('one intake can be read', r.s === 200 && r.j.answers.goal.join() === 'clients,known', r.s);
ok('the log has no link and no answers', sqlRows("SELECT COUNT(*) AS n FROM activity_log WHERE instr(detail, '" + tk + "') > 0 OR instr(detail, 'Fintech') > 0")[0].n === 0);

// ---- 5. who may do what
r = await call('', 'GET', '/audit-intakes'); ok('signed out: 401', r.s === 401, r.s);
r = await call('', 'POST', '/audit-intakes', {}); ok('signed out cannot make a link: 401', r.s === 401, r.s);
r = await call(con.cookie, 'GET', '/audit-intakes'); ok('a contractor cannot read the answers: 403', r.s === 403, r.s);
r = await call(con.cookie, 'POST', '/audit-intakes', {}); ok('a contractor cannot make a link: 403', r.s === 403, r.s);
r = await call(con.cookie, 'DELETE', '/audit-intakes/' + id); ok('a contractor cannot delete: 403', r.s === 403, r.s);
r = await call(tab, 'POST', '/audit-intakes', {}, { 'x-uns': null }); ok('no x-uns header: refused', r.s === 403 || r.s === 400, r.s);
r = await call(tab, 'POST', '/audit-intakes', {}, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
const ct = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
for (const [m, pth] of [['GET', '/audit-intakes'], ['POST', '/audit-intakes'], ['GET', '/audit-intakes/' + id], ['DELETE', '/audit-intakes/' + id]]) { r = await call('', m, pth, m === 'POST' ? {} : undefined, { authorization: 'Bearer ' + ct }); ok('a Claude token cannot ' + m + ' ' + pth.slice(0, 22), r.s === 403 || r.s === 404, r.s); }
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(meh, 'GET', '/audit-intakes/' + id); ok('any founder can read', r.s === 200, r.s);
r = await call(tab, 'GET', '/audit-intakes/' + encodeURIComponent("x';--")); ok('a quoted id is 404', r.s === 404, r.s);
r = await call(tab, 'GET', '/audit-intakes/ii_nope'); ok('an unknown id is 404', r.s === 404, r.s);
r = await call('', 'GET', '/audit-intakes/' + tk); ok('the token is not an id', r.s === 401, r.s);

// ---- 6. delete ends the link
r = await call(tab, 'DELETE', '/audit-intakes/' + id); ok('deleted', r.s === 200, r);
r = await pub('GET', tk); ok('the link is dead', r.s === 404, r.s);
p = await fetch(B + '/app/i/' + tk); ok('the page link is dead too', p.status === 404, p.status);
r = await call(tab, 'DELETE', '/audit-intakes/' + id); ok('delete again is 404', r.s === 404, r.s);
done('audit intake');
