// 1.9.36 Billing: client plans, invoices with a UNS PDF and a private link, payments, expenses, the month in numbers, and the client's own Invoices tab.
// Written before the server code. Every name and amount here is made up.
import { ok, done, login, call, sqlRows, B } from '../helpers.mjs';
const tab = (await login('tabish')).cookie, meh = (await login('mehak')).cookie, ali = (await login('ali')).cookie, con = await login('contractor1');
const raw = async (path, headers = {}, method = 'GET') => { const x = await fetch(B + path, { method, headers, redirect: 'manual' }); const b = Buffer.from(await x.arrayBuffer()); return { s: x.status, h: x.headers, b }; };
const stamp = Date.now();
const T0 = (await call(tab, 'GET', '/billing')).j.today;   // the app's own today (its time zone), so the day sums below match the server
const day = (n) => new Date(Date.parse(T0 + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const mkClient = async (name) => (await call(tab, 'POST', '/clients', { name: name + ' ' + stamp, company: 'Co <i>' + name + '</i>', owner: 'Tabish' })).j.id;
const cid = await mkClient('Bill Client'), other = await mkClient('Other Bill Client');
const ITEMS = () => [{ desc: 'LinkedIn management, December', qty: 1, amount: '1500' }, { desc: 'Extra banner <b>x</b>', qty: 2, amount: '75.25' }];
const mk = async (o = {}) => call(tab, 'POST', '/billing/invoices', { client_id: cid, issued: day(-20), due: day(-6), currency: 'USD', items: ITEMS(), note: 'Thanks', ...o });
let r;

// ---- 1. who may use it
const ct = (await call(tab, 'POST', '/admin/claude-token', { minutes: 30, write: true })).j.token;
const WAYS = [['GET', '/billing'], ['PUT', '/billing/plans/' + cid, { amount: '1', currency: 'USD', day: 1 }], ['POST', '/billing/invoices', { client_id: cid, items: ITEMS() }], ['GET', '/billing/invoices/iv_x'],
  ['POST', '/billing/invoices/x/send', {}], ['POST', '/billing/invoices/x/payments', { amount: '1', method: 'bank' }], ['GET', '/billing/expenses'], ['POST', '/billing/expenses', { amount: '1' }]];
for (const [m, p, b] of WAYS) {
  r = await call('', m, p, b); ok('signed out ' + m + ' ' + p.slice(0, 28) + ' is 401', r.s === 401, r.s);
  r = await call('uns_app=' + 'c'.repeat(64), m, p, b); ok('a made-up session ' + m + ' ' + p.slice(0, 28) + ' is 401', r.s === 401, r.s);
  r = await call(con.cookie, m, p, b); ok('a contractor ' + m + ' ' + p.slice(0, 28) + ' is 403', r.s === 403, r.s);
  r = await call('', m, p, b, { authorization: 'Bearer ' + ct }); ok('a Claude token ' + m + ' ' + p.slice(0, 28) + ' is 403 or 404', r.s === 403 || r.s === 404, r.s);
}
await call(tab, 'POST', '/admin/claude-token/revoke');
r = await call(tab, 'POST', '/billing/invoices', { client_id: cid, items: ITEMS() }, { 'x-uns': null }); ok('no x-uns header is refused', r.s === 403 || r.s === 400, r.s);
r = await call(tab, 'POST', '/billing/invoices', { client_id: cid, items: ITEMS() }, { origin: 'https://evil.example' }); ok('a foreign origin is refused', r.s === 403, r.s);
r = await call(meh, 'GET', '/billing'); ok('any founder can open Billing', r.s === 200, r.s);
r = await call(ali, 'GET', '/billing'); ok('Ali too', r.s === 200, r.s);

// ---- 2. the plan
r = await call(tab, 'PUT', '/billing/plans/' + cid, { amount: '1500', currency: 'usd', day: 5, start: day(-30), note: 'Retainer <b>x</b>' });
ok('a plan is saved', r.s === 200 && r.j.amount_cents === 150000 && r.j.currency === 'USD' && r.j.day === 5, r);
r = await call(tab, 'GET', '/billing'); const pl = r.j.plans.find((p) => p.client_id === cid);
ok('the plan shows with the client name, the note as plain text', pl && pl.amount_cents === 150000 && pl.note === 'Retainer <b>x</b>' && /^Bill Client/.test(pl.client_name), pl);
for (const [why, b] of [['day 31', { amount: '1', currency: 'USD', day: 31 }], ['currency', { amount: '1', currency: 'JPY', day: 5 }], ['negative', { amount: '-1', currency: 'USD', day: 5 }], ['text amount', { amount: 'lots', currency: 'USD', day: 5 }], ['bad date', { amount: '1', currency: 'USD', day: 5, start: '2026-02-30' }], ['empty', {}]]) {
  r = await call(tab, 'PUT', '/billing/plans/' + cid, b); ok('a bad plan is 400: ' + why, r.s === 400, r);
}
r = await call(tab, 'PUT', '/billing/plans/c_nope', { amount: '1', currency: 'USD', day: 5 }); ok('a plan for an unknown client is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', '/billing/plans/' + encodeURIComponent("x'; DROP TABLE invoices;--"), { amount: '1', currency: 'USD', day: 5 }); ok('a client id with quote marks is 404', r.s === 404, r.s);
r = await call(tab, 'PUT', '/billing/plans/' + cid, { amount: '1500', currency: 'USD', day: 5 }, {}, 'not json'); ok('a body that is not JSON is 400', r.s === 400, r.s);

// ---- 3. making an invoice
r = await call(tab, 'POST', '/billing/invoices', { client_id: cid }); const fromPlan = r.j;
ok('with a plan and no lines, the invoice comes from the plan: a draft with the retainer line', r.s === 200 && fromPlan.status === 'draft' && fromPlan.total_cents === 150000 && fromPlan.items.length === 1 && /Monthly retainer/.test(fromPlan.items[0].desc) && fromPlan.currency === 'USD' && /^UNS-\d{4,}$/.test(fromPlan.number), r);
ok('the dates default to today and two weeks on', fromPlan.issued && fromPlan.due > fromPlan.issued, fromPlan);
r = await mk(); const inv = r.j;
ok('an invoice with lines: draft, numbered, totalled in cents, with a link and a message', r.s === 200 && inv.status === 'draft' && inv.total_cents === 150000 + 15050 && /^UNS-\d{4,}$/.test(inv.number) && /^iv_[0-9a-f]{48}$/.test(inv.url.split('/').pop()) && inv.url.startsWith(B + '/app/v/iv_') && inv.message.includes(inv.url) && inv.message.includes(inv.number), r);
const n1 = +fromPlan.number.slice(4), n2 = +inv.number.slice(4); ok('numbers run on in order', n2 === n1 + 1, [fromPlan.number, inv.number]);
ok('HTML in a line stays as text', inv.items[1].desc === 'Extra banner <b>x</b>', inv.items);
r = await call(tab, 'POST', '/billing/invoices', { client_id: other, items: ITEMS() }); ok('a client with no plan can still be billed with lines', r.s === 200, r);
r = await call(tab, 'POST', '/billing/invoices', { client_id: await mkClient('No Plan') }); ok('no plan and no lines is 400', r.s === 400, r);
r = await call(tab, 'POST', '/billing/invoices', { client_id: 'c_nope', items: ITEMS() }); ok('an unknown client is 404', r.s === 404, r.s);
r = await call(tab, 'POST', '/billing/invoices', { items: ITEMS() }); ok('no client is 400 or 404', r.s === 400 || r.s === 404, r.s);
r = await call(tab, 'POST', '/billing/invoices', { client_id: { $ne: 1 }, items: ITEMS() }); ok('a client id that is not text is refused', r.s === 400 || r.s === 404, r.s);
for (const [why, o] of [['no lines', { items: [] }], ['text amount', { items: [{ desc: 'x', qty: 1, amount: 'abc' }] }], ['negative', { items: [{ desc: 'x', qty: 1, amount: '-5' }] }], ['zero total', { items: [{ desc: 'x', qty: 1, amount: '0' }] }], ['due before issued', { issued: day(0), due: day(-3) }], ['bad currency', { currency: 'BTC' }], ['25 lines', { items: new Array(25).fill({ desc: 'x', qty: 1, amount: '1' }) }]]) {
  r = await mk(o); ok('a bad invoice is 400: ' + why, r.s === 400, r);
}
r = await mk({ status: 'paid', paid_cents: 999999, number: 'UNS-9999', token: 'iv_' + 'a'.repeat(48), id: 'inv_evil', sent_at: '2020-01-01', opens: 50 });
ok('the status, paid amount, number, link and id cannot be set from the request', r.s === 200 && r.j.status === 'draft' && r.j.paid_cents === 0 && r.j.number !== 'UNS-9999' && r.j.url.split('/').pop() !== 'iv_' + 'a'.repeat(48) && r.j.id !== 'inv_evil', r);
r = await mk({ items: [{ desc: '<img src=x onerror=alert(1)> ' + 'long '.repeat(200), qty: 1, amount: '5' }], note: 'n'.repeat(9000) });
ok('long text is cut and HTML stays as text', r.s === 200 && r.j.items[0].desc.length <= 200 && r.j.items[0].desc.startsWith('<img src=x') && r.j.note.length <= 1000, r.s);
const many = await Promise.all(Array.from({ length: 8 }, () => mk()));
const nums = many.map((x) => x.j && x.j.number);
ok('eight invoices made at once all work and every number is different', many.every((x) => x.s === 200) && new Set(nums).size === 8, [many.map((x) => x.s), nums]);
const seq = nums.map((n) => +n.slice(4)).sort((a, b) => a - b); ok('and the numbers have no gaps between them', seq.every((n, i) => i === 0 || n === seq[i - 1] + 1), seq);

// ---- 4. a draft is private
let p = await raw('/app/v/' + inv.url.split('/').pop()); ok('the link of a draft is not found', p.s === 404, p.s);
const dt = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url.split('#')[1], dt2 = (await call(tab, 'POST', '/clients/' + other + '/door', {})).j.url.split('#')[1];
const door = (t, path, extra = {}) => call('', 'GET', '/door' + path, undefined, { 'x-door': t, ...extra });
r = await door(dt, '/invoices'); ok('the client does not see a draft', r.s === 200 && Array.isArray(r.j.invoices) && !r.j.invoices.some((x) => x.number === inv.number), r);

// ---- 5. editing and sending
r = await call(tab, 'PUT', '/billing/invoices/' + inv.id, { issued: day(-20), due: day(-6), currency: 'USD', items: [{ desc: 'Retainer', qty: 1, amount: '2000' }], note: 'Edited' });
ok('a draft can be edited', r.s === 200 && r.j.total_cents === 200000 && r.j.note === 'Edited' && r.j.number === inv.number && r.j.url === inv.url, r);
r = await call(tab, 'PUT', '/billing/invoices/' + inv.id, { items: [] }); ok('a bad edit is 400', r.s === 400, r.s);
r = await call(tab, 'PUT', '/billing/invoices/iv_nope', { issued: day(0), due: day(5), currency: 'USD', items: ITEMS() }); ok('editing an unknown invoice is 404', r.s === 404, r.s);
r = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/payments', { amount: '10', method: 'bank' }); ok('a draft cannot take a payment', r.s === 409, r);
r = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/send', {}); ok('sending works and the invoice is now overdue because its due date is past', r.s === 200 && r.j.status === 'overdue' && r.j.days_late === 6 && r.j.sent_at, r);
r = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/send', {}); ok('sending twice is 409', r.s === 409, r);
r = await call(tab, 'PUT', '/billing/invoices/' + inv.id, { issued: day(-20), due: day(-6), currency: 'USD', items: ITEMS() }); ok('a sent invoice can no longer be edited', r.s === 409, r);
r = await call(tab, 'DELETE', '/billing/invoices/' + inv.id); ok('a sent invoice cannot be deleted', r.s === 409, r);
const dr = (await mk()).j; r = await call(tab, 'DELETE', '/billing/invoices/' + dr.id); ok('a draft can be deleted', r.s === 200, r);
r = await call(tab, 'GET', '/billing/invoices/' + dr.id); ok('and it is gone', r.s === 404, r.s);
r = await call(tab, 'DELETE', '/billing/invoices/' + dr.id); ok('deleting twice is 404', r.s === 404, r.s);

// ---- 6. the public link
const tk = inv.url.split('/').pop();
p = await raw('/app/v/' + tk);
ok('the link gives a PDF with no sign-in', p.s === 200 && /application\/pdf/.test(p.h.get('content-type')) && p.b.subarray(0, 5).toString() === '%PDF-', p.s);
ok('it is private: noindex, no cache, inline', /noindex/.test(p.h.get('x-robots-tag') || '') && /no-store|private/.test(p.h.get('cache-control') || '') && /inline/.test(p.h.get('content-disposition') || ''), [...p.h.entries()]);
const text = p.b.toString('latin1');
ok('the PDF has the number, the amount and the retainer line', text.includes(inv.number) && text.includes('USD 2,000.00') && text.includes('Retainer'));
ok('the opening was counted', sqlRows("SELECT opens FROM invoices WHERE id = '" + inv.id + "'")[0].opens >= 1);
for (const bad of ['iv_' + '0'.repeat(48), 'iv_short', 'IV_' + tk.slice(3), tk + 'x', tk.slice(0, -1), encodeURIComponent("iv_'; DROP TABLE invoices;--"), '..%2f..%2fdata', 'ad_' + tk.slice(3)]) {
  p = await raw('/app/v/' + bad); ok('a wrong link is 404: ' + bad.slice(0, 20), p.s === 404, p.s);
}
p = await raw('/app/v/' + tk, {}, 'POST'); ok('a POST to the link is refused', p.s === 404 || p.s === 405, p.s);
p = await raw('/app/v/'); ok('no token is 404', p.s === 404, p.s);

// ---- 7. payments
r = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/payments', { amount: '500', method: 'wise', date: day(-2), note: 'Ref <b>1</b>' });
ok('a part payment is recorded and the invoice is overdue with the balance left', r.s === 200 && r.j.paid_cents === 50000 && r.j.balance_cents === 150000 && r.j.status === 'overdue' && r.j.payments.length === 1 && r.j.payments[0].note === 'Ref <b>1</b>', r);
const payId = r.j.payments[0].id;
for (const [why, b] of [['zero', { amount: '0', method: 'bank' }], ['negative', { amount: '-5', method: 'bank' }], ['text', { amount: 'x', method: 'bank' }], ['method', { amount: '5', method: 'cheque' }], ['future date', { amount: '5', method: 'bank', date: day(30) }], ['bad date', { amount: '5', method: 'bank', date: '2026-13-01' }], ['more than is owed', { amount: '1500.01', method: 'bank' }], ['empty', {}]]) {
  r = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/payments', b); ok('a bad payment is refused: ' + why, r.s === 400 || r.s === 409, r);
}
r = await call(tab, 'GET', '/billing/invoices/' + inv.id); ok('and none of those changed anything', r.j.paid_cents === 50000 && r.j.payments.length === 1, r.j.paid_cents);
const key = 'k' + stamp + 'abcdefghijklmnop';
const a1 = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/payments', { amount: '100', method: 'bank' }, { 'x-uns-key': key }), a2 = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/payments', { amount: '100', method: 'bank' }, { 'x-uns-key': key });
ok('a payment sent twice with one key is recorded once', a1.s === 200 && a2.s === 200 && a2.h.get('x-uns-replay') === '1' && (await call(tab, 'GET', '/billing/invoices/' + inv.id)).j.paid_cents === 60000);
const race = await Promise.all(Array.from({ length: 8 }, () => call(tab, 'POST', '/billing/invoices/' + inv.id + '/payments', { amount: '1000', method: 'bank' })));
const good = race.filter((x) => x.s === 200).length, after = (await call(tab, 'GET', '/billing/invoices/' + inv.id)).j;
ok('eight payments at once of the full balance: only one fits and the invoice is never overpaid', good === 1 && after.paid_cents === 160000 && after.paid_cents <= after.total_cents, [good, after.paid_cents]);
r = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/payments', { amount: '400', method: 'stripe' }); ok('the rest is paid and the invoice is paid', r.s === 200 && r.j.status === 'paid' && r.j.balance_cents === 0, r);
r = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/payments', { amount: '1', method: 'bank' }); ok('a paid invoice takes no more', r.s === 409 || r.s === 400, r);
r = await call(tab, 'DELETE', '/billing/invoices/' + inv.id + '/payments/' + payId); ok('a wrong payment can be removed', r.s === 200 && r.j.paid_cents === 150000 && r.j.status === 'overdue', r);
r = await call(tab, 'DELETE', '/billing/invoices/' + inv.id + '/payments/' + payId); ok('removing it twice is 404', r.s === 404, r.s);
r = await call(tab, 'DELETE', '/billing/invoices/' + fromPlan.id + '/payments/' + payId); ok('a payment cannot be removed through another invoice', r.s === 404, r.s);
r = await call(tab, 'POST', '/billing/invoices/iv_nope/payments', { amount: '5', method: 'bank' }); ok('a payment on an unknown invoice is 404', r.s === 404, r.s);

// ---- 8. void
const v = (await mk({ issued: day(0), due: day(14) })).j; await call(tab, 'POST', '/billing/invoices/' + v.id + '/send', {});
const vtk = v.url.split('/').pop();
r = await call(tab, 'POST', '/billing/invoices/' + v.id + '/void', {}); ok('a sent invoice with no payments can be voided', r.s === 200 && r.j.status === 'void', r);
p = await raw('/app/v/' + vtk); ok('the link of a void invoice is not found', p.s === 404, p.s);
r = await call(tab, 'POST', '/billing/invoices/' + v.id + '/payments', { amount: '5', method: 'bank' }); ok('a void invoice takes no payment', r.s === 409, r);
r = await call(tab, 'POST', '/billing/invoices/' + v.id + '/send', {}); ok('a void invoice cannot be sent again', r.s === 409, r);
r = await call(tab, 'POST', '/billing/invoices/' + inv.id + '/void', {}); ok('an invoice with payments cannot be voided', r.s === 409, r);
const vn = (await call(tab, 'GET', '/billing')).j.invoices.find((x) => x.id === v.id); ok('a void invoice keeps its number in the list', vn && vn.status === 'void' && vn.number === v.number, vn);

// ---- 9. the client's own tab
const sent2 = (await mk({ issued: day(0), due: day(14), items: [{ desc: 'Fresh', qty: 1, amount: '300' }] })).j; await call(tab, 'POST', '/billing/invoices/' + sent2.id + '/send', {});
const foreign = (await call(tab, 'POST', '/billing/invoices', { client_id: other, issued: day(0), due: day(14), items: [{ desc: 'Other client work', qty: 1, amount: '999' }] })).j; await call(tab, 'POST', '/billing/invoices/' + foreign.id + '/send', {});
r = await door(dt, '/invoices'); const mine = r.j.invoices || [];
ok('the client sees their sent invoices with status and amounts', r.s === 200 && mine.some((x) => x.number === inv.number) && mine.some((x) => x.number === sent2.number), r);
ok('and not drafts, void invoices or another client\'s', !mine.some((x) => x.number === v.number || x.number === foreign.number || x.number === fromPlan.number), mine.map((x) => x.number));
ok('no tokens, no internal notes, no other client names in what the client gets', !JSON.stringify(r.j).includes('iv_') && !JSON.stringify(r.j).includes('Other Bill Client') && !/created_by/.test(JSON.stringify(r.j)), r.j);
let dp = await fetch(B + '/app/api/door/invoices/' + inv.id + '/pdf', { headers: { 'x-door': dt, 'x-uns': '1' } }); const dpb = Buffer.from(await dp.arrayBuffer());
ok('the client opens their own invoice as a PDF', dp.status === 200 && dpb.subarray(0, 5).toString() === '%PDF-' && /noindex/.test(dp.headers.get('x-robots-tag') || ''), dp.status);
dp = await fetch(B + '/app/api/door/invoices/' + foreign.id + '/pdf', { headers: { 'x-door': dt, 'x-uns': '1' } }); ok('but not another client\'s invoice', dp.status === 404, dp.status);
dp = await fetch(B + '/app/api/door/invoices/' + dr.id + '/pdf', { headers: { 'x-door': dt, 'x-uns': '1' } }); ok('nor a deleted one', dp.status === 404, dp.status);
dp = await fetch(B + '/app/api/door/invoices/' + v.id + '/pdf', { headers: { 'x-door': dt, 'x-uns': '1' } }); ok('nor a void one', dp.status === 404, dp.status);
dp = await fetch(B + '/app/api/door/invoices/' + fromPlan.id + '/pdf', { headers: { 'x-door': dt, 'x-uns': '1' } }); ok('nor a draft', dp.status === 404, dp.status);
r = await door(dt2, '/invoices'); ok('the other client sees only theirs', r.s === 200 && r.j.invoices.some((x) => x.number === foreign.number) && !r.j.invoices.some((x) => x.number === inv.number), r.j.invoices && r.j.invoices.map((x) => x.number));
r = await door('cd_' + '0'.repeat(64), '/invoices'); ok('a wrong door token gets nothing', r.s === 401 || r.s === 404 || r.s === 429, r.s);
r = await door('', '/invoices'); ok('no token and no sign-in gets nothing', r.s === 401, r.s);
for (const [m, pth, b] of [['GET', '/billing'], ['POST', '/billing/invoices', { client_id: cid, items: ITEMS() }], ['POST', '/billing/invoices/' + sent2.id + '/payments', { amount: '1', method: 'bank' }], ['PUT', '/billing/plans/' + cid, { amount: '1', currency: 'USD', day: 1 }]]) {
  r = await call('', m, pth, b, { 'x-door': dt }); ok('a client door cannot use ' + m + ' ' + pth.slice(0, 30), r.s === 401 || r.s === 403 || r.s === 404, r.s);
}
r = await call('', 'POST', '/door/invoices/' + sent2.id + '/payments', { amount: '1', method: 'bank' }, { 'x-door': dt }); ok('a client cannot mark their own invoice paid', r.s === 404 || r.s === 405, r.s);
await call(tab, 'POST', '/billing/invoices/' + sent2.id + '/void', {}); await call(tab, 'POST', '/billing/invoices/' + foreign.id + '/void', {});

// ---- 10. expenses
r = await call(tab, 'POST', '/billing/expenses', { date: day(-1), amount: '19.99', currency: 'USD', category: 'tools', vendor: 'Canva <b>x</b>', paid_by: 'Tabish', note: 'monthly' });
ok('an expense is saved', r.s === 200 && r.j.amount_cents === 1999 && r.j.vendor === 'Canva <b>x</b>' && r.j.paid_by === 'Tabish', r);
const exId = r.j.id;
for (const [why, b] of [['zero', { amount: '0' }], ['category', { category: 'yachts' }], ['payer', { paid_by: 'Nobody' }], ['future', { date: day(20) }], ['vendor', { vendor: '  ' }], ['currency', { currency: 'XXX' }]]) {
  r = await call(tab, 'POST', '/billing/expenses', { date: day(-1), amount: '5', currency: 'USD', category: 'tools', vendor: 'x', paid_by: 'Ali', ...b }); ok('a bad expense is 400: ' + why, r.s === 400, r);
}
r = await call(tab, 'GET', '/billing/expenses'); ok('expenses list', r.s === 200 && r.j.expenses.some((x) => x.id === exId), r.s);
r = await call(tab, 'DELETE', '/billing/expenses/' + exId); ok('an expense can be removed', r.s === 200, r); r = await call(tab, 'DELETE', '/billing/expenses/' + exId); ok('twice is 404', r.s === 404, r.s);

// ---- 11. the month in numbers
const ym = day(0).slice(0, 7), first = ym + '-01';
const m1 = (await call(tab, 'POST', '/clients', { name: 'Month Client ' + stamp, owner: 'Ali' })).j.id;
await call(tab, 'POST', '/billing/expenses', { date: day(0) < first ? first : day(0), amount: '100.01', currency: 'EUR', category: 'other', vendor: 'Split test', paid_by: 'Company' });
const eur = (await call(tab, 'POST', '/billing/invoices', { client_id: m1, issued: first, due: day(30), currency: 'EUR', items: [{ desc: 'EUR work', qty: 1, amount: '1000.00' }] })).j; await call(tab, 'POST', '/billing/invoices/' + eur.id + '/send', {});
// more currencies: PKR and the other majors are kept apart, never mixed into another currency's sums
const pkr = (await call(tab, 'POST', '/billing/invoices', { client_id: m1, issued: first, due: day(30), currency: 'PKR', items: [{ desc: 'PKR work', qty: 1, amount: '250000.50' }] })).j;
ok('a PKR invoice is made with its own total', pkr && pkr.currency === 'PKR' && pkr.total_cents === 25000050, pkr);
await call(tab, 'POST', '/billing/invoices/' + pkr.id + '/send', {});
await call(tab, 'POST', '/billing/expenses', { date: day(0) < first ? first : day(0), amount: '1000', currency: 'AED', category: 'tools', vendor: 'AED vendor', paid_by: 'Tabish' });
r = await call(tab, 'GET', '/billing?month=' + ym);
ok('the month keeps PKR and AED as their own lines', r.j.summary && r.j.summary.PKR && r.j.summary.PKR.billed === 25000050 && r.j.summary.AED && r.j.summary.AED.spent === 100000, r.j.summary);
ok('the lists offer the new currencies', ['PKR', 'AED', 'SAR', 'INR', 'CAD', 'AUD', 'CHF', 'SGD'].every((c) => r.j.lists.currencies.includes(c)), r.j.lists);
r = await call(tab, 'POST', '/billing/invoices', { client_id: m1, currency: 'JPY', items: [{ desc: 'x', qty: 1, amount: '10' }] }); ok('a currency with no cents (JPY) is refused', r.s === 400, r.s);
await call(tab, 'POST', '/billing/invoices/' + eur.id + '/payments', { amount: '400.01', method: 'bank', date: day(0) < first ? first : day(0) });
r = await call(tab, 'GET', '/billing?month=' + ym);
const E = r.j.summary && r.j.summary.EUR;
ok('the month shows billed, received, spent and what is left, by currency', r.s === 200 && E && E.billed >= 100000 && E.received >= 40001 && E.spent >= 10001 && E.net === E.received - E.spent, r.j.summary);
const sp = r.j.split && r.j.split.EUR; ok('the split between the three partners adds up to the cent', sp && Object.keys(sp).sort().join() === 'Ali,Mehak,Tabish' && sp.Ali + sp.Mehak + sp.Tabish === E.net, [sp, E && E.net]);
ok('overdue lists the late invoice with days late and the balance', r.j.overdue.some((x) => x.id === inv.id && x.days_late === 6 && x.balance_cents === 50000), r.j.overdue);
ok('the list has no tokens and no links', !JSON.stringify(r.j).includes('iv_'), 'token found');
for (const bad of ['2026-1', 'abc', '2026-13', '../x', "2026-12'; DROP", '']) { r = await call(tab, 'GET', '/billing?month=' + encodeURIComponent(bad)); ok('a bad month is 400: ' + bad.slice(0, 12), bad === '' ? r.s === 200 : r.s === 400, r.s); }
await call(tab, 'POST', '/billing/invoices/' + eur.id + '/payments', { amount: '599.99', method: 'bank' });

// ---- 12. the log and the PDF download
ok('the log records the money steps without any link or token', sqlRows("SELECT COUNT(*) AS n FROM activity_log WHERE action LIKE 'invoice_%' OR action LIKE 'payment_%' OR action LIKE 'expense_%'")[0].n >= 6 && sqlRows("SELECT COUNT(*) AS n FROM activity_log WHERE instr(detail, 'iv_') > 0")[0].n === 0);
const own = await fetch(B + '/app/api/billing/invoices/' + inv.id + '/pdf', { headers: { cookie: tab, 'x-uns': '1' } }); const ob = Buffer.from(await own.arrayBuffer());
ok('a founder can download the PDF', own.status === 200 && ob.subarray(0, 5).toString() === '%PDF-' && /attachment/.test(own.headers.get('content-disposition') || ''), own.status);
ok('the PDF shows the payments received and the balance', ob.toString('latin1').includes('stripe') && ob.toString('latin1').includes('Balance due'));
const noPdf = await fetch(B + '/app/api/billing/invoices/' + inv.id + '/pdf', { headers: { 'x-uns': '1' } }); ok('signed out cannot download', noPdf.status === 401, noPdf.status);
r = await call(tab, 'GET', '/billing/invoices/' + encodeURIComponent("x'; DROP TABLE invoices;--")); ok('an id with quote marks is 404', r.s === 404, r.s);
r = await call(tab, 'POST', '/billing/invoices', { client_id: cid, items: ITEMS(), note: 'x'.repeat(3 * 1024 * 1024) }); ok('a huge request is refused, not crashed on', r.s === 413 || r.s === 400, r.s);
ok('the invoices table still exists after all that', sqlRows('SELECT COUNT(*) AS n FROM invoices')[0].n > 10);
done('billing');
