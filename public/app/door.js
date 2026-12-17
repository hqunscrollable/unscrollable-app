/* The client door (1.9.0), and since 1.9.13 a client's own space when she signs in. One private link per client, or her own sign-in.
   The token sits after the # in the link, so it is never sent to the server in a page address or a referrer. It goes in the x-door header.
   Everything from the server is added with textContent, never as HTML. Images and PDFs are fetched with the header and shown as data. */
(function () {
  var token = String(location.hash || '').slice(1), openAfter = '';
  /* 1.9.13: #post=<id> opens one post (an approval link opened while she is signed in) */
  var pm = /^post=(po_[0-9a-f]{6,32})$/.exec(token); if (pm) { openAfter = pm[1]; token = ''; }
  /* 1.9.43: #<code>.<item id> is a link for ONE approval item. It needs no sign-in and shows that item alone (read, comment, approve). */
  var itemOnly = '', im = /^(cd_[0-9a-f]{64})\.(ci_[0-9a-f]{12})$/.exec(token); if (im) { token = im[1]; itemOnly = im[2]; }
  /* LinkedIn (1.9.3): LinkedIn sends the client back to /app/c/#li=<word>, without the door code.
     So before leaving we keep the code in this tab only (sessionStorage), and put it back here. */
  var liBack = '';
  var lm = /^li=(\w+)$/.exec(token);
  if (lm) {
    liBack = lm[1]; token = '';
    try { token = sessionStorage.getItem('uns_door') || ''; sessionStorage.removeItem('uns_door'); } catch (e) { /* private mode */ }
    if (/^cd_[0-9a-f]{64}$/.test(token)) { try { history.replaceState(null, '', location.pathname + '#' + token); } catch (e) { /* old browser */ } } else token = '';
  }
  var app = document.getElementById('app');
  var D = null, P = null, busy = false, quote = '', open = '', size = window.innerWidth < 600 ? 'phone' : 'desktop', fileData = {};
  var entered = false, monthAt = null, suggestDay = '';   /* 1.9.13: the month she is looking at, and the day she is suggesting a post for */
  function heads(json) { var h = { 'x-uns': '1' }; if (json) h['content-type'] = 'application/json'; if (token) h['x-door'] = token; return h; }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else if (k === 'on') Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); }); else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function api(method, path, body) {
    return fetch('/app/api/door' + path, { method: method, credentials: 'same-origin', headers: heads(true), body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw { status: 0, message: 'No connection. Check your internet and try again.' }; })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { j.status = r.status; j.message = j.error || 'Something went wrong. Try again.'; throw j; } return j; }); });
  }
  function fileAsData(f) {
    if (fileData[f.id]) return Promise.resolve(fileData[f.id]);
    return fetch('/app/api/door/files/' + encodeURIComponent(f.id), { credentials: 'same-origin', headers: heads(false) }).then(function (r) { if (!r.ok) throw new Error('file'); return r.blob(); })
      .then(function (b) { return new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.readAsDataURL(b); }); })
      .then(function (d) { fileData[f.id] = d; return d; });
  }
  var fmt = new Intl.NumberFormat(undefined);
  function num(n) { return n == null ? '–' : fmt.format(n); }
  function day(d) { try { return new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); } catch (e) { return d; } }
  function dayParts(d) { var x = new Date(d + 'T12:00:00Z'); return { dd: String(x.getUTCDate()), mm: x.toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' }) }; }
  function when(iso) { try { return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function plan(p) { if (!p) return ''; return day(p.date) + (p.time ? ', ' + p.time : '') + (p.tz ? ' (' + p.tz.split('/').pop().replace(/_/g, ' ') + ')' : ''); }
  function message(title, text) { app.className = ''; app.textContent = ''; app.appendChild(el('div', { 'class': 'card hero' }, [el('h1', { text: title }), el('p', { 'class': 'mute', text: text })])); }

  /* ---------- home ---------- */
  function row(item, right, onOpen) {
    return el('button', { type: 'button', 'class': 'drow', on: { click: onOpen } }, [el('span', { 'class': 'dmain' }, [el('b', { text: item.label }), el('small', { text: item.ref + (item.sub ? '  ·  ' + item.sub : '') })]), right ? el('span', { 'class': 'dside', text: right }) : null]);
  }
  function zone(title, cls, kids) { return el('section', { 'class': 'zone ' + cls }, [el('h2', { 'class': 'zone-t', text: title }), el('div', { 'class': 'zgrid' }, kids)]); }
  function pick(has, card, title, text) { return has ? card : el('section', { 'class': 'card quiet' }, [el('h2', { text: title }), el('p', { 'class': 'mute', text: text })]); }
  function home() {
    app.textContent = ''; app.className = 'home' + (entered ? '' : ' enter'); entered = true;
    var w = D.waiting.length, first = String(D.name).split(' ')[0], iw = (D.items || []).filter(function (x) { return x.status === 'pending'; }).length;
    app.appendChild(el('header', { 'class': 'hello' }, [
      el('div', { 'class': 'brandrow' }, [el('div', { 'class': 'brandl' }, [el('img', { 'class': 'lg-dark', src: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%2218%203%2060%2082%22%3E%3Cpath%20fill%3D%22%238C9EFF%22%20d%3D%22M24%2021%20H38%20V56%20A12%2012%200%200%200%2062%2056%20V38%20C62.5%2027%2064.5%2019%2066.8%2015.8%20Q68.6%2013.4%2070.6%2016.6%20C73.4%2022%2075.2%2028%2076%2034%20V56%20A26%2026%200%200%201%2024%2056%20Z%22%2F%3E%3Ccircle%20fill%3D%22%238C9EFF%22%20cx%3D%2231%22%20cy%3D%2216%22%20r%3D%2211%22%2F%3E%3Ccircle%20fill%3D%22%230F1115%22%20cx%3D%2231%22%20cy%3D%2216%22%20r%3D%224.2%22%2F%3E%3C%2Fsvg%3E', alt: '', width: '26', height: '36' }), el('img', { 'class': 'lg-light', src: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%2218%203%2060%2082%22%3E%3Cpath%20fill%3D%22%234A5BD6%22%20d%3D%22M24%2021%20H38%20V56%20A12%2012%200%200%200%2062%2056%20V38%20C62.5%2027%2064.5%2019%2066.8%2015.8%20Q68.6%2013.4%2070.6%2016.6%20C73.4%2022%2075.2%2028%2076%2034%20V56%20A26%2026%200%200%201%2024%2056%20Z%22%2F%3E%3Ccircle%20fill%3D%22%234A5BD6%22%20cx%3D%2231%22%20cy%3D%2216%22%20r%3D%2211%22%2F%3E%3Ccircle%20fill%3D%22%238C9EFF%22%20cx%3D%2231%22%20cy%3D%2216%22%20r%3D%224.2%22%2F%3E%3C%2Fsvg%3E', alt: '', width: '26', height: '36' }), el('span', { 'class': 'wm', text: 'Unscrollable' })]), D.company ? el('span', { 'class': 'tag peri', text: D.company }) : null]),
      el('h1', {}, ['Hi ', el('em', { text: first + '.' })]),
      el('p', { 'class': 'mute sub1', text: w ? (w === 1 ? 'One post is waiting for your yes.' : w + ' posts are waiting for your yes.') + (iw ? ' And ' + (iw === 1 ? 'one more thing.' : iw + ' more things.') : '') : iw ? (iw === 1 ? 'One thing is waiting for your yes.' : iw + ' things are waiting for your yes.') : 'Nothing is waiting on you.' })]));

    var hero = el('section', { 'class': 'card hero' + (w || iw ? '' : ' state-approved') }, [el('span', { 'class': 'tag' + (w || iw ? '' : ' mint'), text: w || iw ? 'Your turn' : 'All clear' }), el('h2', { 'class': 'big', text: w ? (w === 1 ? 'One post needs your yes.' : w + ' posts need your yes.') : iw ? (iw === 1 ? 'One thing needs your yes.' : iw + ' things need your yes.') : ((D.comments_due || []).length ? 'No drafts need your yes right now.' : 'Nothing needs you right now.') }),
      el('p', { 'class': 'lead', text: w ? 'Open each one, read it the way it will look on LinkedIn, then approve it or tell us what to change.' : iw ? 'No posts right now. Open each one below, then approve it or tell us what to change.' : 'We will show new drafts here as soon as they are ready for you.' })]);
    if (w) hero.appendChild(el('div', { 'class': 'dlist' }, D.waiting.map(function (x) { return row({ label: x.label, ref: x.ref, sub: 'Draft ' + x.draft + (x.date ? ', planned ' + day(x.date) : '') }, 'Review', function () { openPost(x.id); }); })));
    var main = el('div', { 'class': 'c-main' }), dc = dueCard(); if (dc) main.appendChild(dc);
    main.appendChild(hero);
    var ic = itemsHomeCard(); if (ic) main.appendChild(ic);   /* 1.9.28 */

    var N = D.numbers;
    var numCard = el('section', { 'class': 'card c-side' }, [el('h2', { text: 'Your numbers' }),
      N.posts ? el('div', { 'class': 'tiles' }, [['Impressions', num(N.impressions)], ['Reactions', num(N.reactions)], ['Comments', num(N.comments)], ['Engagement', N.engagement_rate == null ? '–' : N.engagement_rate + '%']].map(function (t) { return el('div', { 'class': 'tile' }, [el('b', { text: t[1] }), el('span', { text: t[0] })]); }))
        : el('p', { 'class': 'mute', text: 'Numbers appear here once your first post is live and we have added its results.' }),
      N.posts ? el('p', { 'class': 'hint', text: 'From ' + N.posts + ' live post' + (N.posts === 1 ? '' : 's') + '. Engagement is reactions, comments and reposts as a share of impressions.' }) : null]);

    var cal = el('section', { 'class': 'card c-cal' }, [el('h2', { 'class': 'eyebrow', text: 'Your calendar' }), el('h2', { 'class': 'display', text: 'Tap a day. Suggest a post.' }), el('p', { 'class': 'mute', text: 'Pick any day ahead. We write it up and send it to you for your yes.' })]);
    cal.appendChild(calendarView());
    app.appendChild(zone('Needs you', 'z-now', [main, numCard]));
    app.appendChild(zone('Plan ahead', 'z-plan', [cal]));

    var more = [];
    more.push(pick(D.coming.length, el('section', { 'class': 'card' }, [el('h2', { text: 'Approved, going out' }), el('div', { 'class': 'dlist' }, D.coming.map(function (x) { return row({ label: x.label, ref: x.ref, sub: x.date ? day(x.date) + (x.time ? ', ' + x.time : '') : 'Date to be set' }, x.status === 'scheduled' ? 'Scheduled' : 'Approved', function () { openPost(x.id); }); }))]), 'Approved, going out', 'Nothing approved and waiting.'));
    more.push(pick(D.live.length, el('section', { 'class': 'card' }, [el('h2', { text: 'Live on LinkedIn' }), el('div', { 'class': 'dlist' }, D.live.map(function (x) { return row({ label: x.label, ref: x.ref, sub: (x.published_at ? when(x.published_at) : '') + (x.numbers && x.numbers.impressions != null ? '  ·  ' + num(x.numbers.impressions) + ' impressions' : '') }, 'Open', function () { openPost(x.id); }); }))]), 'Live on LinkedIn', 'Posts show here once they are live.'));
    more.push(pick(D.with_us.length, el('section', { 'class': 'card' }, [el('h2', { text: 'With us' }), el('p', { 'class': 'mute', text: 'We are writing or changing these. You will see them above when they are ready for you.' }),
      el('div', { 'class': 'dlist' }, D.with_us.map(function (x) { return el('div', { 'class': 'drow static' }, [el('span', { 'class': 'dmain' }, [el('b', { text: x.label }), el('small', { text: x.ref + '  ·  ' + (x.status === 'feedback' ? 'Making your changes' : 'Being written') })])]); }))]), 'With us', 'Nothing with us right now.'));
    app.appendChild(zone('Posts', 'z-posts', more));
    if ((D.reports || []).length) app.appendChild(zone('Reports', 'z-reports', [reportsCard()]));
    if ((D.invoices || []).length) app.appendChild(zone('Invoices', 'z-invoices', [invoicesCard()]));
    app.appendChild(zone('Connections', 'z-link', [liCard()]));
    if (D.signed_in) app.appendChild(el('div', { 'class': 'foot' }, [el('p', { 'class': 'mute', text: 'You stay signed in on this device. Your space is yours only.' }), el('button', { type: 'button', on: { click: signOut } }, ['Sign out'])]));
    else app.appendChild(el('p', { 'class': 'foot mute', text: 'This is your private link. Please do not forward it. If you think someone else has it, tell us and we will switch it off.' }));
  }
  /* ---------- 1.9.14: Month, Week and Agenda, and suggesting a post (from 1.9.13) ----------
     What she sees comes only from the lists the server already sends her (UNSCal.clientEntries). Words are added with textContent. */
  var calView = 'month', dayAt = '', weekAt = '', KC = window.UNSCal;
  var STAT_TXT = { yes: 'Needs your yes', up: 'Coming up', live: 'Live', writing: 'In progress' };
  var KIND_TXT = { post: 'Post', call: 'Call', meeting: 'Meeting', event: 'Date', checkin: 'Check-in', pilot_end: 'Pilot ends' };
  function todayIso() { return D.today || new Date().toISOString().slice(0, 10); }
  function longDay(d) { try { return new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); } catch (e) { return d; } }
  function refsOf() { var m = {}; [D.waiting, D.coming, D.with_us, D.live].forEach(function (l) { (l || []).forEach(function (x) { if (x && x.id && x.ref) m[x.id] = x.ref; }); }); return m; }
  function dotEl(e) { var d = KC.clientDot(e); return el('span', { 'class': 'cv-dot ' + d.tone + (d.hollow ? ' h' : ''), 'aria-hidden': 'true' }); }
  function cvRow(e, refs, timecol) {
    var link = e.kind === 'post' && e.id, ref = e.kind === 'post' && e.status !== 'writing' ? refs[e.id] : '';
    var right = e.status === 'call' ? (KIND_TXT[e.kind] || 'Date') : STAT_TXT[e.status] || '';
    var kids = [];
    if (timecol) kids.push(el('span', { 'class': 'cv-tc', text: e.time || '' }));
    kids.push(dotEl(e), el('span', { 'class': 'cv-rb' }, [el('span', { 'class': 'cv-rt', text: (ref ? ref + ' ' : '') + e.label }), !timecol && e.time ? el('span', { 'class': 'cv-rs', text: e.time }) : null]), el('span', { 'class': 'cv-rk s-' + e.status, text: right }));
    var r = el(link ? 'button' : 'div', link ? { type: 'button', 'class': 'cv-row' } : { 'class': 'cv-row' }, kids);
    if (link) r.addEventListener('click', function () { openPost(e.id); });
    return r;
  }
  function suggestBtn(day, text) {
    return el('button', { type: 'button', 'class': 'cv-sug', on: { click: function () { suggestDay = day; home(); var f = document.getElementById('sgText'); if (f) { f.focus(); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); } } } }, [text]);
  }
  function needsBanner(inAgenda) {
    var w = KC.needsYes(D); if (!w.length) return null;
    if (inAgenda) return el('div', { 'class': 'cv-need card-in' }, [el('div', { 'class': 'cv-nt' }, [el('span', { 'class': 'cv-dot s-yes', 'aria-hidden': 'true' }), el('b', { text: 'Needs your yes' })])].concat(w.map(function (x) {
      return el('div', { 'class': 'cv-nrow' }, [el('b', { text: x.ref + ' ' + x.label }), el('small', { text: 'Draft ' + x.draft + ' ready for you to read' }), el('button', { type: 'button', 'class': 'pri', on: { click: function () { openPost(x.id); } } }, ['Review post'])]);
    })));
    var f = w[0];
    return el('div', { 'class': 'cv-need slim' }, [el('div', { 'class': 'cv-nrow' }, [el('b', { text: w.length === 1 ? '1 post needs your yes' : w.length + ' posts need your yes' }), el('small', { text: f.ref + ' ' + f.label + (w.length > 1 ? ' and ' + (w.length - 1) + ' more' : '') })]), el('button', { type: 'button', 'class': 'pri', on: { click: function () { openPost(f.id); } } }, ['Review'])]);
  }
  function calendarView() {
    var today = todayIso(), E = KC.clientEntries(D), refs = refsOf();
    if (!monthAt) monthAt = { y: +today.slice(0, 4), m: +today.slice(5, 7) - 1 };
    if (!weekAt) weekAt = KC.weekStart(today);
    if (!dayAt) dayAt = today;
    var box = el('div', { 'class': 'cv-body' });
    var seg = el('div', { 'class': 'cv-seg', role: 'group', 'aria-label': 'Calendar view' }, [['month', 'Month'], ['week', 'Week'], ['agenda', 'Agenda']].map(function (v) {
      return el('button', { type: 'button', 'aria-pressed': String(calView === v[0]), on: { click: function () { calView = v[0]; if (v[0] === 'week') weekAt = KC.weekStart(dayAt || today); home(); } } }, [v[1]]);
    }));
    box.appendChild(seg);
    var nb = needsBanner(calView === 'agenda'); if (nb && calView !== 'agenda') box.appendChild(nb);
    if (calView === 'month') {
      var nav = function (d) { return function () { monthAt = KC.addMonths(monthAt.y, monthAt.m, d); dayAt = KC.monthCells(monthAt.y, monthAt.m).filter(function (c) { return c.iso; })[0].iso; home(); }; };
      box.appendChild(navRow(KC.monthLabel(monthAt.y, monthAt.m), nav(-1), nav(1), 'month'));
      var lap = el('div', { 'class': 'cv-lap' });
      var by = {}; E.forEach(function (e) { (by[e.date] = by[e.date] || []).push(e); });
      var grid = el('div', { 'class': 'cv-gridw' }), g = el('div', { 'class': 'cv-grid', role: 'group', 'aria-label': KC.monthLabel(monthAt.y, monthAt.m) });
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach(function (d) { g.appendChild(el('span', { 'class': 'cv-dh', 'aria-hidden': 'true', text: d })); });
      KC.monthCells(monthAt.y, monthAt.m).forEach(function (c) {
        if (!c.iso) { g.appendChild(el('span', { 'class': 'cv-cell blank' })); return; }
        var es = by[c.iso] || [], dd = KC.dotsFor(es, KC.clientDot);
        var b = el('button', { type: 'button', 'class': 'cv-cell' + (c.iso === today ? ' today' : '') + (c.iso === dayAt ? ' sel' : ''), 'aria-label': longDay(c.iso) + (es.length ? ', ' + es.length + ' planned' : '') }, [el('b', { text: String(c.d) }), el('span', { 'class': 'cv-dots' }, dd.dots.map(function (d) { return el('span', { 'class': 'cv-dot ' + d.tone + (d.hollow ? ' h' : '') }); }))]);
        b.addEventListener('click', function () { dayAt = c.iso; home(); });
        g.appendChild(b);
      });
      grid.appendChild(g);
      grid.appendChild(el('div', { 'class': 'cv-key' }, [['s-yes', 'Needs your yes'], ['s-up', 'Coming up'], ['s-live', 'Live'], ['h', 'Being written or call']].map(function (k) { return el('span', {}, [el('i', { 'class': 'cv-dot ' + (k[0] === 'h' ? 'h' : k[0]) }), k[1]]); })));
      lap.appendChild(grid);
      var day1 = el('div', { 'class': 'cv-day' }, [el('h3', { text: longDay(dayAt) })]);
      var list = by[dayAt] || [];
      list.slice().sort(function (a, b) { return String(a.time || '99').localeCompare(String(b.time || '99')); }).forEach(function (e) { day1.appendChild(cvRow(e, refs, false)); });
      if (!list.length) day1.appendChild(el('p', { 'class': 'mute', text: 'Nothing planned for this day.' }));
      if (dayAt >= today) day1.appendChild(suggestBtn(dayAt, 'Suggest a post for this day'));
      if (suggestDay) day1.appendChild(suggestForm());
      lap.appendChild(day1);
      box.appendChild(lap);
    } else if (calView === 'week') {
      var wn = function (d) { return function () { weekAt = KC.addDays(weekAt, 7 * d); dayAt = ''; home(); }; };
      box.appendChild(navRow(KC.weekLabel(weekAt), wn(-1), wn(1), 'week'));
      var wl = el('div', { 'class': 'cv-wkl' });
      KC.weekCards(E, weekAt).forEach(function (c) {
        var x = new Date(c.iso + 'T12:00:00Z'), wd = x.toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
        var dn = el('div', { 'class': 'cv-wd' }, [el('small', { text: wd }), el('b', { text: String(x.getUTCDate()) })]);
        var card = el('div', { 'class': 'cv-wk' + (c.iso === today ? ' today' : '') + (c.items.length ? '' : ' none') }, [dn]);
        var wb = el('div', { 'class': 'cv-wb' });
        c.items.forEach(function (e) { wb.appendChild(cvRow(e, refs, false)); });
        if (!c.items.length) wb.appendChild(el('span', { 'class': 'cv-none', text: 'Nothing planned' }));
        if (c.iso >= today && !c.items.length) wb.appendChild(el('button', { type: 'button', 'class': 'cv-mini', on: { click: function () { suggestDay = c.iso; home(); var f = document.getElementById('sgText'); if (f) { f.focus(); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); } } } }, ['Suggest']));
        card.appendChild(wb); wl.appendChild(card);
      });
      box.appendChild(wl);
      if (suggestDay) box.appendChild(suggestForm());
    } else {
      if (nb) box.appendChild(nb);
      var groups = KC.agendaGroups(E, today);
      if (!groups.length) box.appendChild(el('p', { 'class': 'mute', text: 'Nothing planned yet.' }));
      groups.forEach(function (gp) {
        box.appendChild(el('div', { 'class': 'cv-gh' + (gp.date === today ? ' now' : ''), text: (gp.date === today ? 'Today · ' : '') + longDay(gp.date) }));
        box.appendChild(el('div', { 'class': 'cv-card' }, gp.items.map(function (e) { return cvRow(e, refs, true); })));
      });
      box.appendChild(el('button', { type: 'button', 'class': 'cv-sug', on: { click: function () { calView = 'month'; dayAt = today; home(); } } }, ['Suggest a post']));
      if (suggestDay) box.appendChild(suggestForm());
    }
    return box;
  }
  function navRow(label, prev, next, what) {
    return el('div', { 'class': 'cv-nav' }, [el('button', { type: 'button', 'aria-label': 'Previous ' + what, on: { click: prev } }, ['<']), el('b', { 'class': 'cv-lab', text: label }), el('button', { type: 'button', 'aria-label': 'Next ' + what, on: { click: next } }, ['>'])]);
  }
  function suggestForm() {
    var ta = el('textarea', { id: 'sgText', rows: '6', maxlength: '3000', 'aria-label': 'Your idea', placeholder: 'Write your idea, a rough draft, or just the point you want to make. We will shape it.' });
    var tm = el('input', { type: 'time', id: 'sgTime', 'aria-label': 'Time (optional)' });
    var ph = el('input', { type: 'file', id: 'sgPhotos', accept: 'image/jpeg,image/png,image/gif,image/webp', multiple: 'multiple' });
    var err = el('div', { 'class': 'err', role: 'status' });
    return el('div', { 'class': 'suggest' }, [el('h3', { text: 'Suggest a post for ' + day(suggestDay) }), ta,
      el('div', { 'class': 'row' }, [el('label', {}, ['Time (optional) ', tm]), el('label', {}, ['Photos (optional) ', ph])]), err,
      el('div', { 'class': 'row', style: 'margin-top:10px' }, [el('button', { type: 'button', 'class': 'pri', on: { click: function () { suggest(ta.value, tm.value, ph.files, err); } } }, ['Send it to us']), el('button', { type: 'button', on: { click: function () { suggestDay = ''; home(); } } }, ['Cancel'])])]);
  }
  function suggest(text, time, files, err) {
    if (busy) return; if (!String(text).trim()) { err.textContent = 'Write your idea first.'; return; }
    busy = true; err.textContent = 'Sending...';
    api('POST', '/suggest', { date: suggestDay, text: text, time: time || null }).then(function (r) {
      var list = [].slice.call(files || []), i = 0, missed = 0;
      return (function next() {
        if (i >= list.length) return missed;
        var f = list[i++];
        return fetch('/app/api/door/posts/' + encodeURIComponent(r.id) + '/files', { method: 'POST', credentials: 'same-origin', headers: Object.assign(heads(false), { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(f.name || 'photo') }), body: f })
          .then(function (x) { if (!x.ok) missed++; }, function () { missed++; }).then(next);
      })();
    }).then(function (missed) {
      busy = false; var d = suggestDay; suggestDay = '';
      return load().then(function () { var c = document.querySelector('.cv-body'); if (c) c.insertAdjacentElement('beforeend', el('p', { 'class': 'lead', role: 'status', text: 'Thank you. Your idea for ' + day(d) + ' is with us.' + (missed ? ' One or more photos did not upload: send them to us instead.' : '') })); });
    }).catch(function (e) { busy = false; err.textContent = e.message; });
  }
  function signOut() {
    fetch('/app/api/logout', { method: 'POST', credentials: 'same-origin', headers: { 'x-uns': '1' } }).then(function () { location.replace('/app/login.html'); }, function () { location.replace('/app/login.html'); });
  }

  /* ---------- one post ---------- */
  function openPost(id) { open = ''; quote = ''; return api('GET', '/posts/' + encodeURIComponent(id)).then(function (p) { P = p; window.scrollTo(0, 0); post(); }).catch(fail); }
  function back() { P = null; open = ''; quote = ''; load(); }
  function stateOf(p) { return p.status === 'review' ? 'open' : p.status === 'published' || p.status === 'approved' || p.status === 'scheduled' ? 'approved' : 'changes'; }
  function postHero() {
    var steps = [['draft', 'Draft'], ['review', 'Your turn'], ['approved', 'Approved'], ['scheduled', 'Scheduled'], ['published', 'Live']];
    var cur = P.status === 'feedback' ? 'draft' : P.status;
    var title = { review: 'Draft ' + P.draft + ' needs your yes', approved: 'Approved. Thank you.', scheduled: 'Scheduled', published: 'Live on LinkedIn', feedback: 'We are making your changes', draft: 'We are writing this one' }[P.status];
    var meta = [P.ref, 'Draft ' + P.draft, P.planned && P.status !== 'published' ? 'Planned ' + plan(P.planned) : null, P.published_at ? 'Went live ' + when(P.published_at) : null].filter(Boolean).join('  ·  ');
    var last = P.comments.filter(function (c) { return c.side === 'us'; }).pop();
    return el('section', { 'class': 'card hero state-' + stateOf(P) }, [
      el('ol', { 'class': 'steps', 'aria-label': 'Where this post is' }, steps.map(function (s) { return el('li', { 'class': s[0] === cur ? 'on' : '', 'aria-current': s[0] === cur ? 'step' : 'false', text: s[1] }); })),
      el('h1', { text: title }), el('p', { 'class': 'meta', text: meta }),
      last ? el('div', { 'class': 'reply-note' }, [el('b', { text: 'Our latest reply: ' }), last.text]) : null,
      P.url ? el('p', { style: 'margin-top:12px' }, [el('a', { href: P.url, target: '_blank', rel: 'noopener noreferrer', 'class': 'btnlink', text: 'Open it on LinkedIn' })]) : null
    ]);
  }
  function numbersCard() {
    var N = P.numbers; if (!N) return null;
    var any = Object.keys(N).some(function (k) { return N[k] != null; });
    return el('section', { 'class': 'card' }, [el('h2', { text: 'Results' }), any ? el('div', { 'class': 'tiles' }, [['Impressions', N.impressions], ['Reactions', N.reactions], ['Comments', N.comments], ['Reposts', N.reposts], ['Profile views', N.profile_views], ['DMs', N.dms]].map(function (t) { return el('div', { 'class': 'tile' }, [el('b', { text: num(t[1]) }), el('span', { text: t[0] })]); }))
      : el('p', { 'class': 'mute', text: 'We add the results a few days after a post goes live.' })]);
  }
  function feed() {
    var box = el('section', { 'class': 'feedwrap', 'aria-label': 'How it looks on LinkedIn' });
    box.appendChild(el('div', { 'class': 'feedbar' }, [el('h2', { text: P.status === 'published' ? 'The post' : 'How it will look on LinkedIn' }), el('div', { 'class': 'seg', role: 'group', 'aria-label': 'Screen size' }, [['phone', 'Phone'], ['desktop', 'Desktop']].map(function (s) {
      return el('button', { type: 'button', 'aria-pressed': String(size === s[0]), text: s[1], on: { click: function () { size = s[0]; post(); } } });
    }))]));
    var holder = el('div');
    box.appendChild(holder);
    if (P.body == null) { holder.appendChild(el('div', { 'class': 'card' }, [el('p', { 'class': 'mute', text: 'We are still working on this one. You will see it here when it is ready for you.' })])); return box; }
    var marks = P.comments.filter(function (c) { return !c.parent_id && c.quote && !c.resolved; }).map(function (c) { return c.quote; });
    var draw = function () { holder.textContent = ''; if (window.UNSFeed) holder.appendChild(window.UNSFeed.card({ name: P.who, photo: P.who_photo, headline: P.who_headline, sub: 'Now', body: P.body, marks: marks, textId: 'postText', files: P.files.filter(function (f) { return fileData[f.id]; }), urlOf: function (f) { return fileData[f.id]; }, comments: window.UNSFeed.commentList(P.first_comment, P.comment_plan), size: size })); };
    var missing = P.files.filter(function (f) { return !fileData[f.id]; });
    draw();
    if (missing.length) {
      var note = el('p', { 'class': 'hint', text: 'Loading ' + (missing.length === 1 ? 'the file' : missing.length + ' files') + '...' }); box.appendChild(note);
      var at = P.id;
      Promise.all(missing.map(function (f) { return fileAsData(f).catch(function () { return null; }); })).then(function () { if (P && P.id === at) { draw(); note.remove(); } });
    }
    if (P.files.length) box.appendChild(downloads(P.files));
    if (P.can_answer) box.appendChild(el('p', { 'class': 'hint', text: 'Tip: tap "see more" to read it all. To comment on exact words, select them first.' }));
    return box;
  }
  /* 1.9.20: Download the creative. The space needs the sign-in or link header, so the file is fetched and saved from memory. */
  var ENDS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'application/pdf': 'pdf' };
  function dlName(f) {
    var n = String(f.name || '').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f"';:<>|*?]/g, '').trim() || 'creative', e = ENDS[f.mime];
    if (e && !new RegExp('\\.(' + (e === 'jpg' ? 'jpe?g' : e) + ')$', 'i').test(n)) n += '.' + e;
    return n;
  }
  function saveFile(f, btn) {
    var was = btn.textContent; btn.disabled = true; btn.textContent = 'Downloading...';
    fetch('/app/api/door/files/' + encodeURIComponent(f.id) + '?download=1', { credentials: 'same-origin', headers: heads(false) })
      .then(function (r) { if (!r.ok) throw new Error('file'); return r.blob(); })
      .then(function (b) {
        var u = URL.createObjectURL(b), a = el('a', { href: u, download: dlName(f) });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
        btn.textContent = was;
      })
      .catch(function () { btn.textContent = 'Could not download. Try again'; })
      .then(function () { btn.disabled = false; });
  }
  function downloads(files) {
    var imgs = 0;
    return el('div', { 'class': 'dlrow', role: 'group', 'aria-label': 'Download the creative' }, files.map(function (f) {
      var label = f.kind === 'pdf' ? 'Download the PDF' : files.length === 1 ? 'Download the image' : 'Download image ' + (++imgs);
      var b = el('button', { type: 'button', 'class': 'dl', text: label });
      b.addEventListener('click', function () { saveFile(f, b); });
      return b;
    }));
  }
  function comment(c, replies) {
    var by = el('div', { 'class': 'by' }, [c.by + ' · draft ' + c.draft + ' · ' + when(c.at), c.resolved ? el('span', { 'class': 'tag', text: 'Resolved' }) : null]);
    return el('div', { 'class': 'cm' + (c.side === 'us' ? ' us' : '') }, [by, c.quote ? el('div', { 'class': 'q', text: c.quote }) : null, el('div', { 'class': 't', text: c.text })].concat((replies || []).map(function (r) { return el('div', { 'class': 'reply' }, [comment(r)]); })));
  }
  function send(body, errBox) {
    if (busy) return; if (!String(body.text).trim()) { errBox.textContent = 'Write your comment first.'; return; }
    busy = true; errBox.textContent = '';
    api('POST', '/posts/' + encodeURIComponent(P.id) + '/comments', body).then(function () { busy = false; return openPost(P.id); }).catch(function (e) { busy = false; errBox.textContent = e.message; });
  }
  function comments() {
    var tops = P.comments.filter(function (c) { return !c.parent_id; });
    var box = el('section', { 'class': 'card' }, [el('h2', { text: 'Comments' + (tops.length ? ' (' + tops.length + ')' : '') })]);
    if (!tops.length) box.appendChild(el('p', { 'class': 'mute', text: 'No comments yet.' }));
    tops.forEach(function (c) {
      var t = el('div', { 'class': 'thread' }, [comment(c, P.comments.filter(function (r) { return r.parent_id === c.id; }))]);
      if (!c.resolved && P.status !== 'published') {
        var ta = el('textarea', { 'aria-label': 'Reply', placeholder: 'Reply', maxlength: '500', rows: '2' }), err = el('div', { 'class': 'err' });
        t.appendChild(el('div', {}, [ta, err, el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { type: 'button', text: 'Send reply', on: { click: function () { send({ text: ta.value, parent_id: c.id }, err); } } })])]));
      }
      box.appendChild(t);
    });
    if (P.status === 'published') return box;
    if (open === 'comment') {
      var ta = el('textarea', { id: 'cmText', 'aria-label': 'Your comment', maxlength: '500', placeholder: 'Your comment' }), err = el('div', { 'class': 'err' });
      box.appendChild(el('div', { 'class': 'thread' }, [quote ? el('div', { 'class': 'sel', text: 'On: ' + quote }) : el('div', { 'class': 'mute', text: 'General comment. To comment on exact words, select them in the post first.' }), ta, err,
        el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { type: 'button', 'class': 'pri', text: 'Send comment', on: { click: function () { send({ text: ta.value, quote: quote || null }, err); } } }), el('button', { type: 'button', text: 'Cancel', on: { click: function () { open = ''; quote = ''; post(); } } })])]));
    } else box.appendChild(el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { type: 'button', id: 'cmBtn', text: quote ? 'Comment on the selected words' : 'Add a comment', on: { click: function () { open = 'comment'; post(); var t = document.getElementById('cmText'); if (t) t.focus(); } } })]));
    return box;
  }
  function answerForm() {
    var note = el('textarea', { id: 'anNote', 'aria-label': 'What should change', maxlength: '500', placeholder: 'What should we change?' }), e2 = el('div', { 'class': 'err' });
    return el('section', { 'class': 'card answer' }, [el('h2', { text: open === 'approve' ? 'Approve draft ' + P.draft : 'Ask for changes' }),
      open === 'approve' ? el('p', { 'class': 'mute', text: 'This approves the text and the images or PDF exactly as shown above.' }) : note, e2,
      el('div', { 'class': 'row', style: 'margin-top:10px' }, [el('button', { type: 'button', 'class': 'pri', text: open === 'approve' ? 'Yes, approve this draft' : 'Send changes', on: { click: function () { answer(open, note.value, e2); } } }), el('button', { type: 'button', text: 'Back', on: { click: function () { open = ''; post(); } } })])]);
  }
  function answer(kind, note, errBox) {
    if (busy) return;
    if (kind === 'changes' && String(note).trim().length < 3) { errBox.textContent = 'Tell us what to change.'; return; }
    busy = true; errBox.textContent = '';
    api('POST', '/posts/' + encodeURIComponent(P.id) + '/' + (kind === 'approve' ? 'approve' : 'changes'), kind === 'approve' ? { draft: P.draft } : { draft: P.draft, note: note })
      .then(function () { busy = false; return openPost(P.id); }).catch(function (e) { busy = false; if (e.status === 409) { errBox.textContent = e.message; } else errBox.textContent = e.message; });
  }
  /* ---------- comments with set times (1.9.5) ---------- */
  function copyText(text, msg) {
    var done = function (ok) { msg.textContent = ok ? 'Copied. Paste it under your post on LinkedIn.' : 'Could not copy. Hold the text to select it and copy.'; };
    try { navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); }); } catch (e) { done(false); }
  }
  function tickComment(id, pinned, msg) {
    if (busy) return; busy = true;
    api('POST', '/comments/' + encodeURIComponent(id) + '/done', pinned ? { pinned: true } : {}).then(function () { busy = false; load(); }).catch(function (e) { busy = false; msg.textContent = e.message; });
  }
  function dueCard() {
    var list = D.comments_due || []; if (!list.length) return null;
    var box = el('section', { 'class': 'card hero' }, [el('h2', { 'class': 'big', text: list.length === 1 ? 'One comment to post now' : list.length + ' comments to post now' }),
      el('p', { 'class': 'lead', text: 'Copy each one, post it as a comment under your post on LinkedIn, then tap Done here.' })]);
    list.forEach(function (c) {
      var msg = el('p', { 'class': 'hint', role: 'status' });
      var btns = [el('button', { type: 'button', text: 'Copy', on: { click: function () { copyText(c.text, msg); } } })];
      if (!c.needs_pin) btns.push(el('button', { type: 'button', 'class': c.pin ? '' : 'pri', text: 'Done', on: { click: function () { tickComment(c.id, false, msg); } } }));
      if (c.pin) btns.push(el('button', { type: 'button', 'class': 'pri', text: c.needs_pin ? 'I pinned it' : 'Done and pinned', on: { click: function () { tickComment(c.id, true, msg); } } }));
      box.appendChild(el('div', { 'class': 'cm' }, [
        el('div', { 'class': 'by', text: 'Comment ' + c.n + ' on ' + c.label + '  ·  ' + c.ref + (c.pin ? '  ·  pin this one at the top' : '') }),
        c.needs_pin ? el('p', { 'class': 'hint', text: 'Posted. Now pin it: tap the three dots on your comment and choose Pin.' }) : null,
        el('div', { 'class': 't', text: c.text }), el('div', { 'class': 'row-btns' }, btns), msg]));
    });
    return box;
  }
  var CP_LABEL = { waiting: 'Coming', due: 'Due now', pin: 'Pin it', done: 'Done' };
  function after(m) { return m === 0 ? 'as it goes live' : m < 60 ? m + ' min after it goes live' : (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : (m / 60) + ' h') + ' after it goes live'; }
  function planCard() {
    var list = P.comment_plan || []; if (!list.length) return null;
    var box = el('section', { 'class': 'card' }, [el('h2', { text: 'Planned comments' }),
      el('p', { 'class': 'mute', text: (P.status === 'published' ? 'We remind you here when each one is due.' : 'These go under the post after it is live. We remind you here when each one is due.') + (P.comments_auto ? ' If LinkedIn allows it, we post each one ourselves from your LinkedIn first.' : '') })]);
    list.forEach(function (c) {
      box.appendChild(el('div', { 'class': 'cm' }, [el('div', { 'class': 'by' }, ['Comment ' + c.n + ' · ' + after(c.after_min) + (c.pin ? ' · pin this one' : ''), P.status === 'published' ? el('span', { 'class': 'tag', text: CP_LABEL[c.state] || c.state }) : null]),
        el('div', { 'class': 't', text: c.text })]));
    });
    return box;
  }
  function post() {
    app.textContent = ''; app.className = '';
    app.appendChild(el('div', { 'class': 'backbar' }, [el('button', { type: 'button', 'class': 'back', text: '< All your posts', on: { click: back } })]));
    app.appendChild(postHero());
    var nc = numbersCard(); if (nc) app.appendChild(nc);
    app.appendChild(feed());
    var pc = planCard(); if (pc) app.appendChild(pc);
    if (P.can_answer && (open === 'approve' || open === 'changes')) app.appendChild(answerForm());
    app.appendChild(comments());
    if (P.can_answer && open !== 'approve' && open !== 'changes')
      app.appendChild(el('div', { 'class': 'actions' }, [el('div', { 'class': 'in' }, [
        el('button', { type: 'button', text: 'Ask for changes', on: { click: function () { open = 'changes'; post(); var a = document.querySelector('.answer'); if (a) a.scrollIntoView({ behavior: 'smooth' }); } } }),
        el('button', { type: 'button', 'class': 'pri', text: 'Approve draft ' + P.draft, on: { click: function () { open = 'approve'; post(); var a = document.querySelector('.answer'); if (a) a.scrollIntoView({ behavior: 'smooth' }); } } })])]));
  }
  document.addEventListener('selectionchange', function () {
    var s = window.getSelection(), pt = document.getElementById('postText');
    if (!P || !s || !pt || s.isCollapsed || !pt.contains(s.anchorNode) || !pt.contains(s.focusNode)) return;
    var t = s.toString().trim(); if (t && t.length <= 300) { quote = t; var b = document.getElementById('cmBtn'); if (b) b.textContent = 'Comment on the selected words'; }
  });

  var LI_BACK = { connected: 'LinkedIn connected. Thank you.', cancel: 'LinkedIn connect was cancelled.', failed: 'LinkedIn did not answer as expected. Try again.' };
  function liDay(iso) { try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function liCard() {
    var s = D.linkedin || { connected: false }, kids = [el('h2', { text: 'Your LinkedIn' })];
    if (liBack && LI_BACK[liBack]) kids.push(el('p', { 'class': 'lead', text: LI_BACK[liBack] }));
    if (!s.connected) {
      kids.push(el('p', { 'class': 'mute', text: 'Connect your LinkedIn so we can publish the posts you approve on your profile. We keep your LinkedIn member id, your name there and an encrypted key, never your password. You can disconnect here at any time.' }));
      kids.push(el('button', { type: 'button', 'class': 'pri', on: { click: liConnect } }, ['Connect LinkedIn']));
    } else {
      kids.push(el('p', { text: 'Connected as ' + s.name + ' since ' + liDay(s.since) + '.' }));
      kids.push(el('p', { 'class': 'mute', text: s.state === 'expired' ? 'The connection ran out on ' + liDay(s.expires_at) + '. Connect again.' : s.state === 'soon' ? 'The connection runs out on ' + liDay(s.expires_at) + '. Please connect again before then.' : 'LinkedIn asks for a new yes about every 60 days. It runs out on ' + liDay(s.expires_at) + '.' }));
      kids.push(el('div', { 'class': 'row' }, [el('button', { type: 'button', on: { click: liConnect } }, ['Connect again']), ' ', el('button', { type: 'button', on: { click: liOff } }, ['Disconnect'])]));
    }
    return el('section', { 'class': 'card' }, kids);
  }
  function liConnect() {
    api('POST', '/linkedin/connect', {}).then(function (j) {
      if (!j.url || !/^https:\/\/www\.linkedin\.com\/|^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(j.url)) throw { message: 'Could not start LinkedIn.' };
      if (token) { try { sessionStorage.setItem('uns_door', token); } catch (e) { /* private mode: they open the link again after */ } }
      location.href = j.url;
    }).catch(function (e) { alert(e.message || 'Could not start LinkedIn.'); });
  }
  function liOff() {
    if (!confirm('Disconnect your LinkedIn? We delete the stored key at once and ask LinkedIn to cancel it.')) return;
    liBack = '';
    api('POST', '/linkedin/disconnect', {}).then(load).catch(fail);
  }
  /* ---------- 1.9.24: reports we share with them (PDF, read only) ----------
     The file is fetched with the door header, never by a plain link, then opened or saved from memory. Titles go in with textContent. */
  var repBusy = false;
  function shortDate(iso) { try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function sizeTxt(n) { return !n ? '' : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  function repName(r) {
    var n = String(r.title || '') + (r.period ? ', ' + r.period : '');
    n = n.replace(/[\x00-\x1f\x7f"';:<>|*?\\/]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'report';
    return /\.pdf$/i.test(n) ? n : n + '.pdf';
  }
  function reportsCard() {
    var fresh = D.reports.filter(function (r) { return r.is_new; }).length;
    return el('section', { 'class': 'card rp-card' }, [el('h2', { text: 'Your reports' }),
      el('p', { 'class': 'mute', text: fresh ? (fresh === 1 ? 'One new report for you.' : fresh + ' new reports for you.') : 'Reports we made for you. Open them here or save a copy.' }),
      el('div', { 'class': 'dlist' }, D.reports.map(function (r) {
        return el('div', { 'class': 'drow static rp-row' }, [
          el('span', { 'class': 'dmain' }, [el('b', {}, [r.title, r.is_new ? el('span', { 'class': 'tag small', text: 'New' }) : null]),
            el('small', { text: (r.period ? r.period + '  ·  ' : '') + 'Added ' + shortDate(r.date) + (r.size ? '  ·  PDF, ' + sizeTxt(r.size) : '') })]),
          el('span', { 'class': 'rp-acts' }, [
            el('button', { type: 'button', 'class': 'pri', 'aria-label': 'Open ' + r.title, on: { click: function (e) { getReport(r, false, e.currentTarget); } } }, ['Open']),
            el('button', { type: 'button', 'aria-label': 'Download ' + r.title, on: { click: function (e) { getReport(r, true, e.currentTarget); } } }, ['Download'])])]);
      }))]);
  }
  function getReport(r, save, btn) {
    if (repBusy) return; repBusy = true;
    var w = null;
    if (!save) { try { w = window.open('', '_blank'); if (w) w.opener = null; } catch (e) { w = null; } }   /* opened during the tap, so a phone does not block it */
    var was = btn.textContent, wasNew = r.is_new; btn.textContent = 'Loading...'; btn.disabled = true;
    fetch('/app/api/door/reports/' + encodeURIComponent(r.id), { credentials: 'same-origin', headers: heads(false) })
      .then(function (x) { if (!x.ok) throw new Error('report'); return x.blob(); })
      .then(function (b) {
        var url = URL.createObjectURL(new Blob([b], { type: 'application/pdf' }));
        if (w) w.location.href = url;
        else { var a = el('a', { href: url, download: repName(r) }); document.body.appendChild(a); a.click(); a.remove(); }
        setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
        r.is_new = false; repBusy = false;
        if (wasNew) home(); else { btn.textContent = was; btn.disabled = false; }
      })
      .catch(function () { if (w) { try { w.close(); } catch (e) { /* gone */ } } repBusy = false; btn.disabled = false; btn.textContent = 'Try again'; });
  }
  /* ---------- 1.9.36: their invoices (PDF, read only). Only sent invoices of this client. The file is fetched with the door header and opened from memory. ---------- */
  var INV_LABEL = { sent: 'Due', part: 'Part paid', paid: 'Paid', overdue: 'Overdue' };
  function moneyTxt(c, cur) {
    var n = Math.max(0, Math.round(Number(c) || 0)) / 100;
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(n); } catch (e) { return cur + ' ' + n.toFixed(2); }
  }
  function invoicesCard() {
    var late = D.invoices.filter(function (i) { return i.status === 'overdue'; }).length;
    return el('section', { 'class': 'card rp-card' }, [el('h2', { text: 'Your invoices' }),
      el('p', { 'class': 'mute', text: late ? (late === 1 ? 'One invoice is past its due date.' : late + ' invoices are past their due date.') : 'Open an invoice here or save a copy.' }),
      el('div', { 'class': 'dlist' }, D.invoices.map(function (i) {
        return el('div', { 'class': 'drow static rp-row' }, [
          el('span', { 'class': 'dmain' }, [el('b', {}, [i.number + '  ·  ' + moneyTxt(i.total_cents, i.currency), ' ', el('span', { 'class': 'tag small', text: INV_LABEL[i.status] || i.status })]),
            el('small', { text: 'Dated ' + shortDate(i.issued) + '  ·  due ' + shortDate(i.due) + (i.paid_cents > 0 && i.balance_cents > 0 ? '  ·  left to pay ' + moneyTxt(i.balance_cents, i.currency) : '') })]),
          el('span', { 'class': 'rp-acts' }, [
            el('button', { type: 'button', 'class': 'pri', 'aria-label': 'Open invoice ' + i.number, on: { click: function (e) { getInvoice(i, false, e.currentTarget); } } }, ['Open']),
            el('button', { type: 'button', 'aria-label': 'Download invoice ' + i.number, on: { click: function (e) { getInvoice(i, true, e.currentTarget); } } }, ['Download'])])]);
      }))]);
  }
  var invBusy = false;
  function getInvoice(i, save, btn) {
    if (invBusy) return; invBusy = true;
    var w = null;
    if (!save) { try { w = window.open('', '_blank'); if (w) w.opener = null; } catch (e) { w = null; } }
    var was = btn.textContent; btn.textContent = 'Loading...'; btn.disabled = true;
    fetch('/app/api/door/invoices/' + encodeURIComponent(i.id) + '/pdf', { credentials: 'same-origin', headers: heads(false) })
      .then(function (x) { if (!x.ok) throw new Error('invoice'); return x.blob(); })
      .then(function (b) {
        var url = URL.createObjectURL(new Blob([b], { type: 'application/pdf' }));
        if (w) w.location.href = url;
        else { var a = el('a', { href: url, download: String(i.number).replace(/[^A-Za-z0-9-]/g, '') + '-invoice.pdf' }); document.body.appendChild(a); a.click(); a.remove(); }
        setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
        invBusy = false; btn.textContent = was; btn.disabled = false;
      })
      .catch(function () { if (w) { try { w.close(); } catch (e) { /* gone */ } } invBusy = false; btn.disabled = false; btn.textContent = 'Try again'; });
  }
  /* ---------- 1.9.28: other things for their yes (an About text, an email signature, emails) ----------
     They approve the whole item or ask for changes, and can comment on one part. Words go in with textContent, files are fetched with the door header. */
  var I = null, iOpen = '', iPart = null, iBusy = false, iFiles = {};
  var I_STATE = { pending: 'Needs your yes', changes: 'We are changing it', approved: 'Approved' };
  function itemsHomeCard() {
    var list = D.items || []; if (!list.length) return null;
    var n = list.filter(function (x) { return x.status === 'pending'; }).length;
    return el('section', { 'class': 'card it-home' }, [el('h2', { text: 'Other things for your yes' }),
      el('p', { 'class': 'mute', text: n ? (n === 1 ? 'One is waiting for you. ' : n + ' are waiting for you. ') + 'Approve each one as a whole, or tell us what to change.' : 'Texts, images and emails we made for you.' }),
      el('div', { 'class': 'dlist' }, list.map(function (x) { return row({ label: x.title, ref: I_STATE[x.status] || x.status, sub: x.parts === 1 ? '1 part' : x.parts + ' parts' }, x.status === 'pending' ? 'Review' : 'Open', function () { openItem(x.id); }); }))]);
  }
  function openItem(id) { iOpen = ''; iPart = null; return api('GET', '/items/' + encodeURIComponent(id)).then(function (x) { I = x; window.scrollTo(0, 0); itemPage(); }).catch(fail); }
  function itemBack() { I = null; iOpen = ''; iPart = null; if (itemOnly) { openItem(itemOnly); return; } load(); }
  function itemFile(f, holder) {
    var key = I.id + '/' + f.id;
    var show = function (u) {
      holder.textContent = '';
      if (/^image\//.test(f.mime)) holder.appendChild(el('img', { 'class': 'it-img', src: u, alt: f.name || 'Image' }));
      var a = el('a', { 'class': 'btnlink', href: u, download: dlName(f), text: /^image\//.test(f.mime) ? 'Download the image' : 'Download the PDF' });
      holder.appendChild(el('div', { 'class': 'row', style: 'margin-top:10px' }, [a]));
    };
    if (iFiles[key]) { show(iFiles[key]); return; }
    holder.appendChild(el('p', { 'class': 'hint', text: 'Loading the file...' }));
    fetch('/app/api/door/items/' + encodeURIComponent(I.id) + '/files/' + encodeURIComponent(f.id), { credentials: 'same-origin', headers: heads(false) })
      .then(function (r) { if (!r.ok) throw new Error('file'); return r.blob(); })
      .then(function (b) { return new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.readAsDataURL(b); }); })   /* the page allows data: images only */
      .then(function (d) { iFiles[key] = d; show(d); })
      .catch(function () { holder.textContent = ''; holder.appendChild(el('p', { 'class': 'err', text: 'The file could not be loaded. Reload and try again.' })); });
  }
  function itemComment(c) {
    var p = c.part == null ? null : I.parts[c.part];
    return el('div', { 'class': 'cm' + (c.side === 'us' ? ' us' : '') }, [el('div', { 'class': 'by', text: c.by + ' · version ' + c.version + ' · ' + when(c.at) }),
      p ? el('div', { 'class': 'q', text: 'On: ' + p.label }) : null, el('div', { 'class': 't', text: c.text })]);
  }
  function itemSend(body, err) {
    if (iBusy) return; if (!String(body.text).trim()) { err.textContent = 'Write your comment first.'; return; }
    iBusy = true; err.textContent = '';
    api('POST', '/items/' + encodeURIComponent(I.id) + '/comments', body).then(function () { iBusy = false; return openItem(I.id); }).catch(function (e) { iBusy = false; err.textContent = e.message; });
  }
  function itemCommentForm(part) {
    var ta = el('textarea', { id: 'itText', 'aria-label': 'Your comment', maxlength: '1000', placeholder: part == null ? 'Your comment on the whole thing' : 'Your comment on ' + I.parts[part].label }), err = el('div', { 'class': 'err' });
    return el('div', { 'class': 'thread' }, [ta, err, el('div', { 'class': 'row', style: 'margin-top:8px' }, [
      el('button', { type: 'button', 'class': 'pri', text: 'Send comment', on: { click: function () { itemSend({ text: ta.value, part: part }, err); } } }),
      el('button', { type: 'button', text: 'Cancel', on: { click: function () { iOpen = ''; iPart = null; itemPage(); } } })])]);
  }
  function itemAnswer(kind, note, err) {
    if (iBusy) return;
    if (kind === 'changes' && String(note).trim().length < 3) { err.textContent = 'Tell us what to change.'; return; }
    iBusy = true; err.textContent = '';
    api('POST', '/items/' + encodeURIComponent(I.id) + '/' + kind, kind === 'approve' ? { version: I.version } : { version: I.version, note: note })
      .then(function () { iBusy = false; return openItem(I.id); }).catch(function (e) { iBusy = false; err.textContent = e.message; });
  }
  function itemPage() {
    app.textContent = ''; app.className = '';
    var multi = I.parts.length > 1, st = I.status;
    if (!itemOnly) app.appendChild(el('div', { 'class': 'backbar' }, [el('button', { type: 'button', 'class': 'back', text: '< Back to your space', on: { click: itemBack } })]));
    app.appendChild(el('section', { 'class': 'card hero' + (st === 'approved' ? ' state-approved' : '') }, [el('span', { 'class': 'tag' + (st === 'approved' ? ' mint' : st === 'changes' ? ' pink' : ''), text: I_STATE[st] || st }),
      el('h1', { text: I.title }),
      el('p', { 'class': 'lead', text: st === 'pending' ? multi ? 'Read every part, then approve all of it or tell us what to change. To comment on one part, use the button under it.' : 'Read it, then approve it or tell us what to change.'
        : st === 'approved' ? 'You approved version ' + (I.approved ? I.approved.version : I.version) + (I.approved ? ' on ' + shortDate(I.approved.at) : '') + '. It is locked. If anything changes, we send you a new version.'
        : 'Thank you. We are making your changes and will send you a new version.' }),
      el('p', { 'class': 'hint', text: 'Version ' + I.version + (multi ? '  ·  ' + I.parts.length + ' parts' : '') })]));
    I.parts.forEach(function (p, i) {
      var box = el('section', { 'class': 'card it-part' }, [el('h2', { text: p.label })]);
      if (p.text) box.appendChild(el('div', { 'class': 'it-text', text: p.text }));
      if (p.file) { var fh = el('div', { 'class': 'it-file' }); box.appendChild(fh); itemFile(p.file, fh); }
      if (iOpen === 'comment' && iPart === i) box.appendChild(itemCommentForm(i));
      else if (multi) box.appendChild(el('div', { 'class': 'row', style: 'margin-top:10px' }, [el('button', { type: 'button', text: 'Comment on this part', on: { click: function () { iOpen = 'comment'; iPart = i; itemPage(); var t = document.getElementById('itText'); if (t) t.focus(); } } })]));
      app.appendChild(box);
    });
    if (I.can_answer && (iOpen === 'approve' || iOpen === 'changes')) {
      var note = el('textarea', { 'aria-label': 'What should change', maxlength: '1000', placeholder: 'What should we change? Name the part if it is only one.' }), e2 = el('div', { 'class': 'err' });
      app.appendChild(el('section', { 'class': 'card answer' }, [el('h2', { text: iOpen === 'approve' ? 'Approve ' + (multi ? 'all ' + I.parts.length + ' parts' : 'it') : 'Ask for changes' }),
        iOpen === 'approve' ? el('p', { 'class': 'mute', text: 'This approves ' + (multi ? 'every part' : 'the text and the file') + ' exactly as shown above. After that it is locked.' }) : note, e2,
        el('div', { 'class': 'row', style: 'margin-top:10px' }, [el('button', { type: 'button', 'class': 'pri', text: iOpen === 'approve' ? 'Yes, approve it' : 'Send changes', on: { click: function () { itemAnswer(iOpen, note.value, e2); } } }),
          el('button', { type: 'button', text: 'Back', on: { click: function () { iOpen = ''; itemPage(); } } })])]));
    }
    var cm = el('section', { 'class': 'card' }, [el('h2', { text: 'Comments' + (I.comments.length ? ' (' + I.comments.length + ')' : '') })]);
    if (!I.comments.length) cm.appendChild(el('p', { 'class': 'mute', text: 'No comments yet.' }));
    I.comments.forEach(function (c) { cm.appendChild(el('div', { 'class': 'thread' }, [itemComment(c)])); });
    if (iOpen === 'comment' && iPart == null) cm.appendChild(itemCommentForm(null));
    else cm.appendChild(el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { type: 'button', text: multi ? 'Comment on the whole thing' : 'Add a comment', on: { click: function () { iOpen = 'comment'; iPart = null; itemPage(); var t = document.getElementById('itText'); if (t) t.focus(); } } })]));
    app.appendChild(cm);
    if (I.can_answer && iOpen !== 'approve' && iOpen !== 'changes')
      app.appendChild(el('div', { 'class': 'actions' }, [el('div', { 'class': 'in' }, [
        el('button', { type: 'button', text: 'Ask for changes', on: { click: function () { iOpen = 'changes'; itemPage(); var a = document.querySelector('.answer'); if (a) a.scrollIntoView({ behavior: 'smooth' }); } } }),
        el('button', { type: 'button', 'class': 'pri', text: multi ? 'Approve all of it' : 'Approve', on: { click: function () { iOpen = 'approve'; itemPage(); var a = document.querySelector('.answer'); if (a) a.scrollIntoView({ behavior: 'smooth' }); } } })])]));
  }
  function fail(e) {
    app.className = '';
    if (e.status === 401 && !token) { app.textContent = ''; app.appendChild(el('div', { 'class': 'card hero' }, [el('h1', { text: 'Sign in to your space' }), el('p', { 'class': 'mute', text: 'Sign in once on this phone and you stay signed in.' }), el('p', {}, [el('a', { href: '/app/login.html', 'class': 'btnlink', text: 'Sign in' })])])); return; }
    if (e.status === 429) message('Too many tries', e.message);
    else if (e.status === 404) message('This link is not valid', itemOnly ? 'It may have run out (links last 14 days) or it was switched off. Ask us and we will send you a new one.' : 'Check that you copied the whole link, or ask us to send it again.');
    else message('We could not load this', e.message || 'Try again in a moment.');
  }
  function load() { return api('GET', '').then(function (d) { D = d; home(); if (openAfter) { var id = openAfter; openAfter = ''; try { history.replaceState(null, '', location.pathname); } catch (e) { /* old browser */ } openPost(id); } }).catch(fail); }
  /* no link: her own sign-in (1.9.13). With neither, the server says to sign in. */
  if (itemOnly) openItem(itemOnly); else load();
})();
