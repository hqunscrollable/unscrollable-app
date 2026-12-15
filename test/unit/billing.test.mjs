// 1.9.36 Billing: the rules for money, invoices, payments and the monthly numbers. Pure logic, no database. Every name is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRENCIES, PAY_METHODS, EXPENSE_CATS, BILL_LIMITS, parseMoney, fmtMoney, cleanPlan, cleanInvoice, invoiceTotal, invoiceNumber,
  cleanPayment, cleanExpense, invoiceStatus, daysLate, monthSummary, splitShares, isInvoiceToken, monthOf, dueFromPlan, invoiceMessage
} from '../../src/billing.js';

test('money is kept as whole cents and typed money is read strictly', () => {
  assert.equal(parseMoney('1250'), 125000);
  assert.equal(parseMoney('1,250.50'), 125050);
  assert.equal(parseMoney(' 99.9 '), 9990);
  assert.equal(parseMoney(12.34), 1234);
  assert.equal(parseMoney('0'), 0);
  for (const bad of ['', null, undefined, '-5', -5, '12.345', 'abc', '1e3', 'NaN', NaN, Infinity, '1.2.3', '$$5', {}, [], true, '10000000.01', 1e12]) assert.equal(parseMoney(bad), null, 'refused: ' + String(bad));
  assert.equal(parseMoney('10000000'), 1000000000, 'the top amount is allowed');
});

test('money shows with the currency code, grouped, always two decimals', () => {
  assert.equal(fmtMoney(125050, 'USD'), 'USD 1,250.50');
  assert.equal(fmtMoney(5, 'EUR'), 'EUR 0.05');
  assert.equal(fmtMoney(0, 'GBP'), 'GBP 0.00');
  assert.equal(fmtMoney(100000000, 'PLN'), 'PLN 1,000,000.00');
});

test('the lists are fixed', () => {
  assert.deepEqual(CURRENCIES, ['USD', 'EUR', 'GBP', 'PKR', 'AED', 'SAR', 'INR', 'CAD', 'AUD', 'CHF', 'SGD', 'PLN']);
  for (const c of CURRENCIES) assert.equal(fmtMoney(123456, c), c + ' 1,234.56', c + ' keeps two decimals');
  assert.ok(cleanPlan({ amount: '250000', currency: 'pkr', day: 5 }).v.currency === 'PKR', 'a lower case code is accepted');
  assert.ok(cleanPlan({ amount: '10', currency: 'JPY', day: 5 }).err, 'a currency with no cents is refused');
  assert.ok(PAY_METHODS.includes('bank') && PAY_METHODS.includes('wise') && PAY_METHODS.includes('stripe'));
  assert.ok(EXPENSE_CATS.includes('tools') && EXPENSE_CATS.includes('contractor'));
  assert.ok(BILL_LIMITS.items >= 10);
});

test('a client plan: an amount, a currency, a billing day and a start date', () => {
  const r = cleanPlan({ amount: '1500', currency: 'usd', day: 5, start: '2026-12-01', note: 'Monthly retainer <b>x</b>' });
  assert.deepEqual(r.v, { amount_cents: 150000, currency: 'USD', day: 5, start: '2026-12-01', note: 'Monthly retainer <b>x</b>' });
  assert.deepEqual(cleanPlan({ amount: '0', currency: 'EUR', day: 28 }).v.day, 28);
  assert.ok(cleanPlan({ amount: '10', currency: 'XXX', day: 5 }).err, 'unknown currency');
  assert.ok(cleanPlan({ amount: '10', currency: 'USD', day: 0 }).err);
  assert.ok(cleanPlan({ amount: '10', currency: 'USD', day: 29 }).err, 'days 29 to 31 do not exist every month');
  assert.ok(cleanPlan({ amount: '10', currency: 'USD', day: 'x' }).err);
  assert.ok(cleanPlan({ amount: '-1', currency: 'USD', day: 5 }).err);
  assert.ok(cleanPlan({ amount: '10', currency: 'USD', day: 5, start: '2026-02-30' }).err, 'not a real date');
  assert.ok(cleanPlan(null).err && cleanPlan([]).err && cleanPlan('x').err);
  assert.equal(cleanPlan({ amount: '10', currency: 'USD', day: 5, note: 'n'.repeat(5000) }).v.note.length, BILL_LIMITS.note);
});

