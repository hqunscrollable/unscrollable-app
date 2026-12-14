// 1.9.36 Billing: the rules for money, client plans, invoices, payments, expenses and the monthly numbers.
// Pure logic, so it can be unit tested. Nothing here touches the database. Money is always whole cents.

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'PKR', 'AED', 'SAR', 'INR', 'CAD', 'AUD', 'CHF', 'SGD', 'PLN'];   /* all with two decimals, so cents stay exact */
export const PAY_METHODS = ['bank', 'wise', 'stripe', 'paypal', 'cash', 'other'];
export const EXPENSE_CATS = ['tools', 'contractor', 'tax', 'bank', 'other'];
export const EXPENSE_PAYERS = ['Tabish', 'Ali', 'Mehak', 'Company'];
export const BILL_LIMITS = { items: 20, desc: 200, note: 1000, qtyMax: 1000, centsMax: 1000000000, vendor: 80, payNote: 300 };   // 10,000,000.00 is the top amount

const CTRL_LINE = new RegExp('[\u0000-\u001f\u007f\u0085\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]', 'g');
const CTRL_TEXT = new RegExp('[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u0085\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]', 'g');   // keeps new lines
const oneLine = (v, n) => String(v == null ? '' : v).replace(CTRL_LINE, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const block = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(CTRL_TEXT, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').slice(0, n).trim();
const plain = (o) => o && typeof o === 'object' && !Array.isArray(o);

function realDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const dayNum = (s) => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000);

/** Typed money to whole cents, or null. Only plain digits with up to two decimals, no signs, no letters. */
export function parseMoney(v) {
  let cents;
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 0) return null;
    const c = v * 100;
    if (Math.abs(c - Math.round(c)) > 1e-6) return null;
    cents = Math.round(c);
  } else if (typeof v === 'string') {
    let s = v.trim();
    if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(s) || s.length > 14) return null;
    const [w, f = ''] = s.split('.');
    cents = Number(w) * 100 + Number((f + '00').slice(0, 2));
  } else return null;
  return Number.isSafeInteger(cents) && cents <= BILL_LIMITS.centsMax ? cents : null;
}

/** Cents to text with the currency code: USD 1,250.50. */
export function fmtMoney(cents, cur) {
  const n = Math.max(0, Math.round(Number(cents) || 0)), w = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (cur ? cur + ' ' : '') + w + '.' + String(n % 100).padStart(2, '0');
}

const cur = (v) => { const c = String(v == null ? '' : v).trim().toUpperCase(); return CURRENCIES.includes(c) ? c : null; };

/** A client's plan: what they pay each month and on which day. { v } or { err }. */
export function cleanPlan(b) {
  if (!plain(b)) return { err: 'The plan is missing.' };
  const amount = parseMoney(b.amount);
  if (amount === null) return { err: 'Give the monthly amount as a number, like 1500 or 1500.00.' };
  const currency = cur(b.currency);
  if (!currency) return { err: 'Pick a currency: ' + CURRENCIES.join(', ') + '.' };
  const day = typeof b.day === 'number' ? b.day : /^\d{1,2}$/.test(String(b.day)) ? Number(b.day) : NaN;
  if (!Number.isInteger(day) || day < 1 || day > 28) return { err: 'Pick a billing day from 1 to 28.' };
  const start = b.start == null || b.start === '' ? null : b.start;
  if (start !== null && !realDate(start)) return { err: 'The start date is not a real date.' };
  return { v: { amount_cents: amount, currency, day, start, note: block(b.note, BILL_LIMITS.note) } };
}

/** The total of the lines, in cents. Each line is quantity times the price of one, rounded to the cent. */
export const invoiceTotal = (items) => (items || []).reduce((a, x) => a + Math.round(x.qty * x.unit_cents), 0);

/** A new or edited invoice, checked and trimmed. { v } or { err }. Only these fields are taken: the number, status, client and link are never read from the request. */
export function cleanInvoice(b) {
  if (!plain(b)) return { err: 'The invoice is missing.' };
  if (!realDate(b.issued)) return { err: 'The invoice date is not a real date.' };
  if (!realDate(b.due)) return { err: 'The due date is not a real date.' };
  if (b.due < b.issued) return { err: 'The due date cannot be before the invoice date.' };
  const currency = cur(b.currency);
  if (!currency) return { err: 'Pick a currency: ' + CURRENCIES.join(', ') + '.' };
  if (!Array.isArray(b.items) || !b.items.length) return { err: 'Add at least one line.' };
  if (b.items.length > BILL_LIMITS.items) return { err: 'At most ' + BILL_LIMITS.items + ' lines.' };
  const items = [];
  for (const x of b.items) {
    if (!plain(x)) return { err: 'A line is not readable.' };
    const desc = oneLine(x.desc, BILL_LIMITS.desc);
    if (!desc) return { err: 'Every line needs a description.' };
    const qty = typeof x.qty === 'number' ? x.qty : /^\d+(\.\d{1,2})?$/.test(String(x.qty)) ? Number(x.qty) : NaN;
    if (!Number.isFinite(qty) || qty <= 0 || qty > BILL_LIMITS.qtyMax || Math.abs(qty * 100 - Math.round(qty * 100)) > 1e-6) return { err: 'The quantity must be above 0 and at most ' + BILL_LIMITS.qtyMax + ', with up to two decimals.' };
    const unit = parseMoney(x.amount);
    if (unit === null) return { err: 'Every line needs an amount as a number, like 150 or 150.50.' };
    const line = Math.round(qty * unit);
    if (line > BILL_LIMITS.centsMax) return { err: 'A line is over the top amount.' };
    items.push({ desc, qty: Math.round(qty * 100) / 100, unit_cents: unit });
  }
  const total = invoiceTotal(items);
  if (total <= 0) return { err: 'The invoice total must be above zero.' };
  if (total > BILL_LIMITS.centsMax) return { err: 'The invoice total is over the top amount.' };
  return { v: { issued: b.issued, due: b.due, currency, items, note: block(b.note, BILL_LIMITS.note) } };
}

