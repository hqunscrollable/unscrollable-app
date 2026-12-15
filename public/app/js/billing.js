/* Billing (1.9.36). Monthly plans per client, invoices with a UNS PDF and a private link, payments, expenses and the month in numbers.
   Founders only: the client door gets its own small Invoices tab and nothing else from here. Money is whole cents on the server;
   here it is typed as 1500 or 1500.50 and shown as USD 1,500.00. Every piece of text from the server goes through esc(). */
(function () {
  var U = window.U, esc = U.esc;
  var live0 = U.isLive; U.isLive = function (k) { return k === 'billing' || live0(k); };
  var MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var STATUS = { draft: ['Draft', 'mut'], sent: ['Sent', ''], part: ['Part paid', 'warn'], paid: ['Paid', 'good'], overdue: ['Overdue', 'bad'], void: ['Void', 'mut'] };
  var B = { data: null, busy: false, err: null, at: 0, seq: 0, month: null, tab: 'invoices', open: null, openId: null, form: null, plan: null, pay: null, exp: null, confirm: null, saving: false };

  var css = document.createElement('style');
  css.textContent = '.bl-sum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:6px}.bl-sum>div{border:1px solid var(--line);border-radius:12px;padding:8px 10px;min-width:0}.bl-sum small{display:block;color:var(--muted);font-size:10px;letter-spacing:.05em;text-transform:uppercase}.bl-sum b{display:block;font-family:var(--fd);font-size:15px;white-space:nowrap}.bl-cur{margin-top:10px;font-size:12px;font-weight:700;letter-spacing:.08em;color:var(--muted)}'
    + '.bl-h{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.bl-tabs{display:flex;gap:8px;flex-wrap:wrap}.bl-tab{border:1px solid var(--line);background:var(--surface);border-radius:999px;padding:0 16px;min-height:40px;font-weight:600;font-size:13px}.bl-tab[aria-pressed="true"]{background:var(--brand);color:var(--brand-fg);border-color:var(--brand)}'
    + '.bl-r{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--line);padding:10px 0;width:100%;text-align:left;background:none;border-left:0;border-right:0;border-bottom:0;color:inherit;font:inherit}.bl-r>div{min-width:0;overflow-wrap:anywhere}.bl-r .r{text-align:right;margin-left:auto}'
    + 'button.bl-r{cursor:pointer}.bl-form{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}.bl-form .w{grid-column:1/-1}.bl-line{display:grid;grid-template-columns:minmax(0,3fr) 70px 110px 40px;gap:8px;align-items:end}'
    + '.bl-t{width:100%;border-collapse:collapse;font-size:14px}.bl-t td,.bl-t th{padding:6px 4px;border-top:1px solid var(--line);text-align:left;vertical-align:top;overflow-wrap:anywhere}.bl-t .n{text-align:right;white-space:nowrap}'
    + '@media(max-width:640px){.bl-sum{gap:6px}.bl-sum b{font-size:12px;letter-spacing:-.01em}.bl-sum>div{padding:7px 6px}.bl-form{grid-template-columns:minmax(0,1fr)}.bl-line{grid-template-columns:minmax(0,1fr) 64px 96px 40px}}';
  document.head.appendChild(css);

  function api(method, path, body, headers) { return U.api(method, path, body, undefined, headers); }
  function money(c, cur) { var n = Math.max(0, Math.round(Number(c) || 0)), w = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (cur ? cur + ' ' : '') + w + '.' + String(n % 100).padStart(2, '0'); }
  function cents(c) { return (Math.round(Number(c) || 0) / 100).toFixed(2); }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayText(iso) { if (!iso) return ''; try { return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return iso; } }
  function today() { return (B.data && B.data.today) || ''; }
  function pill(s) { var p = STATUS[s] || [s, 'mut']; return '<span class="pill ' + p[1] + '">' + esc(p[0]) + '</span>'; }
  function formOpen() { return !!(B.form || B.plan || B.pay || B.exp); }
  function clientName(id) { var c = ((B.data && B.data.clients) || []).filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; }
  function planOf(id) { return ((B.data && B.data.plans) || []).filter(function (p) { return p.client_id === id; })[0]; }

  function load(force) {
    if (!force && (B.busy || B.err && Date.now() - B.at < 4000 || B.data && Date.now() - B.at < 4000)) return;
    var seq = ++B.seq; B.busy = true;
    api('GET', '/billing' + (B.month ? '?month=' + encodeURIComponent(B.month) : '')).then(function (d) {
      if (seq !== B.seq) return;
      B.data = d; B.month = d.month; B.busy = false; B.at = Date.now(); B.err = null; redraw();
    }).catch(function (e) { if (seq !== B.seq) return; B.busy = false; B.at = Date.now(); B.err = e.message === 'auth' ? null : e.message; redraw(); });
  }
  function redraw() { if (U.S.route !== 'billing') return; if (formOpen() && B.data) return; U.render(); }
  function show() { if (U.S.route === 'billing') U.render(); }
  function fail(e) { B.saving = false; if (e.message !== 'auth') U.toast('<b>Not saved.</b> ' + esc(e.message)); show(); }

  /* what is typed lives in B, so a redraw never eats it: every field names where it goes, like data-bl="form.issued" */
  var ROOTS = { form: 1, plan: 1, pay: 1, exp: 1 };
  function setPath(path, v) {
    var p = path.split('.'), o = B;
    if (!ROOTS[p[0]] || !Object.prototype.hasOwnProperty.call(ROOTS, p[0])) return;
    for (var i = 0; i < p.length - 1; i++) {
      if (!Object.prototype.hasOwnProperty.call(o, p[i]) || o[p[i]] === null || typeof o[p[i]] !== 'object') return;   /* only what is really there: no __proto__, no constructor */
      o = o[p[i]];
    }
    if (!Object.prototype.hasOwnProperty.call(o, p[p.length - 1])) return;
    o[p[p.length - 1]] = v;
  }
  function onType(e) {
    var el = e.target; if (!el || !el.getAttribute) return;
    var path = el.getAttribute('data-bl'); if (!path) return;
    setPath(path, el.value);
    if (e.type === 'change' && path === 'form.client_id' && B.form && !B.form.id) fillFromPlan();
  }
  document.addEventListener('input', onType); document.addEventListener('change', onType);
  /* picking a client who has a plan fills the one empty line with the monthly retainer */
  function fillFromPlan() {
    var f = B.form, p = f && planOf(f.client_id); if (!p) return;
    var only = f.items.length === 1 && !String(f.items[0].desc).trim() && !String(f.items[0].amount).trim();
    if (!only) return;
    f.currency = p.currency; f.items[0] = { desc: 'Monthly retainer, ' + MN[+f.issued.slice(5, 7) - 1] + ' ' + f.issued.slice(0, 4), qty: '1', amount: cents(p.amount_cents) };
    show();
  }

  function fld(label, path, val, attrs, cls) { return '<label class="f ' + (cls || '') + '">' + esc(label) + '<input data-bl="' + path + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '></label>'; }
  function sel(label, path, val, list, cls) {
    return '<label class="f ' + (cls || '') + '">' + esc(label) + '<select data-bl="' + path + '">' + list.map(function (x) { var a = Array.isArray(x) ? x[0] : x, b = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(a) + '"' + (a === val ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join('') + '</select></label>';
  }

  /* ---------- the month and what is late ---------- */
  function monthCard() {
    var d = B.data, cs = Object.keys(d.summary).sort(), y = +d.month.slice(0, 4), m = +d.month.slice(5, 7);
    var h = '<div class="card"><div class="bl-h"><h3 style="margin:0">' + esc(MN[m - 1] + ' ' + y) + '</h3><span><button type="button" class="btn sm" data-act="blmonth" data-d="-1" aria-label="Previous month">&lsaquo;</button> <button type="button" class="btn sm" data-act="blmonth" data-d="1" aria-label="Next month">&rsaquo;</button></span></div>';
    if (!cs.length) return h + '<div class="sm mut" style="margin-top:8px">Nothing billed, received or spent in this month yet.</div></div>';
    var sg = function (n) { return (n < 0 ? '-' : '') + money(Math.abs(n || 0)); };
    cs.forEach(function (c) {
      var s = d.summary[c], sp = d.split[c] || {};
      h += '<div class="bl-cur">' + esc(c) + '</div><div class="bl-sum" aria-label="' + esc(c) + '"><div><small>Billed</small><b>' + money(s.billed) + '</b></div><div><small>Received</small><b>' + money(s.received) + '</b></div><div><small>Spent</small><b>' + money(s.spent) + '</b></div><div><small>Left</small><b>' + sg(s.net) + '</b></div></div>'
        + '<div class="sm" style="margin-top:6px">A third each: Tabish ' + sg(sp.Tabish) + ', Mehak ' + sg(sp.Mehak) + ', Ali ' + sg(sp.Ali) + '</div>';
    });
    h += '<div class="sm mut" style="margin-top:8px">Thirds follow the Operating Agreement, before tax. It is a split of what is left, not a payout.</div>';
    return h + '</div>';
  }
  function overdueCard() {
    var xs = B.data.overdue; if (!xs.length) return '';
    return '<div class="card"><h3 style="margin:0 0 4px;color:var(--bad)">Overdue (' + xs.length + ')</h3>' + xs.map(function (i) {
      return '<button type="button" class="bl-r" data-act="blopen" data-id="' + esc(i.id) + '"><div><b>' + esc(i.number) + '</b> ' + esc(i.client_name || '') + '<div class="sm mut">Due ' + esc(dayText(i.due)) + ', ' + i.days_late + ' day' + (i.days_late === 1 ? '' : 's') + ' late</div></div><div class="r"><b>' + money(i.balance_cents, i.currency) + '</b></div></button>';
    }).join('') + '</div>';
  }
  function tabs() {
    return '<div class="bl-tabs" role="group" aria-label="Billing sections">' + [['invoices', 'Invoices'], ['plans', 'Clients and plans'], ['expenses', 'Expenses']].map(function (t) { return '<button type="button" class="bl-tab" data-act="bltab" data-v="' + t[0] + '" aria-pressed="' + (B.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>';
  }

  /* ---------- invoices ---------- */
  function invList() {
    var xs = B.data.invoices;
    return '<div class="card"><div class="bl-h"><h3 style="margin:0">Invoices</h3><button type="button" class="btn sm pri" data-act="blnew">New invoice</button></div>'
      + (xs.length ? xs.map(function (i) {
        return '<button type="button" class="bl-r" data-act="blopen" data-id="' + esc(i.id) + '"><div><b>' + esc(i.number) + '</b> ' + esc(i.client_name || '') + '<div class="sm mut">' + esc(dayText(i.issued)) + ', due ' + esc(dayText(i.due)) + '</div></div><div class="r"><b>' + money(i.total_cents, i.currency) + '</b><div>' + pill(i.status) + '</div></div></button>';
      }).join('') : '<div class="empty" style="margin-top:8px">No invoices yet. Make the first one with New invoice.</div>') + '</div>';
  }
  function invForm() {
    var f = B.form, cl = (B.data.clients || []).filter(function (c) { return c.stage !== 'ended' || c.id === f.client_id; }).map(function (c) { return [c.id, c.name]; });
    var h = '<div class="card"><h3 style="margin:0 0 10px">' + (f.id ? 'Edit draft' : 'New invoice') + '</h3><div class="bl-form">';
    h += f.id ? '<div class="w sm">For <b>' + esc(clientName(f.client_id)) + '</b></div>' : sel('Client', 'form.client_id', f.client_id, [['', 'Choose a client']].concat(cl), 'w');
    h += fld('Invoice date', 'form.issued', f.issued, 'type="date"') + fld('Due date', 'form.due', f.due, 'type="date"') + sel('Currency', 'form.currency', f.currency, B.data.lists.currencies, 'w');
    h += '<div class="w"><div class="sm"><b>Lines</b></div>' + f.items.map(function (it, i) {
      return '<div class="bl-line" style="margin-top:8px">' + fld('What for', 'form.items.' + i + '.desc', it.desc, 'maxlength="200" autocomplete="off"') + fld('Qty', 'form.items.' + i + '.qty', it.qty, 'inputmode="decimal" autocomplete="off"') + fld('Price each', 'form.items.' + i + '.amount', it.amount, 'inputmode="decimal" autocomplete="off" placeholder="0.00"')
        + (f.items.length > 1 ? '<button type="button" class="btn sm" data-act="blrmline" data-i="' + i + '" aria-label="Remove line ' + (i + 1) + '">&times;</button>' : '<span></span>') + '</div>';
    }).join('') + (f.items.length < 20 ? '<button type="button" class="btn sm" style="margin-top:8px" data-act="bladdline">Add a line</button>' : '') + '</div>';
    h += '<label class="f w">Note on the invoice (optional)<textarea data-bl="form.note" rows="2" maxlength="1000">' + esc(f.note || '') + '</textarea></label>';
    h += '<div class="w row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn pri sm" data-act="blsave"' + (B.saving ? ' disabled' : '') + '>Save draft</button><button type="button" class="btn sm" data-act="blcancel">Cancel</button></div></div></div>';
    return h;
  }
  function invDetail() {
    var i = B.open;
    if (!i) return '<div class="card"><div class="empty">Loading...</div></div>';
    var h = '<div class="card stack"><div class="bl-h"><div><h3 style="margin:0">' + esc(i.number) + ' ' + pill(i.status) + '</h3><div class="sm mut">' + esc(i.client.name) + (i.client.company ? ' (' + esc(i.client.company) + ')' : '') + '</div></div><button type="button" class="btn sm" data-act="blback">Back to invoices</button></div>';
    h += '<div class="sm">Dated ' + esc(dayText(i.issued)) + ', due ' + esc(dayText(i.due)) + (i.status === 'overdue' ? ', <b style="color:var(--bad)">' + i.days_late + ' day' + (i.days_late === 1 ? '' : 's') + ' late</b>' : '') + (i.opens ? '. Opened ' + i.opens + ' time' + (i.opens === 1 ? '' : 's') + ' by the client' : '') + '.</div>';
    h += '<table class="bl-t"><thead><tr><th>What for</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr></thead><tbody>' + i.items.map(function (x) { return '<tr><td>' + esc(x.desc) + '</td><td class="n">' + esc(String(x.qty)) + '</td><td class="n">' + money(x.unit_cents, i.currency) + '</td><td class="n">' + money(Math.round(x.qty * x.unit_cents), i.currency) + '</td></tr>'; }).join('')
      + '<tr><td colspan="3" class="n"><b>Total</b></td><td class="n"><b>' + money(i.total_cents, i.currency) + '</b></td></tr><tr><td colspan="3" class="n">Paid</td><td class="n">' + money(i.paid_cents, i.currency) + '</td></tr><tr><td colspan="3" class="n"><b>Balance</b></td><td class="n"><b>' + money(i.balance_cents, i.currency) + '</b></td></tr></tbody></table>';
    if (i.note) h += '<div class="sm mut" style="white-space:pre-wrap">' + esc(i.note) + '</div>';
    if (i.payments.length) {
      h += '<div><div class="sm"><b>Payments received</b></div>' + i.payments.map(function (p) {
        var ask = B.confirm === 'pay:' + p.id;
        return '<div class="bl-r"><div>' + esc(dayText(p.date)) + ' by ' + esc(p.method) + (p.note ? '<div class="sm mut">' + esc(p.note) + '</div>' : '') + '</div><div class="r"><b>' + money(p.amount_cents, i.currency) + '</b> '
          + (ask ? '<button type="button" class="btn sm" data-act="blpaydel" data-id="' + esc(p.id) + '">Yes, remove it</button>' : '<button type="button" class="btn sm" data-act="blpayask" data-id="' + esc(p.id) + '">Remove</button>') + '</div></div>';
      }).join('') + '</div>';
    }
    if (B.pay) {
      var q = B.pay;
      h += '<div class="bl-form" style="border:1px solid var(--brand);border-radius:12px;padding:12px">' + fld('Amount received', 'pay.amount', q.amount, 'inputmode="decimal" autocomplete="off"') + fld('Date received', 'pay.date', q.date, 'type="date"') + sel('How it was paid', 'pay.method', q.method, B.data.lists.methods) + fld('Note (optional)', 'pay.note', q.note, 'maxlength="300" autocomplete="off"')
        + '<div class="w row" style="gap:8px"><button type="button" class="btn pri sm" data-act="blpaysave"' + (B.saving ? ' disabled' : '') + '>Record payment</button><button type="button" class="btn sm" data-act="blpaycancel">Cancel</button></div></div>';
    }
    var a = [];
    if (i.status === 'draft') a.push('<button type="button" class="btn pri sm" data-act="blsend">Mark as sent</button><button type="button" class="btn sm" data-act="bledit">Edit</button>' + (B.confirm === 'del' ? '<button type="button" class="btn sm" data-act="bldel">Yes, delete the draft</button>' : '<button type="button" class="btn sm" data-act="bldelask">Delete draft</button>'));
    if (i.status !== 'draft' && i.status !== 'void' && i.balance_cents > 0 && !B.pay) a.push('<button type="button" class="btn pri sm" data-act="blpayopen">Record a payment</button>');
    if (i.status !== 'draft' && i.status !== 'void') a.push('<button type="button" class="btn sm" data-act="blcopymsg">Copy message</button><button type="button" class="btn sm" data-act="blcopylink">Copy link</button>');
    a.push('<a class="btn sm" href="' + esc(i.url) + '" target="_blank" rel="noopener">Open PDF</a>');
    if ((i.status === 'sent' || i.status === 'overdue') && i.paid_cents === 0) a.push(B.confirm === 'void' ? '<button type="button" class="btn sm" data-act="blvoid">Yes, void it</button>' : '<button type="button" class="btn sm" data-act="blvoidask">Void</button>');
    h += '<div class="row" style="gap:8px;flex-wrap:wrap">' + a.join('') + '</div>';
    if (i.status === 'draft') h += '<div class="sm mut">Mark it as sent when you send it. Until then the client cannot see it and its link does not open.</div>';
    else if (i.status !== 'void') h += '<div class="sm mut">The client sees this invoice in their Invoices tab. Send them this message with the link:</div><textarea readonly rows="5" style="width:100%">' + esc(i.message) + '</textarea>';
    return h + '</div>';
  }

  /* ---------- plans ---------- */
  function planForm() {
    var p = B.plan;
    return '<div class="bl-form" style="border:1px solid var(--brand);border-radius:12px;padding:12px;margin:8px 0">' + fld('Monthly amount', 'plan.amount', p.amount, 'inputmode="decimal" autocomplete="off" placeholder="1500.00"') + sel('Currency', 'plan.currency', p.currency, B.data.lists.currencies)
      + sel('Billing day of the month', 'plan.day', String(p.day), Array.from({ length: 28 }, function (_, k) { return [String(k + 1), String(k + 1)]; })) + fld('Starts (optional)', 'plan.start', p.start, 'type="date"') + fld('Note (optional)', 'plan.note', p.note, 'maxlength="1000" autocomplete="off"', 'w')
      + '<div class="w row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn pri sm" data-act="blplansave"' + (B.saving ? ' disabled' : '') + '>Save plan</button><button type="button" class="btn sm" data-act="blplancancel">Cancel</button>'
      + (planOf(p.client_id) ? (B.confirm === 'plan' ? '<button type="button" class="btn sm" data-act="blplandel">Yes, remove the plan</button>' : '<button type="button" class="btn sm" data-act="blplandelask">Remove plan</button>') : '') + '</div></div>';
  }
  function plans() {
    var cs = B.data.clients;
    return '<div class="card"><h3 style="margin:0 0 4px">Clients and plans</h3><div class="sm mut">A plan is what a client pays each month. With a plan, New invoice fills in the retainer line for you.</div>'
      + (cs.length ? cs.map(function (c) {
        var p = planOf(c.id), edit = B.plan && B.plan.client_id === c.id;
        return '<div class="bl-r" style="display:block"><div class="bl-h"><div><b>' + esc(c.name) + '</b><div class="sm mut">' + (p ? money(p.amount_cents, p.currency) + ' a month, billed on day ' + p.day : 'No plan yet') + '</div></div><div class="row" style="gap:8px;flex-wrap:wrap">'
          + (p ? '<button type="button" class="btn sm pri" data-act="blmake" data-id="' + esc(c.id) + '">Make this month\'s invoice</button>' : '') + '<button type="button" class="btn sm" data-act="blplan" data-id="' + esc(c.id) + '">' + (p ? 'Edit plan' : 'Set plan') + '</button></div></div>' + (edit ? planForm() : '') + '</div>';
      }).join('') : '<div class="empty" style="margin-top:8px">No clients yet. Add one on the Clients screen.</div>') + '</div>';
  }

  /* ---------- expenses ---------- */
  function expForm() {
    var e = B.exp, L = B.data.lists;
    return '<div class="bl-form" style="border:1px solid var(--brand);border-radius:12px;padding:12px;margin:8px 0">' + fld('Paid to', 'exp.vendor', e.vendor, 'maxlength="80" autocomplete="off"', 'w') + fld('Amount', 'exp.amount', e.amount, 'inputmode="decimal" autocomplete="off" placeholder="0.00"') + sel('Currency', 'exp.currency', e.currency, L.currencies)
      + fld('Date', 'exp.date', e.date, 'type="date"') + sel('Kind', 'exp.category', e.category, L.categories) + sel('Who paid', 'exp.paid_by', e.paid_by, L.payers) + fld('Note (optional)', 'exp.note', e.note, 'maxlength="300" autocomplete="off"', 'w')
      + '<div class="w row" style="gap:8px"><button type="button" class="btn pri sm" data-act="blexpsave"' + (B.saving ? ' disabled' : '') + '>Save expense</button><button type="button" class="btn sm" data-act="blexpcancel">Cancel</button></div></div>';
  }
  function expenses() {
    var xs = B.data.expenses;
    return '<div class="card"><div class="bl-h"><h3 style="margin:0">Expenses in ' + esc(MN[+B.data.month.slice(5, 7) - 1]) + '</h3>' + (B.exp ? '' : '<button type="button" class="btn sm pri" data-act="blexpnew">Add expense</button>') + '</div>' + (B.exp ? expForm() : '')
      + (xs.length ? xs.map(function (x) {
        var ask = B.confirm === 'exp:' + x.id;
        return '<div class="bl-r"><div><b>' + esc(x.vendor) + '</b><div class="sm mut">' + esc(dayText(x.date)) + ', ' + esc(x.category) + ', paid by ' + esc(x.paid_by) + (x.note ? ', ' + esc(x.note) : '') + '</div></div><div class="r"><b>' + money(x.amount_cents, x.currency) + '</b> '
          + (ask ? '<button type="button" class="btn sm" data-act="blexpdel" data-id="' + esc(x.id) + '">Yes, remove it</button>' : '<button type="button" class="btn sm" data-act="blexpask" data-id="' + esc(x.id) + '">Remove</button>') + '</div></div>';
      }).join('') : '<div class="empty" style="margin-top:8px">No expenses in this month.</div>') + '</div>';
  }

  U.screens.billing = function () {
    load(false);
    var head = '<div class="head"><div><h1>Billing</h1><div class="sub">Invoices, who paid, and what we spent. Founders only. Clients see only their own invoices.</div></div></div>';
    if (B.err) return '<div class="stack">' + head + '<div class="banner warn">' + esc(B.err) + ' <button type="button" class="btn sm" data-act="blretry">Try again</button></div></div>';
    if (!B.data) return '<div class="stack">' + head + '<div class="empty">Loading...</div></div>';
    var body;
    if (B.openId) body = invDetail();
    else if (B.form) body = invForm();
    else body = tabs() + (B.tab === 'plans' ? plans() : B.tab === 'expenses' ? expenses() : invList());
    var inList = !(B.openId || B.form);   /* the month and the overdue list are for the list view; an open invoice gets the whole screen */
    return '<div class="stack">' + head + (inList ? monthCard() + overdueCard() : '') + body + '</div>';
  };

  /* ---------- actions ---------- */
  var A = U.acts;
  function reload() { load(true); }
  function openInvoice(i) { B.open = i; B.openId = i.id; B.form = null; B.pay = null; B.confirm = null; B.saving = false; reload(); show(); window.scrollTo(0, 0); }
  A.blretry = function () { B.err = null; reload(); U.render(); };
  A.bltab = function (el) { B.tab = el.getAttribute('data-v'); B.plan = null; B.exp = null; B.confirm = null; U.render(); };
  A.blmonth = function (el) {
    var d = +el.getAttribute('data-d'), y = +B.month.slice(0, 4), m = +B.month.slice(5, 7) - 1 + d;
    var t = new Date(Date.UTC(y, m, 1)); B.month = t.toISOString().slice(0, 7); reload();
  };
  A.blopen = function (el) {
    var id = el.getAttribute('data-id'); B.openId = id; B.open = null; B.form = null; B.pay = null; B.confirm = null; U.render(); window.scrollTo(0, 0);
    api('GET', '/billing/invoices/' + encodeURIComponent(id)).then(function (i) { if (B.openId === id) { B.open = i; show(); } }).catch(function (e) { B.openId = null; fail(e); });
  };
  A.blback = function () { B.openId = null; B.open = null; B.pay = null; B.confirm = null; reload(); U.render(); };
  A.blnew = function () {
    var t = today(); B.form = { id: null, client_id: '', issued: t, due: addDays(t, 14), currency: 'USD', note: '', items: [{ desc: '', qty: '1', amount: '' }] }; B.confirm = null; U.render(); window.scrollTo(0, 0);
  };
  A.blmake = function (el) {
    var id = el.getAttribute('data-id'); if (B.saving) return; B.saving = true;
    api('POST', '/billing/invoices', { client_id: id }).then(function (i) { B.saving = false; U.toast('Draft invoice ' + esc(i.number) + ' made from the plan.'); B.tab = 'invoices'; openInvoice(i); }).catch(fail);
  };
  A.bladdline = function () { if (B.form && B.form.items.length < 20) { B.form.items.push({ desc: '', qty: '1', amount: '' }); U.render(); } };
  A.blrmline = function (el) { if (B.form && B.form.items.length > 1) { B.form.items.splice(+el.getAttribute('data-i'), 1); U.render(); } };
  A.blcancel = function () { var id = B.form && B.form.id; B.form = null; if (!id) { B.openId = null; B.open = null; } U.render(); };
  A.bledit = function () {
    var i = B.open; if (!i || i.status !== 'draft') return;
    B.form = { id: i.id, client_id: i.client_id, issued: i.issued, due: i.due, currency: i.currency, note: i.note || '', items: i.items.map(function (x) { return { desc: x.desc, qty: String(x.qty), amount: cents(x.unit_cents) }; }) }; U.render();
  };
  A.blsave = function () {
    var f = B.form; if (!f || B.saving) return;
    if (!f.id && !f.client_id) { U.toast('Choose a client.'); return; }
    var body = { issued: f.issued, due: f.due, currency: f.currency, note: f.note, items: f.items.map(function (x) { return { desc: x.desc, qty: x.qty, amount: x.amount }; }) };
    if (!f.id) body.client_id = f.client_id;
    B.saving = true;
    api(f.id ? 'PUT' : 'POST', '/billing/invoices' + (f.id ? '/' + f.id : ''), body).then(function (i) { B.saving = false; B.form = null; U.toast('Saved as a draft.'); openInvoice(i); }).catch(fail);
  };
  A.blsend = function () {
    var i = B.open; if (!i || B.saving) return; B.saving = true;
    api('POST', '/billing/invoices/' + i.id + '/send', {}).then(function (n) { B.saving = false; B.open = n; B.confirm = null; U.toast('Marked as sent. Copy the message and send it to the client.'); reload(); show(); }).catch(fail);
  };
  A.bldelask = function () { B.confirm = 'del'; U.render(); };
  A.bldel = function () {
    var i = B.open; if (!i || B.saving) return; B.saving = true;
    api('DELETE', '/billing/invoices/' + i.id).then(function () { B.saving = false; B.openId = null; B.open = null; B.confirm = null; U.toast('Draft deleted.'); reload(); show(); }).catch(fail);
  };
  A.blvoidask = function () { B.confirm = 'void'; U.render(); };
  A.blvoid = function () {
    var i = B.open; if (!i || B.saving) return; B.saving = true;
    api('POST', '/billing/invoices/' + i.id + '/void', {}).then(function (n) { B.saving = false; B.open = n; B.confirm = null; U.toast('Invoice voided. Its link no longer opens.'); reload(); show(); }).catch(fail);
  };
  A.blcopymsg = function (el) { if (B.open) U.copy(B.open.message, el); };
  A.blcopylink = function (el) { if (B.open) U.copy(B.open.url, el); };
  A.blpayopen = function () { var i = B.open; if (!i) return; B.pay = { amount: cents(i.balance_cents), date: today(), method: 'bank', note: '' }; U.render(); };
  A.blpaycancel = function () { B.pay = null; U.render(); };
  A.blpaysave = function () {
    var i = B.open, q = B.pay; if (!i || !q || B.saving) return; B.saving = true;
    api('POST', '/billing/invoices/' + i.id + '/payments', { amount: q.amount, date: q.date, method: q.method, note: q.note }, { 'x-uns-key': 'pay' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) }).then(function (n) { B.saving = false; B.pay = null; B.open = n; U.toast(n.status === 'paid' ? 'Payment recorded. This invoice is paid.' : 'Payment recorded.'); reload(); show(); }).catch(fail);
  };
  A.blpayask = function (el) { B.confirm = 'pay:' + el.getAttribute('data-id'); U.render(); };
  A.blpaydel = function (el) {
    var i = B.open; if (!i || B.saving) return; B.saving = true;
    api('DELETE', '/billing/invoices/' + i.id + '/payments/' + encodeURIComponent(el.getAttribute('data-id'))).then(function (n) { B.saving = false; B.open = n; B.confirm = null; U.toast('Payment removed.'); reload(); show(); }).catch(fail);
  };
  A.blplan = function (el) {
    var id = el.getAttribute('data-id'), p = planOf(id);
    B.plan = { client_id: id, amount: p ? cents(p.amount_cents) : '', currency: p ? p.currency : 'USD', day: p ? p.day : 1, start: p && p.start ? p.start : '', note: p ? p.note : '' }; B.confirm = null; U.render();
  };
  A.blplancancel = function () { B.plan = null; B.confirm = null; U.render(); };
  A.blplansave = function () {
    var p = B.plan; if (!p || B.saving) return; B.saving = true;
    api('PUT', '/billing/plans/' + encodeURIComponent(p.client_id), { amount: p.amount, currency: p.currency, day: Number(p.day), start: p.start || null, note: p.note }).then(function () { B.saving = false; B.plan = null; U.toast('Plan saved.'); reload(); show(); }).catch(fail);
  };
  A.blplandelask = function () { B.confirm = 'plan'; U.render(); };
  A.blplandel = function () {
    var p = B.plan; if (!p || B.saving) return; B.saving = true;
    api('DELETE', '/billing/plans/' + encodeURIComponent(p.client_id)).then(function () { B.saving = false; B.plan = null; B.confirm = null; U.toast('Plan removed.'); reload(); show(); }).catch(fail);
  };
  A.blexpnew = function () { B.exp = { vendor: '', amount: '', currency: 'USD', date: today(), category: 'tools', paid_by: 'Tabish', note: '' }; U.render(); };
  A.blexpcancel = function () { B.exp = null; U.render(); };
  A.blexpsave = function () {
    var e = B.exp; if (!e || B.saving) return; B.saving = true;
    api('POST', '/billing/expenses', { vendor: e.vendor, amount: e.amount, currency: e.currency, date: e.date, category: e.category, paid_by: e.paid_by, note: e.note }).then(function () { B.saving = false; B.exp = null; U.toast('Expense saved.'); reload(); show(); }).catch(fail);
  };
  A.blexpask = function (el) { B.confirm = 'exp:' + el.getAttribute('data-id'); U.render(); };
  A.blexpdel = function (el) {
    if (B.saving) return; B.saving = true;
    api('DELETE', '/billing/expenses/' + encodeURIComponent(el.getAttribute('data-id'))).then(function () { B.saving = false; B.confirm = null; U.toast('Expense removed.'); reload(); show(); }).catch(fail);
  };
})();
