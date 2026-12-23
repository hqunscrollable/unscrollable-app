/* 1.9.50: every action shows it is working.
   Pure rules first (when the top bar shows, when to say "still working"), then the page glue.
   The glue marks the button that was pressed (spinner, ignores a second press) and runs a thin bar along the top. */
(function () {
  'use strict';
  var W = window;
  var WRITE_AT = 150, READ_AT = 600, SLOW_AT = 8000, STALE = 6 * 60000, MAX = 200;
  var WRITES = { POST: 1, PUT: 1, PATCH: 1, DELETE: 1 };

  /* moving around the app is covered by the top bar; only real action buttons get the spinner */
  var MOVES = { nav: 1, fold: 1, rail: 1, acct: 1, door: 1, theme: 1, menu: 1, reset: 1, acctab: 1 };
  function markable(act) { return typeof act === 'string' && act !== '' && MOVES[act] !== 1; }

  function isWrite(method) { return typeof method === 'string' && WRITES[method.toUpperCase()] === 1; }

  /* reqs: [{ t0, write }]. A save or send shows the bar fast, a plain screen load waits so quick loads do not flash it. */
  function view(reqs, now) {
    var out = { bar: false, slow: false, n: 0 };
    if (!Array.isArray(reqs)) return out;
    if (typeof now !== 'number' || !isFinite(now)) now = Date.now();
    for (var i = 0; i < reqs.length; i++) {
      var r = reqs[i];
      if (!r || typeof r.t0 !== 'number' || !isFinite(r.t0)) continue;
      var age = now - r.t0;
      if (age > STALE) continue;
      out.n++;
      if (age >= (r.write ? WRITE_AT : READ_AT)) out.bar = true;
      if (age >= SLOW_AT) out.slow = true;
    }
    return out;
  }

  function text(v) {
    if (!v || typeof v !== 'object' || !v.bar) return '';
    return v.slow ? 'Still working. Slow connection.' : 'Working';
  }

  function tracker() {
    var list = {}, seq = 0, count = 0;
    return {
      begin: function (method, now) {
        if (count >= MAX) return 0;
        var id = ++seq;
        list[id] = { t0: typeof now === 'number' ? now : Date.now(), write: isWrite(method) };
        count++;
        return id;
      },
      end: function (id) { if (id && list[id]) { delete list[id]; count--; } },
      view: function (now) { var a = []; for (var k in list) a.push(list[k]); return view(a, now); }
    };
  }

  W.UNSBusy = { view: view, text: text, tracker: tracker, isWrite: isWrite, markable: markable };

  /* ---------- page glue (skipped when there is no page, as in the unit tests) ---------- */
  var d = W.document;
  if (!d || !d.addEventListener || !d.createElement) return;

  var T = tracker(), cur = null, bar = null, note = null, timer = null, marks = {};

  function ensure() {
    if (bar || !d.body) return;
    bar = d.createElement('div'); bar.id = 'uns-bar'; bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Working'); bar.hidden = true;
    bar.appendChild(d.createElement('i'));
    note = d.createElement('div'); note.id = 'uns-busy-note'; note.setAttribute('role', 'status'); note.setAttribute('aria-live', 'polite'); note.hidden = true;
    d.body.appendChild(bar); d.body.appendChild(note);
  }

  function paint() {
    ensure(); if (!bar) return;
    var v = T.view(Date.now());
    bar.hidden = !v.bar;
    var t = text(v);
    note.textContent = v.slow ? t : '';
    note.hidden = !v.slow;
    if (!v.n && timer) { clearInterval(timer); timer = null; }
  }

  function mark(el) {
    el.__busyN = (el.__busyN || 0) + 1;
    el.setAttribute('aria-busy', 'true');
  }
  function unmark(el) {
    el.__busyN = (el.__busyN || 1) - 1;
    if (el.__busyN <= 0) { el.__busyN = 0; el.removeAttribute('aria-busy'); }
  }

  /* api.js calls these around every request */
  W.UNSBusy.begin = function (method) {
    var id = T.begin(method, Date.now());
    if (id && cur) { marks[id] = cur; mark(cur); }
    if (!timer) timer = setInterval(paint, 100);
    paint();
    return id;
  };
  W.UNSBusy.end = function (id) {
    if (!id) return;
    T.end(id);
    if (marks[id]) { unmark(marks[id]); delete marks[id]; }
    paint();
  };

  /* the press: a capture listener runs before the app's own handler, so a second press on a busy button never reaches it */
  d.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    cur = null;
    if (!el) return;
    if (el.getAttribute('aria-busy') === 'true') { e.preventDefault(); e.stopImmediatePropagation(); return; }
    /* tabs, filters and segment buttons keep their look: they only get the top bar */
    if (!markable(el.getAttribute('data-act')) || el.hasAttribute('aria-pressed') || (el.closest && el.closest('.tabs,.seg,.chips,nav'))) return;
    cur = el;
    /* the app's handler runs now and starts its requests at once, so those attach to this button, and so does a follow-up request chained straight after. A timer, a poll or a later press never does. */
    var mine = el; setTimeout(function () { if (cur === mine) cur = null; }, 0);
  }, true);
})();
