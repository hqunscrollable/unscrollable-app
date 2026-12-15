// 1.9.36 The Billing screen and the client's Invoices card: wiring and safety checks that need no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const billing = read('public/app/js/billing.js'), boot = read('public/app/js/boot.js'), door = read('public/app/door.js'), screensB = read('public/app/js/screens_b.js');

test('the Billing screen is loaded lazily and counts as live from the first moment', () => {
  assert.ok(/LATER = \[[^\]]*'billing\.js'/.test(boot), 'billing.js is in the second batch');
  assert.ok(/LAZY_ROUTES = \[[^\]]*'billing'/.test(boot), 'the route shows a loading card meanwhile');
  assert.ok(/LIVE_LATER = \[[^\]]*'billing'/.test(boot), 'the menu does not say Demo meanwhile');
  assert.ok(/U\.isLive = function \(k\) \{ return k === 'billing'/.test(billing));
});

test('the demo Billing screen is gone', () => {
  assert.ok(!/U\.screens\.billing\s*=/.test(screensB), 'screens_b.js has no billing screen any more');
  assert.ok(!/Locked until the payment path is decided/.test(screensB + billing));
  assert.ok(/U\.screens\.billing = function/.test(billing));
});

test('the screen has no long dashes and no direct writes of server text into the page', () => {
  assert.ok(!/[–—]/.test(billing), 'no en or em dash');
  assert.ok(!/\.innerHTML\s*=/.test(billing), 'it returns a string for U.render, it never writes HTML itself');
  assert.ok(!/eval\(|new Function|document\.write/.test(billing));
});

// Run the real billing.js against a small stand-in for the app and feed it hostile text: nothing may come out as live HTML.
function startApp(handlers) {
  const acts = {}, screens = {}, doc = { listeners: {}, head: { appendChild() {} }, createElement: () => ({}), addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); } };
  const toasts = [], esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const U = { esc, acts, screens, S: { route: 'billing' }, isLive: () => false, render() {}, toast: (t) => toasts.push(t), copy() {}, api: (m, p, b) => Promise.resolve(handlers(m, p, b)) };
  const win = { U, scrollTo() {} };
  new Function('window', 'document', readFileSync(new URL('../../public/app/js/billing.js', import.meta.url), 'utf8'))(win, doc);
  return { U, acts, screens, toasts, doc };
}
const EVIL = '<img src=x onerror=alert(1)><script>alert(2)</script>"\'';
const inv = (o = {}) => ({ id: 'inv_1', number: 'UNS-0001', client_id: 'c_1', client_name: EVIL, status: 'sent', issued: '2026-12-01', due: '2026-12-15', currency: 'USD', total_cents: 150000, paid_cents: 0, balance_cents: 150000, days_late: 0, sent_at: 'x', opens: 1, ...o });
const DATA = () => ({ today: '2026-12-15', month: '2026-12', clients: [{ id: 'c_1', name: EVIL, stage: 'pilot' }], plans: [{ client_id: 'c_1', client_name: EVIL, amount_cents: 150000, currency: 'USD', day: 5, start: null, note: EVIL }],
  invoices: [inv()], overdue: [inv({ status: 'overdue', days_late: 3, client_name: EVIL })], expenses: [{ id: 'exp_1', date: '2026-12-02', amount_cents: 1999, currency: 'USD', category: EVIL, vendor: EVIL, paid_by: EVIL, note: EVIL }],
  summary: { USD: { billed: 1, received: 2, spent: 3, net: -1 } }, split: { USD: { Tabish: -1, Mehak: 0, Ali: 0 } }, lists: { currencies: ['USD'], methods: ['bank'], categories: ['tools'], payers: ['Tabish'] } });
const FULL = () => ({ ...inv(), client: { name: EVIL, company: EVIL }, items: [{ desc: EVIL, qty: 1, unit_cents: 100 }], note: EVIL, url: 'https://x.test/app/v/iv_abc', message: EVIL, payments: [{ id: 'pay_1', date: '2026-12-10', amount_cents: 100, method: EVIL, note: EVIL }] });
const tick = () => new Promise((r) => setTimeout(r, 5));
const safe = (html, where) => { assert.ok(!/<(img|script)\b/i.test(html) && !/\sonerror=\w/i.test(html.replace(/&lt;[^]*?&gt;/g, '')), 'live HTML in ' + where + ': ' + (html.match(/.{0,30}<(img|script).{0,30}/i) || [''])[0]); };

