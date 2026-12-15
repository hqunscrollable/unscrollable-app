// 1.9.39 Feedback after an audit: a private link, one answer, the founders approve a quote and track the recommendation ask. Every name here is made up.
import { ok, done, login, call, sqlRows, B } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, meh = (await login('mehak')).cookie, con = await login('contractor1');
const ANS = (o = {}) => ({ score: 5, useful: ['video', 'fixes'], better: 'Nothing much <b>x</b>', quote: 'Clear and kind <script>x</script>', permission: 'name', ...o });
const pub = (m, path, body, h = {}) => fetch(B + '/app/api/feedback-link/' + path, { method: m, headers: { 'content-type': 'application/json', 'x-uns': '1', ...h }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (x) => { let j = null; try { j = await x.json(); } catch {} return { s: x.status, j }; });
const REC = 'https://www.linkedin.com/in/tabish-test/';
const lead = (await call(tab, 'POST', '/leads', { name: 'Feedback Lead ' + Date.now(), owner: 'Tabish', stage: 'audit' })).j.id;

// ---- 1. the profile link and the request message
let r = await call(tab, 'PUT', '/feedback-settings', { profile_link: 'https://evil.example/in/x' }); ok('a non LinkedIn link is refused', r.s === 400, r);
r = await call(tab, 'PUT', '/feedback-settings', { profile_link: 'javascript:alert(1)' }); ok('a javascript link is refused', r.s === 400, r);
r = await call(tab, 'PUT', '/feedback-settings', { profile_link: 'https://www.linkedin.com/in/x"onmouseover=1' }); ok('a link with a quote is refused', r.s === 400, r);
r = await call(tab, 'PUT', '/feedback-settings', { profile_link: 'https://www.linkedin.com/in/tabish-test/edit/forms/recommendation/request/' }); ok('the editing page (only works for its owner) is refused', r.s === 400, r);
r = await call(tab, 'PUT', '/feedback-settings', {}); ok('nothing to change is refused', r.s === 400, r);
r = await call(tab, 'PUT', '/feedback-settings', { rec_template: 5 }); ok('a template that is not text is refused', r.s === 400, r);
r = await call(tab, 'PUT', '/feedback-settings', { profile_link: REC }); ok('a LinkedIn profile link is saved', r.s === 200 && r.j.profile_link === REC && r.j.rec_template === '' && /\{name\}/.test(r.j.rec_template_default), r);
r = await call(meh, 'GET', '/feedback'); ok('each founder has their own settings (Mehak has none)', r.s === 200 && r.j.profile_link === '' && r.j.rec_template === '', r);
r = await call(tab, 'GET', '/feedback'); ok('Tabish sees his', r.s === 200 && r.j.profile_link === REC, r);
r = await call(tab, 'PUT', '/feedback-settings', { rec_template: 'Hey {name}, a favour please. {link}\u0000' + 'z'.repeat(2000) }); ok('his own template is saved, cleaned and cut', r.s === 200 && r.j.rec_template.startsWith('Hey {name}') && r.j.rec_template.length <= 700 && !r.j.rec_template.includes('\u0000'), r);
r = await call(tab, 'PUT', '/feedback-settings', { rec_template: 'Hey {name}, a favour please. {link}' }); ok('a short template is saved', r.s === 200 && r.j.rec_template === 'Hey {name}, a favour please. {link}', r);

// ---- 2. make a link
r = await call(tab, 'POST', '/feedback', { name: 'Dana Example', lead_id: lead });
ok('a link on our own address, with the DM message, both ways to recommend, and the LinkedIn request note', r.s === 200 && /^fb_/.test(r.j.id) && /^http.*\/app\/f\/fb_[0-9a-f]{48}$/.test(r.j.url) && r.j.url.startsWith(B) && r.j.message.includes(r.j.url) && r.j.message.includes(REC) && /notification/i.test(r.j.message) && r.j.message.startsWith('Hey Dana') && r.j.rec_request === 'Hey Dana, a favour please. ' + r.j.url, r);
const id = r.j.id, tk = r.j.url.split('/').pop();
r = await call(tab, 'POST', '/feedback', {}); ok('no name, lead or audit: refused', r.s === 400, r);
r = await call(tab, 'POST', '/feedback', { name: 'x', lead_id: 'l_nope' }); ok('an unknown lead is refused', r.s === 400, r);
r = await call(tab, 'POST', '/feedback', { name: 'x', doc_id: 'ad_nope' }); ok('an unknown audit is refused', r.s === 400, r);
r = await call(tab, 'POST', '/feedback', { lead_id: lead }); ok('the lead gives the name', r.s === 200 && /^Feedback Lead/.test(r.j.name), r);
r = await call(tab, 'POST', '/feedback', { name: 'N'.repeat(1000) }); ok('a long name is cut', r.s === 200 && r.j.name.length <= 80, r);
ok('the lead history says the link was made', sqlRows("SELECT COUNT(*) AS n FROM lead_events WHERE lead_id = '" + lead + "' AND detail = 'Feedback link made'")[0].n >= 2);

// ---- 3. the person's page and questions, no login
let p = await fetch(B + '/app/f/' + tk); const html = await p.text();
ok('the page opens with no login, noindex, no referrer leak', p.status === 200 && /text\/html/.test(p.headers.get('content-type')) && /noindex/.test(p.headers.get('x-robots-tag') || '') && /no-referrer/.test(html), p.status);
for (const bad of ['fb_' + '0'.repeat(48), 'fb_x', 'FB_' + tk.slice(3), tk + 'x', encodeURIComponent("fb_'; DROP TABLE audit_feedback;--"), 'ii_' + tk.slice(3)]) { p = await fetch(B + '/app/f/' + bad); ok('a wrong page link is 404: ' + bad.slice(0, 18), p.status === 404, p.status); }
r = await pub('GET', tk); ok('the questions come back with the name and the recommendation link, and nothing else', r.s === 200 && r.j.questions.length >= 5 && r.j.done === false && r.j.name === 'Dana Example' && r.j.profile_url === REC && r.j.by === 'Tabish' && !JSON.stringify(r.j).includes('Feedback Lead') && !('answers' in r.j), r);
ok('opens were counted', sqlRows("SELECT opens FROM audit_feedback WHERE id = '" + id + "'")[0].opens >= 1);
r = await pub('GET', 'fb_' + '0'.repeat(48)); ok('unknown token: 404', r.s === 404, r.s);
r = await pub('GET', 'bad'); ok('bad token shape: 404', r.s === 404, r.s);

// ---- 4. answering
r = await pub('POST', tk, { answers: { score: 0 } }); ok('a missing or bad score is refused in plain words', r.s === 400 && /1 to 5/.test(r.j.error), r);
r = await pub('POST', tk, { answers: ANS({ permission: 'yes please' }) }); ok('a made-up permission is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: ANS({ quote: '', permission: 'name' }) }); ok('yes to sharing with no line is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: ANS({ useful: ['hack'] }) }); ok('a made-up pick is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: ANS({ useful: Array(5000).fill('video') }) }); ok('a huge list of picks is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: ANS({ useful: [{ $ne: 1 }] }) }); ok('an object in a pick list is refused', r.s === 400, r);
r = await pub('POST', tk, { answers: 'text' }); ok('answers that are text are refused', r.s === 400, r);
r = await pub('POST', tk, {}, { 'x-uns': '' }); ok('no x-uns header: refused', r.s === 403, r.s);
r = await pub('POST', tk, { answers: ANS() }, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
r = await fetch(B + '/app/api/feedback-link/' + tk, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: '{"answers":"' + 'x'.repeat(150000) + '"}' }); ok('a huge body is 413', r.status === 413, r.status);
ok('nothing was saved by the bad tries', sqlRows("SELECT submitted_at FROM audit_feedback WHERE id = '" + id + "'")[0].submitted_at === null);
const [a, b] = await Promise.all([pub('POST', tk, { answers: ANS() }), pub('POST', tk, { answers: ANS() })]);
ok('two at once: exactly one wins', [a.s, b.s].sort().join() === '200,409', [a.s, b.s]);
ok('the winner gets the profile link for the thank-you screen', [a, b].some((x) => x.s === 200 && x.j.profile_url === REC));
r = await pub('POST', tk, { answers: ANS() }); ok('answering twice is refused', r.s === 409, r);
r = await pub('GET', tk); ok('after answering the page says done and shows no answers', r.s === 200 && r.j.done === true && !JSON.stringify(r.j).includes('Clear and kind'), r);
ok('the lead history says feedback came in', sqlRows("SELECT COUNT(*) AS n FROM lead_events WHERE lead_id = '" + lead + "' AND detail LIKE 'Feedback received (5 out of 5)%'")[0].n === 1);
{
  const l2 = (await call(tab, 'POST', '/feedback', { name: 'Break It' })).j, t2 = l2.url.split('/').pop();
  const raw = '{"__proto__":{"admin":true},"constructor":{"prototype":{"x":1}},"score":"4","useful":["other","other"],"useful_other":"<img src=x onerror=alert(1)>","quote":"ok","permission":"first","evil":"x"}';
  const rr = await fetch(B + '/app/api/feedback-link/' + t2, { method: 'POST', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: '{"answers":' + raw + '}' });
  const saved = JSON.parse(sqlRows("SELECT answers FROM audit_feedback WHERE id = '" + l2.id + "'")[0].answers || 'null');
  ok('odd keys are dropped, repeats collapse, a number as text is a number', rr.status === 200 && saved && !('admin' in saved) && !('evil' in saved) && saved.useful.join() === 'other' && saved.score === 4, saved);
  ok('a write-in is kept as plain text', saved.useful_other === '<img src=x onerror=alert(1)>', saved);
  ok('nothing leaked into the object prototype', ({}).admin === undefined && ({}).x === undefined);
  await call(tab, 'DELETE', '/feedback/' + l2.id);
}