const GOOD = () => ({ issued: '2026-12-01', due: '2026-12-15', currency: 'USD', note: 'Thank you.', items: [{ desc: 'LinkedIn management, December', qty: 1, amount: '1500' }, { desc: 'Extra banner', qty: 2, amount: '75.25' }] });

test('an invoice is checked, trimmed and totalled in cents', () => {
  const r = cleanInvoice(GOOD());
  assert.ok(r.v, r.err);
  assert.equal(r.v.items.length, 2);
  assert.deepEqual(r.v.items[1], { desc: 'Extra banner', qty: 2, unit_cents: 7525 });
  assert.equal(invoiceTotal(r.v.items), 150000 + 15050);
  assert.equal(r.v.currency, 'USD');
  assert.equal(r.v.due, '2026-12-15');
});

test('an invoice is refused when it is not sound', () => {
  const t = (f, why) => { const g = GOOD(); f(g); assert.ok(cleanInvoice(g).err, why); };
  t((g) => { g.items = []; }, 'no lines');
  t((g) => { g.items = null; }, 'lines missing');
  t((g) => { g.items = new Array(BILL_LIMITS.items + 1).fill({ desc: 'x', qty: 1, amount: '1' }); }, 'too many lines');
  t((g) => { g.items[0].desc = '   '; }, 'empty text');
  t((g) => { g.items[0].qty = 0; }, 'zero qty');
  t((g) => { g.items[0].qty = -1; }, 'negative qty');
  t((g) => { g.items[0].qty = 1001; }, 'qty too big');
  t((g) => { g.items[0].qty = 'x'; }, 'qty not a number');
  t((g) => { g.items[0].amount = '-5'; }, 'negative amount');
  t((g) => { g.items[0].amount = 'abc'; }, 'amount not a number');
  t((g) => { g.currency = 'JPY'; }, 'currency');
  t((g) => { g.issued = 'tomorrow'; }, 'bad date');
  t((g) => { g.due = '2026-11-30'; }, 'due before issued');
  t((g) => { g.items = [{ desc: 'Free', qty: 1, amount: '0' }]; }, 'total of zero');
  t((g) => { g.items = Array.from({ length: 5 }, () => ({ desc: 'x', qty: 1000, amount: '10000000' })); }, 'total over the cap');
  assert.ok(cleanInvoice(null).err && cleanInvoice([]).err && cleanInvoice('x').err);
});

test('invoice text is plain: HTML stays as text, control characters and long text are trimmed', () => {
  const g = GOOD(); g.items[0].desc = '<script>alert(1)</script>\u0000 Retainer‮\n'.padEnd(900, 'x'); g.note = 'Pay <b>soon</b>\r\n\r\n\r\n\r\nthanks' + '\u0007';
  const r = cleanInvoice(g);
  assert.equal(r.v.items[0].desc.length, BILL_LIMITS.desc);
  assert.ok(r.v.items[0].desc.startsWith('<script>alert(1)</script> Retainer'));
  assert.ok(!/[\u0000-\u001f‮]/.test(r.v.items[0].desc));
  assert.equal(r.v.note, 'Pay <b>soon</b>\n\nthanks');
  const o = cleanInvoice({ ...GOOD(), client_id: 'c_x', status: 'paid', paid_cents: 5, number: 'UNS-9999', token: 'iv_x', evil: 1 });
  for (const k of ['client_id', 'status', 'paid_cents', 'number', 'token', 'evil']) assert.ok(!(k in o.v), k + ' is not taken from the request');
});

test('quantities may have two decimals and the line total rounds to the cent', () => {
  const g = GOOD(); g.items = [{ desc: 'Hours', qty: 1.5, amount: '33.33' }];
  const r = cleanInvoice(g);
  assert.equal(invoiceTotal(r.v.items), 5000);   // 1.5 x 3333 = 4999.5, rounds up to 5000
  g.items = [{ desc: 'Hours', qty: 1.005, amount: '10' }]; assert.ok(cleanInvoice(g).err, 'three decimals refused');
});

test('invoice numbers run on in order with four digits', () => {
  assert.equal(invoiceNumber(1), 'UNS-0001');
  assert.equal(invoiceNumber(42), 'UNS-0042');
  assert.equal(invoiceNumber(12345), 'UNS-12345');
  assert.throws(() => invoiceNumber(0));
  assert.throws(() => invoiceNumber(1.5));
  assert.throws(() => invoiceNumber('3'));
});