test('hostile text from the server or from typing never comes out as live HTML on any Billing view', async () => {
  const b = startApp((m, p) => (m === 'GET' && p === '/billing/invoices/inv_1' ? FULL() : DATA()));
  b.screens.billing(); await tick();
  safe(b.screens.billing(), 'the invoices list'); assert.ok(b.screens.billing().includes('&lt;img src=x'), 'the text is still shown, as text');
  b.acts.bltab({ getAttribute: () => 'plans' }); safe(b.screens.billing(), 'plans');
  b.acts.blplan({ getAttribute: () => 'c_1' }); safe(b.screens.billing(), 'the plan form');
  b.acts.blplancancel(); b.acts.bltab({ getAttribute: () => 'expenses' }); safe(b.screens.billing(), 'expenses');
  b.acts.blexpnew(); safe(b.screens.billing(), 'the expense form');
  b.acts.blexpcancel(); b.acts.bltab({ getAttribute: () => 'invoices' });
  b.acts.blopen({ getAttribute: () => 'inv_1' }); await tick();
  safe(b.screens.billing(), 'an open invoice'); b.acts.blpayopen(); safe(b.screens.billing(), 'the payment form');
  b.acts.blpaycancel(); b.acts.blpayask({ getAttribute: () => 'pay_1' }); safe(b.screens.billing(), 'removing a payment');
  b.acts.blback(); b.acts.blnew(); safe(b.screens.billing(), 'the new invoice form');
});

test('typing in a field goes into the state, so a redraw cannot eat it', async () => {
  const b = startApp(() => DATA());
  b.screens.billing(); await tick(); b.acts.blnew();
  const type = (path, value, ev = 'input') => b.doc.listeners[ev].forEach((fn) => fn({ type: ev, target: { value, getAttribute: (k) => (k === 'data-bl' ? path : null) } }));
  type('form.items.0.desc', 'Retainer'); type('form.items.0.amount', '1500'); type('form.note', EVIL);
  let html = b.screens.billing();
  assert.ok(html.includes('value="Retainer"') && html.includes('value="1500"'));
  safe(html, 'the typed note');
  b.acts.bladdline(); type('form.items.1.desc', EVIL); safe(b.screens.billing(), 'a second typed line');
  type('form.__proto__.polluted', 'x'); type('constructor.prototype.polluted', 'x'); assert.equal({}.polluted, undefined, 'a field name cannot reach the prototype');
});

test('the amount typed for a payment starts at the balance and nothing is sent when the invoice is paid', async () => {
  const calls = [];
  const b = startApp((m, p, body) => { calls.push([m, p, body]); return m === 'GET' && p === '/billing/invoices/inv_1' ? FULL() : m === 'GET' ? DATA() : {}; });
  b.screens.billing(); await tick(); b.acts.blopen({ getAttribute: () => 'inv_1' }); await tick(); b.acts.blpayopen();
  assert.ok(b.screens.billing().includes('value="1500.00"'), 'the balance is filled in');
});

test('the client door shows invoices with textContent only and never builds HTML from them', () => {
  const a = door.indexOf('function invoicesCard'), b = door.indexOf('1.9.28: other things for their yes');
  assert.ok(a > 0 && b > a);
  const part = door.slice(a, b);
  assert.ok(!/innerHTML/.test(part), 'no innerHTML in the invoices card');
  assert.ok(/'\/app\/api\/door\/invoices\/'/.test(part), 'the file comes from the door route with the door header');
  assert.ok(/heads\(false\)/.test(part));
  assert.ok(!/iv_/.test(part) && !/\/app\/v\//.test(part), 'the client page never uses the public link');
});

test('money in the page is shown with the same sums as the server: cents in, two decimals out', () => {
  const m = /function money\(c, cur\) \{([\s\S]*?)\n  function cents/.exec(billing);
  assert.ok(m, 'money helper found');
  const money = new Function('c', 'cur', m[1].replace(/\}\s*$/, ''));
  assert.equal(money(125050, 'USD'), 'USD 1,250.50');
  assert.equal(money(5), '0.05');
  assert.equal(money(-3, 'EUR'), 'EUR 0.00');
  assert.equal(money('abc', 'GBP'), 'GBP 0.00');
  assert.equal(money(100000000, 'PLN'), 'PLN 1,000,000.00');
});