// ---- 5. the founders see it, approve a quote, edit it, track the recommendation
r = await call(tab, 'GET', '/feedback'); const mine = r.j.feedback.find((x) => x.id === id);
ok('the list has the answers, the lead and the quote they may share', mine.answered && mine.score === 5 && mine.lead_id === lead && mine.quote.includes('<script>') && mine.shareable && mine.shareable.by === 'Dana Example' && mine.url.endsWith(tk), mine);
ok('founders get readable rows', mine.view.some((x) => x.label === 'Score' && x.text === '5 out of 5') && mine.view.some((x) => /helped/i.test(x.label)), mine.view);
ok('an answered one has no reminder for the form, but one for the recommendation', mine.reminder && !mine.reminder.includes('/app/f/') && mine.reminder.includes(REC), mine.reminder);
ok('the list carries the LinkedIn request note for each person', mine.rec_request.startsWith('Hey Dana') && mine.rec_request.includes(mine.url), mine.rec_request);
r = await call(tab, 'PATCH', '/feedback/' + id, { use_state: 'approved' }); ok('a quote with a yes can be approved', r.s === 200 && r.j.use_state === 'approved', r);
r = await call(tab, 'PATCH', '/feedback/' + id, { quote_final: 'Clear and kind.\u0000' + 'z'.repeat(2000) }); ok('the founders edit is cut and cleaned, the original stays', r.s === 200 && r.j.quote_final.length <= 600 && !r.j.quote_final.includes('\u0000') && r.j.quote.includes('<script>') && r.j.shareable.text.startsWith('Clear and kind.'), r);
r = await call(tab, 'PATCH', '/feedback/' + id, { use_state: 'bogus' }); ok('a made-up state is refused', r.s === 400, r);
r = await call(tab, 'PATCH', '/feedback/' + id, {}); ok('an empty change is refused', r.s === 400, r);
r = await call(tab, 'PATCH', '/feedback/' + id, { rec_state: 'asked' }); ok('recommendation asked', r.s === 200 && r.j.rec_state === 'asked' && r.j.rec_at, r);
r = await call(tab, 'PATCH', '/feedback/' + id, { rec_state: 'received', rec_text: 'Tabish was clear.' }); ok('recommendation received with its text', r.s === 200 && r.j.rec_state === 'received' && r.j.rec_text === 'Tabish was clear.' && r.j.reminder === '', r);
r = await call(tab, 'PATCH', '/feedback/' + id, { rec_state: 'maybe' }); ok('a made-up recommendation state is refused', r.s === 400, r);
ok('the lead history has the recommendation steps', sqlRows("SELECT COUNT(*) AS n FROM lead_events WHERE lead_id = '" + lead + "' AND detail IN ('Recommendation asked','Recommendation received')")[0].n === 2);
{
  const pr = (await call(tab, 'POST', '/feedback', { name: 'Pat Private' })).j, tp = pr.url.split('/').pop();
  await pub('POST', tp, { answers: ANS({ permission: 'private', quote: '' }) });
  r = await call(tab, 'PATCH', '/feedback/' + pr.id, { use_state: 'approved' }); ok('a private answer can never be approved', r.s === 409, r);
  const un = (await call(tab, 'POST', '/feedback', { name: 'Una Unanswered' })).j;
  r = await call(tab, 'PATCH', '/feedback/' + un.id, { use_state: 'approved' }); ok('an unanswered one can never be approved', r.s === 409, r);
  const g = (await call(tab, 'GET', '/feedback')).j.feedback; const priv = g.find((x) => x.id === pr.id);
  ok('private means no shareable quote', priv.shareable === null, priv);
  await call(tab, 'DELETE', '/feedback/' + pr.id); await call(tab, 'DELETE', '/feedback/' + un.id);
}
ok('the log has no link and no answers', sqlRows("SELECT COUNT(*) AS n FROM activity_log WHERE instr(detail, '" + tk + "') > 0 OR instr(detail, 'Clear and kind') > 0")[0].n === 0);