test('a payment needs a real date, an amount above zero, and a known way of paying', () => {
  const r = cleanPayment({ date: '2026-12-10', amount: '500', method: 'wise', note: 'Ref <i>12</i>' }, { today: '2026-12-15' });
  assert.deepEqual(r.v, { date: '2026-12-10', amount_cents: 50000, method: 'wise', note: 'Ref <i>12</i>' });
  assert.ok(cleanPayment({ date: '2026-12-10', amount: '0', method: 'bank' }, { today: '2026-12-15' }).err, 'zero');
  assert.ok(cleanPayment({ date: '2026-12-10', amount: '5', method: 'cheque' }, { today: '2026-12-15' }).err, 'method');
  assert.ok(cleanPayment({ date: '2026-13-10', amount: '5', method: 'bank' }, { today: '2026-12-15' }).err, 'date');
  assert.ok(cleanPayment({ date: '2027-12-10', amount: '5', method: 'bank' }, { today: '2026-12-15' }).err, 'a payment cannot be dated in the future');
  assert.ok(cleanPayment({ date: '2026-12-10', amount: '5' }, { today: '2026-12-15' }).err, 'method needed');
  assert.ok(cleanPayment(null, { today: '2026-12-15' }).err);
  assert.equal(cleanPayment({ amount: '5', method: 'bank' }, { today: '2026-12-15' }).v.date, '2026-12-15', 'no date means today');
});

test('an expense has a date, an amount, a currency, a kind and who paid', () => {
  const r = cleanExpense({ date: '2026-12-02', amount: '19.99', currency: 'usd', category: 'tools', vendor: 'Canva <x>', paid_by: 'Tabish', note: '' }, { today: '2026-12-15' });
  assert.deepEqual(r.v, { date: '2026-12-02', amount_cents: 1999, currency: 'USD', category: 'tools', vendor: 'Canva <x>', paid_by: 'Tabish', note: '' });
  assert.ok(cleanExpense({ date: '2026-12-02', amount: '19.99', currency: 'USD', category: 'yachts', vendor: 'x', paid_by: 'Tabish' }, { today: '2026-12-15' }).err, 'category');
  assert.ok(cleanExpense({ date: '2026-12-02', amount: '19.99', currency: 'USD', category: 'tools', vendor: 'x', paid_by: 'Nobody' }, { today: '2026-12-15' }).err, 'who paid');
  assert.ok(cleanExpense({ date: '2026-12-02', amount: '0', currency: 'USD', category: 'tools', vendor: 'x', paid_by: 'Ali' }, { today: '2026-12-15' }).err, 'zero');
  assert.ok(cleanExpense({ date: '2026-12-02', amount: '5', currency: 'USD', category: 'tools', vendor: '  ', paid_by: 'Ali' }, { today: '2026-12-15' }).err, 'vendor needed');
  assert.equal(cleanExpense({ amount: '5', currency: 'USD', category: 'bank', vendor: 'Wise fee', paid_by: 'Company' }, { today: '2026-12-15' }).v.paid_by, 'Company', 'paid by the company account is allowed');
});

test('the status of an invoice follows what was paid and the due date', () => {
  const inv = (o) => ({ status: 'sent', total_cents: 1000, paid_cents: 0, due: '2026-12-15', ...o });
  assert.equal(invoiceStatus(inv({ status: 'draft' }), '2026-12-20'), 'draft', 'a draft is never late');
  assert.equal(invoiceStatus(inv({}), '2026-12-10'), 'sent');
  assert.equal(invoiceStatus(inv({}), '2026-12-15'), 'sent', 'due today is not late yet');
  assert.equal(invoiceStatus(inv({}), '2026-12-16'), 'overdue');
  assert.equal(invoiceStatus(inv({ paid_cents: 400 }), '2026-12-10'), 'part');
  assert.equal(invoiceStatus(inv({ paid_cents: 400 }), '2026-12-16'), 'overdue', 'part paid and late is overdue');
  assert.equal(invoiceStatus(inv({ paid_cents: 1000 }), '2026-12-20'), 'paid');
  assert.equal(invoiceStatus(inv({ paid_cents: 1500 }), '2026-12-20'), 'paid', 'paid too much is still paid');
  assert.equal(invoiceStatus(inv({ status: 'void', paid_cents: 1000 }), '2026-12-20'), 'void');
});