/** UNS-0001 and on. Numbers are never reused, a void invoice keeps its number. */
export function invoiceNumber(n) {
  if (!Number.isInteger(n) || n < 1) throw new Error('bad invoice number');
  return 'UNS-' + String(n).padStart(4, '0');
}

/** A payment that came in. The date defaults to today and can not be in the future. */
export function cleanPayment(b, { today }) {
  if (!plain(b)) return { err: 'The payment is missing.' };
  const date = b.date == null || b.date === '' ? today : b.date;
  if (!realDate(date)) return { err: 'The payment date is not a real date.' };
  if (date > today) return { err: 'A payment cannot be dated in the future.' };
  const amount = parseMoney(b.amount);
  if (amount === null || amount <= 0) return { err: 'Give the amount received, above zero.' };
  if (!PAY_METHODS.includes(b.method)) return { err: 'Pick how it was paid: ' + PAY_METHODS.join(', ') + '.' };
  return { v: { date, amount_cents: amount, method: b.method, note: block(b.note, BILL_LIMITS.payNote) } };
}

/** Money we spent: a tool, a contractor, a fee. */
export function cleanExpense(b, { today }) {
  if (!plain(b)) return { err: 'The expense is missing.' };
  const date = b.date == null || b.date === '' ? today : b.date;
  if (!realDate(date)) return { err: 'The date is not a real date.' };
  if (date > today) return { err: 'An expense cannot be dated in the future.' };
  const amount = parseMoney(b.amount);
  if (amount === null || amount <= 0) return { err: 'Give the amount spent, above zero.' };
  const currency = cur(b.currency);
  if (!currency) return { err: 'Pick a currency: ' + CURRENCIES.join(', ') + '.' };
  if (!EXPENSE_CATS.includes(b.category)) return { err: 'Pick a kind: ' + EXPENSE_CATS.join(', ') + '.' };
  const vendor = oneLine(b.vendor, BILL_LIMITS.vendor);
  if (!vendor) return { err: 'Say who it was paid to.' };
  if (!EXPENSE_PAYERS.includes(b.paid_by)) return { err: 'Say who paid it: ' + EXPENSE_PAYERS.join(', ') + '.' };
  return { v: { date, amount_cents: amount, currency, category: b.category, vendor, paid_by: b.paid_by, note: block(b.note, BILL_LIMITS.payNote) } };
}

/** draft, sent, part, paid, overdue or void. Paid comes from the payments, late from the due date. A draft is never late. */
export function invoiceStatus(inv, today) {
  if (inv.status === 'void') return 'void';
  if (inv.status === 'draft') return 'draft';
  if ((inv.paid_cents || 0) >= inv.total_cents) return 'paid';
  if (inv.due < today) return 'overdue';
  return (inv.paid_cents || 0) > 0 ? 'part' : 'sent';
}

export function daysLate(due, today) {
  if (!realDate(due) || !realDate(today)) return 0;
  return Math.max(0, dayNum(today) - dayNum(due));
}

export const monthOf = (d) => (realDate(d) ? d.slice(0, 7) : null);

export function dueFromPlan(issued, days) {
  return new Date((dayNum(issued) + days) * 86400000).toISOString().slice(0, 10);
}

/** One month, one currency at a time: billed (sent invoices dated in the month), received (payments dated in the month), spent and what is left. */
export function monthSummary({ invoices, payments, expenses }, ym) {
  if (typeof ym !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) throw new Error('bad month');
  const out = {};
  const row = (c) => (out[c] || (out[c] = { billed: 0, received: 0, spent: 0, net: 0 }));
  for (const i of invoices || []) if (i.status !== 'draft' && i.status !== 'void' && monthOf(i.issued) === ym) row(i.currency).billed += i.total_cents;
  for (const p of payments || []) if (monthOf(p.date) === ym) row(p.currency).received += p.amount_cents;
  for (const e of expenses || []) if (monthOf(e.date) === ym) row(e.currency).spent += e.amount_cents;
  for (const c of Object.keys(out)) out[c].net = out[c].received - out[c].spent;
  return out;
}

/** Split cents between partners so the parts always add up to the whole. The first ones take the spare cents. */
export function splitShares(cents, parts) {
  if (!Number.isInteger(cents) || cents < 0 || !Number.isInteger(parts) || parts < 1) throw new Error('bad split');
  const base = Math.floor(cents / parts), extra = cents - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
}

export const isInvoiceToken = (t) => typeof t === 'string' && /^iv_[0-9a-f]{48}$/.test(t);

/** The short message that carries the invoice link. Plain text, no long dashes. */
export function invoiceMessage({ client, number, total_cents, currency, due, url }) {
  const first = String(client || '').replace(CTRL_LINE, ' ').trim().split(/\s+/)[0] || 'there';
  return ['Hey ' + first + ',', '', 'Here is invoice ' + number + ' for ' + fmtMoney(total_cents, currency) + ', due ' + due + '.', 'You can open or download it here: ' + url, '', 'Reply here when it is paid and I will mark it.'].join('\n');
}