// ---- 6. who may do what
r = await call('', 'GET', '/feedback'); ok('signed out: 401', r.s === 401, r.s);
r = await call('', 'POST', '/feedback', {}); ok('signed out cannot make a link: 401', r.s === 401, r.s);
r = await call('', 'PUT', '/feedback-settings', { profile_link: REC }); ok('signed out cannot set the link: 401', r.s === 401, r.s);
for (const [m, pth, body] of [['GET', '/feedback'], ['POST', '/feedback', {}], ['PATCH', '/feedback/' + id, { use_state: 'hold' }], ['DELETE', '/feedback/' + id], ['PUT', '/feedback-settings', { profile_link: REC }]]) { r = await call(con.cookie, m, pth, body); ok('a contractor cannot ' + m + ' ' + pth.slice(0, 22) + ': 403', r.s === 403, r.s); }
r = await call(tab, 'POST', '/feedback', { name: 'x' }, { 'x-uns': null }); ok('no x-uns header: refused', r.s === 403 || r.s === 400, r.s);
r = await call(tab, 'POST', '/feedback', { name: 'x' }, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
const ct = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
for (const [m, pth] of [['GET', '/feedback'], ['POST', '/feedback'], ['PATCH', '/feedback/' + id], ['DELETE', '/feedback/' + id], ['PUT', '/feedback-settings']]) { r = await call('', m, pth, m === 'GET' || m === 'DELETE' ? undefined : {}, { authorization: 'Bearer ' + ct }); ok('a Claude token cannot ' + m + ' ' + pth.slice(0, 22), r.s === 401 || r.s === 403, r.s); }
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'PATCH', '/feedback/' + encodeURIComponent("x';--"), { use_state: 'hold' }); ok('a quoted id is 404', r.s === 404, r.s);
r = await call(tab, 'PATCH', '/feedback/fb_nope', { use_state: 'hold' }); ok('an unknown id is 404', r.s === 404, r.s);
r = await call('', 'GET', '/feedback/' + tk); ok('the token is not an id', r.s === 401, r.s);

// ---- 7. clearing the settings, delete ends the link
r = await call(tab, 'PUT', '/feedback-settings', { profile_link: '', rec_template: '' }); ok('the settings can be cleared', r.s === 200 && r.j.profile_link === '' && r.j.rec_template === '', r);
r = await call(tab, 'POST', '/feedback', { name: 'No Link' }); ok('with nothing saved the default note and a message with no profile link still work', r.s === 200 && /Hi No,/.test(r.j.rec_request) && r.j.rec_request.includes(r.j.url) && !r.j.message.includes('tap More') && /notification/i.test(r.j.message), r);
await call(tab, 'DELETE', '/feedback/' + r.j.id);
await call(tab, 'PUT', '/feedback-settings', { profile_link: REC });
r = await call(tab, 'DELETE', '/feedback/' + id); ok('deleted', r.s === 200, r);
r = await pub('GET', tk); ok('the link is dead', r.s === 404, r.s);
p = await fetch(B + '/app/f/' + tk); ok('the page link is dead too', p.status === 404, p.status);
r = await call(tab, 'DELETE', '/feedback/' + id); ok('delete again is 404', r.s === 404, r.s);
await call(tab, 'PUT', '/feedback-settings', { profile_link: '' });
done('audit feedback');