test('days late counts whole days after the due date and is never negative', () => {
  assert.equal(daysLate('2026-12-15', '2026-12-15'), 0);
  assert.equal(daysLate('2026-12-15', '2026-12-18'), 3);
  assert.equal(daysLate('2026-12-15', '2026-12-10'), 0);
  assert.equal(daysLate('2026-12-30', '2027-01-02'), 3, 'over the new year');
});

test('the month of a date, and the first due date from a plan', () => {
  assert.equal(monthOf('2026-12-15'), '2026-12');
  assert.equal(monthOf('nope'), null);
  assert.equal(dueFromPlan('2026-12-01', 14), '2026-12-15');
  assert.equal(dueFromPlan('2026-12-25', 14), '2027-01-08');
  assert.equal(dueFromPlan('2026-02-20', 14), '2026-03-06');
});

test('the month in numbers: billed, received, spent and what is left, kept apart by currency', () => {
  const invoices = [
    { id: 'a', status: 'sent', currency: 'USD', total_cents: 150000, issued: '2026-12-01', due: '2026-12-15' },
    { id: 'b', status: 'draft', currency: 'USD', total_cents: 99900, issued: '2026-12-02', due: '2026-12-16' },
    { id: 'c', status: 'void', currency: 'USD', total_cents: 77700, issued: '2026-12-03', due: '2026-12-17' },
    { id: 'd', status: 'sent', currency: 'EUR', total_cents: 50000, issued: '2026-12-04', due: '2026-12-18' },
    { id: 'e', status: 'sent', currency: 'USD', total_cents: 20000, issued: '2026-11-04', due: '2026-11-18' }
  ];
  const payments = [
    { invoice_id: 'a', date: '2026-12-10', amount_cents: 100000, currency: 'USD' },
    { invoice_id: 'e', date: '2026-12-02', amount_cents: 20000, currency: 'USD' },
    { invoice_id: 'd', date: '2026-11-30', amount_cents: 1000, currency: 'EUR' }
  ];
  const expenses = [{ date: '2026-12-03', amount_cents: 2500, currency: 'USD' }, { date: '2026-11-03', amount_cents: 999, currency: 'USD' }];
  const s = monthSummary({ invoices, payments, expenses }, '2026-12');
  assert.deepEqual(s.USD, { billed: 150000, received: 120000, spent: 2500, net: 117500 });
  assert.deepEqual(s.EUR, { billed: 50000, received: 0, spent: 0, net: 0 });
  assert.deepEqual(monthSummary({ invoices: [], payments: [], expenses: [] }, '2026-12'), {});
  assert.throws(() => monthSummary({ invoices, payments, expenses }, '2026-1'));
});

test('a split between three never loses or invents a cent', () => {
  assert.deepEqual(splitShares(100, 3), [34, 33, 33]);
  assert.deepEqual(splitShares(99, 3), [33, 33, 33]);
  assert.deepEqual(splitShares(0, 3), [0, 0, 0]);
  assert.deepEqual(splitShares(1, 3), [1, 0, 0]);
  for (const n of [1, 2, 7, 100, 12345, 99999, 100000000]) assert.equal(splitShares(n, 3).reduce((a, b) => a + b, 0), n);
  assert.throws(() => splitShares(-1, 3));
  assert.throws(() => splitShares(10, 0));
  assert.throws(() => splitShares(1.5, 3));
});

test('an invoice link is iv_ and 48 lower case hex characters, nothing else', () => {
  const ok = 'iv_' + 'a1'.repeat(24);
  assert.equal(isInvoiceToken(ok), true);
  for (const bad of ['', 'iv_', 'iv_' + 'a'.repeat(47), 'iv_' + 'a'.repeat(49), 'IV_' + 'a'.repeat(48), 'ad_' + 'a'.repeat(48), 'iv_' + 'g'.repeat(48), ok + '\n', null, undefined, 5, {}]) assert.equal(isInvoiceToken(bad), false, String(bad));
});

test('the short message for the DM or email has the number, amount, due date and link, and no long dashes', () => {
  const m = invoiceMessage({ client: 'Sam <b>Example</b>', number: 'UNS-0007', total_cents: 150000, currency: 'USD', due: '2026-12-15', url: 'https://x.test/app/v/iv_abc' });
  assert.ok(m.startsWith('Hey Sam,'));
  for (const bit of ['UNS-0007', 'USD 1,500.00', '2026-12-15', 'https://x.test/app/v/iv_abc']) assert.ok(m.includes(bit), bit);
  assert.ok(!/[–—]/.test(m));
});
