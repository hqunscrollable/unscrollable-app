/* Analytics (1.8.1). The numbers come from /app/api/analytics, worked out on the server from the live tables.
   Two things live here: the Analytics screen (Daily menu) and the small Numbers strip on Today, Leads, Tasks and Calendar.
   Every figure is a count or a percent of real rows. Nothing here is example data. */
(function () {
  var U = window.U, S = U.S, esc = U.esc, ME = window.UNS_ME || {};
  var live0 = U.isLive; U.isLive = function (k) { return k === 'analytics' || live0(k); };
  var PEOPLE = ['Tabish', 'Ali', 'Mehak'];
  var STAGE_LAB = { sent: 'Connection sent', accepted: 'Accepted', comment: 'First comment', dm: 'DM sent', guide: 'Guide sent', audit: 'Audit', booked: 'Call booked', away: 'Away' };
  var N = { cache: {}, busy: {}, err: null, owner: 'All', clients: [] };

  var css = document.createElement('style');
  css.textContent = '.nm-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.nm-t{background:var(--surface-2);border-radius:var(--radius-control);padding:10px 14px;min-width:0;text-align:left;border:0;color:inherit;font:inherit}'
    + '.nm-t b{display:block;font-family:var(--fd);font-size:22px;font-weight:800;line-height:1.15}.nm-t span{display:block;font-size:12px;color:var(--dim);overflow-wrap:anywhere}.nm-t.bad b{color:var(--bad)}'
    + '.nm-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.nm-h .eyebrow{margin:0}'
    + '.nm-row{display:grid;grid-template-columns:130px minmax(0,1fr) 92px;gap:10px;align-items:center;padding:6px 0}.nm-row .l{font-size:13px;overflow-wrap:anywhere}.nm-row .v{font-size:13px;text-align:right;color:var(--dim)}'
    + '.nm-wk{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:8px;align-items:end;height:120px}.nm-wk div{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;height:100%;font-size:11px;color:var(--dim)}.nm-wk i{display:block;width:100%;min-height:2px;background:var(--acc);border-radius:4px 4px 0 0}'
    + '.nm-tb{width:100%;border-collapse:collapse;font-size:13px}.nm-tb th,.nm-tb td{padding:8px 6px;text-align:left;border-top:1px solid var(--line)}.nm-tb th{font-weight:600;color:var(--dim);border-top:0}.nm-tb td.n,.nm-tb th.n{text-align:right}'
    + '@media(max-width:620px){.nm-strip{grid-template-columns:repeat(2,minmax(0,1fr))}.nm-row{grid-template-columns:96px minmax(0,1fr) 70px}}';
  document.head.appendChild(css);

  function api(path) { return U.api('GET', path); }
  document.addEventListener('uns-fresh', function (e) { var m = /^\/analytics\?owner=(.*)$/.exec(e.detail.path); if (m && e.detail.data) { N.cache[decodeURIComponent(m[1])] = { d: e.detail.data, at: Date.now() }; N.err = null; remember(e.detail.data); U.render(); keepPeople(); } });
  /* One fetch per person, kept for 15 seconds, so moving between screens does not hammer the server. */
  function need(owner) {
    var c = N.cache[owner];
    if ((c && Date.now() - c.at < 15000) || N.busy[owner]) return c ? c.d : null;
    N.busy[owner] = true;
    var cid = V.clientOf(owner);
    api(cid ? '/analytics?client=' + encodeURIComponent(cid) : '/analytics?owner=' + encodeURIComponent(owner)).then(function (d) { N.cache[owner] = { d: d, at: Date.now() }; N.err = null; N.busy[owner] = false; remember(d); U.render(); keepPeople(); })
      .catch(function (e) { N.busy[owner] = false; N.cache[owner] = N.cache[owner] || { d: null, at: Date.now() }; N.cache[owner].at = Date.now(); N.err = e.message === 'auth' ? null : e.message; U.render(); });
    return c ? c.d : null;
  }
  /* The client tabs come with the team numbers, and are kept for as long as the screen is open. */
  /* The row of people slides sideways on a phone: keep where it was, and bring the chosen person into view, after every redraw. */
  function keepPeople() { setTimeout(function () { var r = document.querySelector('.an-people'); if (!r) return; r.scrollLeft = N.pscroll || 0; var s = r.querySelector('[aria-pressed="true"]'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, 0); }
  function remember(d) { if (d && d.founder_photos) N.fphotos = V.founderPhotos(d); var xs = V.clientTabs(d); if (xs.length || (d && Array.isArray(d.client_list))) N.clients = xs; }
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : 0; };
  var pc = function (v) { return v == null ? 'none yet' : num(v) + '%'; };
  function tile(label, big, sub, cls, go) {
    var inner = '<b>' + esc(big) + '</b><span>' + esc(label) + '</span>' + (sub ? '<span>' + esc(sub) + '</span>' : '');
    return go ? '<button type="button" class="nm-t ' + (cls || '') + '" data-act="tgo" data-id="' + esc(go) + '">' + inner + '</button>' : '<div class="nm-t ' + (cls || '') + '">' + inner + '</div>';
  }

  /* ---------- the Numbers strip ---------- */
  function strip(kind, owner) {
    var d = need(owner);
    if (!d) return '';
    var L = d.leads, T = d.tasks, F = d.followups, t = [];
    if (d.empty) return '';
    if (kind === 'home' || kind === 'followups') {
      t = [tile('Open leads', num(L.open), 'of ' + num(L.total), '', 'leads'), tile('Overdue follow-ups', num(F.overdue), num(F.due_today) + ' due today', F.overdue ? 'bad' : '', 'leads'),
        tile('Open tasks', num(T.open), num(T.blocked) + ' blocked', '', 'tasks'), tile('Late tasks', num(T.late), (T.on_time_rate == null ? 'No finished tasks yet' : num(T.on_time_rate) + '% finished on time'), T.late ? 'bad' : '', 'tasks')];
    } else if (kind === 'leads') {
      var dm = L.funnel.filter(function (x) { return x.stage === 'dm'; })[0] || {};
      t = [tile('Accept rate', pc(L.accept_rate), num(L.accepted_total) + ' of ' + num(L.sent_total) + ' requests', ''), tile('Reached a DM', num(dm.reached), pc(dm.pct_of_prev) + ' of first comments', ''),
        tile('Calls booked', num(L.booked), pc(L.booked_rate) + ' of all leads', ''), tile('Away', num(L.away), 'Open now: ' + num(L.open), '')];
    } else if (kind === 'tasks') {
      t = [tile('Open', num(T.open), num(T.blocked) + ' blocked', ''), tile('Done in 7 days', num(T.done_7d), num(T.done_30d) + ' in 30 days', ''),
        tile('Late', num(T.late), 'Past their due date', T.late ? 'bad' : ''), tile('On time', pc(T.on_time_rate), 'Of finished tasks with a date', '')];
    } else if (kind === 'posts') {
      var P = d.posts, Lp = P.late;
      t = [tile('Posts', num(P.total), num(P.by_status.published) + ' published', ''), tile('Waiting on the client', num(P.by_status.review), num(P.by_status.feedback) + ' with feedback', ''),
        tile('Due in 7 days', num(P.due_7d), num(P.unscheduled) + ' without a date', ''), tile('Past their date', num(Lp), 'Not published yet', Lp ? 'bad' : '')];
    } else if (kind === 'inbox') {
      var I = d.inbox;
      t = [tile('Unread', num(I.unread), 'of ' + num(I.total), I.unread ? 'bad' : ''), tile('Last 7 days', num(I.last_7d), 'New items', ''), tile('Replies', num(I.by_kind.reply), 'Logged in all', ''), tile('Feedback', num(I.by_kind.feedback), num(I.by_kind.approved) + ' approved', '')];
    } else if (kind === 'templates') {
      var Tp = d.templates;
      t = [tile('Templates', num(Tp.total), '', ''), tile('Approved', num(Tp.approved), 'Safe to send', ''), tile('Drafts', num(Tp.draft), 'Waiting on Tabish', Tp.draft ? 'bad' : ''), tile('Open leads', num(L.open), 'To message', '')];
    } else if (kind === 'audits') {
      var A = d.audits;
      t = [tile('Audits', num(A.total), num(A.last_30d) + ' in 30 days', ''), tile('Logged on a lead', num(A.logged), 'Lead moved to Audit', ''), tile('Not logged yet', num(A.total - A.logged), '', A.total - A.logged ? 'bad' : ''), tile('Booked after an audit', num(A.booked_after), pc(A.booked_rate) + ' of audits', '')];
    } else if (kind === 'clients') {
      var Cl = d.clients;
      t = [tile('Active clients', num(Cl.active), 'of ' + num(Cl.total), ''), tile('Check-ins overdue', num(Cl.overdue_checkin), '', Cl.overdue_checkin ? 'bad' : ''), tile('Pilots ending in 14 days', num(Cl.pilot_ending_14d), '', ''), tile('Posts waiting on a client', num(d.posts.by_status.review), 'Sent for review', '')];
    } else if (kind === 'calendar') {
      var wk = d.calendar.weeks, mx = Math.max.apply(null, wk.map(function (w) { return num(w.count); }).concat([1]));
      return '<div class="card" style="padding:12px 16px"><div class="nm-h"><span class="eyebrow">Load, next 8 weeks</span><button type="button" class="btn sm" data-act="tgo" data-id="analytics">All numbers</button></div>'
        + '<div class="nm-wk" role="img" aria-label="Dates per week">' + wk.map(function (w) { return '<div title="' + esc(w.start) + '"><span>' + num(w.count) + '</span><i style="height:' + Math.round(num(w.count) / mx * 80) + 'px"></i><span>' + esc(w.start.slice(8, 10) + '/' + w.start.slice(5, 7)) + '</span></div>'; }).join('') + '</div></div>';
    }
    if (!t.length) return '';
    return '<section class="stack" style="gap:6px" aria-label="Numbers"><div class="nm-h"><span class="eyebrow">Numbers' + (owner === 'All' ? ', team' : ', ' + esc(owner)) + '</span><button type="button" class="btn sm" data-act="tgo" data-id="analytics">All numbers</button></div><div class="nm-strip">' + t.join('') + '</div></section>';
  }
  function who(kind) {
    if (kind === 'home' || kind === 'followups') { var w = S.ui && S.ui.fuWho; return PEOPLE.indexOf(w) >= 0 ? w : (PEOPLE.indexOf(ME.name) >= 0 && w !== 'All' ? ME.name : 'All'); }
    return 'All';
  }
  function wrap(name, kind) {
    var f = U.screens[name]; if (!f) return;
    U.screens[name] = function () { var h = f.apply(this, arguments); if (name === 'posts' && U.postOpen && U.postOpen()) return h;   /* 1.9.11: the open post comes first */
      var s = strip(kind || name, who(kind || name)); return s ? '<div class="stack">' + (name === 'calendar' ? h + s : s + h) + '</div>' : h; };   /* 1.9.14: the calendar comes first, its numbers under it */
  }
  /* 1.9.31: the numbers strip no longer sits on top of every screen (Tabish asked). The numbers live on Analytics only. */
  void wrap;

  /* ---------- the Analytics screen (1.9.19): the person switch, six pills, one block at a time ---------- */
  var V = window.UNSAnView;
  var RANGE_KEY = 'uns_anrange';
  N.range = V.pickRange((function () { try { return window.localStorage.getItem(RANGE_KEY); } catch (e) { return null; } })());
  N.open = null; N.tables = null;
  function kpi(label, big, sub, tone) { return '<div class="an-k' + (tone ? ' t-' + tone : '') + '"><b class="tn">' + esc(big) + '</b><span class="an-kl">' + esc(label) + '</span>' + (sub ? '<span class="an-ks">' + esc(sub) + '</span>' : '') + '</div>'; }
  function kpis(xs) { return '<div class="an-kpis">' + xs.join('') + '</div>'; }
  function panel(title, why, body, cls) {
    return '<section class="card an-p' + (cls ? ' ' + cls : '') + '"><div class="an-ph"><h2>' + esc(title) + '</h2>' + (why ? '<details class="an-why"><summary>What is this?</summary><p>' + esc(why) + '</p></details>' : '') + '</div>' + body + '</section>';
  }
  function bars(rows, max, tone) {
    return '<div class="an-bars">' + rows.map(function (r) { return '<div class="an-bar"><span class="l">' + esc(r[0]) + '</span><div class="tr"><i class="' + (tone || '') + '" style="width:' + (max ? Math.min(100, Math.round(num(r[1]) / max * 100)) : 0) + '%"></i></div><span class="v tn">' + esc(r[2]) + '</span></div>'; }).join('') + '</div>';
  }
  function table(cols, rows) {   /* a table on a computer, a card per row on a phone (labels from data-l) */
    return '<div class="an-tw"><table class="an-tb"><thead><tr>' + cols.map(function (c) { return '<th' + (c[1] ? ' class="n"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  var td = function (label, html, n, cls) { return '<td data-l="' + esc(label) + '"' + ((n || cls) ? ' class="' + (n ? 'n ' : '') + (cls || '') + '"' : '') + '>' + html + '</td>'; };
  /* ---------- 1.9.45 the Analytics screen: four questions, slider cards, one card opens its detail ---------- */
  var FOUNDER_AV = { Tabish: 'f0', Mehak: 'f1', Ali: 'f2' };
  function ph(u) { return u ? '<i class="ph" style="background-image:url(' + esc(u) + ')"></i>' : ''; }   /* 1.9.49: the saved LinkedIn photo over the initials */
  function avatar(name) { return name === 'All' ? '<span class="av all" aria-hidden="true">All</span>' : '<span class="av sm ' + (FOUNDER_AV[name] || 'f3') + '" aria-hidden="true">' + esc(String(name).charAt(0)) + ph((N.fphotos && N.fphotos[name]) || (FOUNDER_AV[name] ? '/app/people/' + String(name).toLowerCase() + '.png' : '')) + '</span>'; }
  function clientAv(name, photo) { return '<span class="av client sm" aria-hidden="true">' + esc(String(name).charAt(0).toUpperCase()) + ph(photo) + '</span>'; }
  function head(sub) {
    var seg = ['All'].concat(PEOPLE).map(function (p) { return '<button type="button" class="an-pp" data-act="anwho" data-id="' + esc(p) + '" aria-pressed="' + (N.owner === p) + '">' + avatar(p) + '<span>' + esc(p === 'All' ? 'Everyone' : p) + '</span></button>'; }).join('')
      + N.clients.map(function (c) { return '<button type="button" class="an-pp" data-act="anwho" data-id="c:' + esc(c.id) + '" aria-pressed="' + (N.owner === 'c:' + c.id) + '">' + clientAv(c.name, c.photo) + '<span>' + esc(c.name) + '</span></button>'; }).join('');
    return '<div class="an-head"><div><h1>Analytics</h1><div class="sub">' + esc(sub) + '</div></div></div><div class="an-ctl"><div class="an-people" role="group" aria-label="Whose numbers">' + seg + '</div>' + rangeSeg() + '</div>';
  }
  function rangeSeg() {
    return '<div class="seg an-range" role="group" aria-label="Time range">' + V.RANGES.map(function (r) { return '<button type="button" data-act="anrange" data-id="' + r + '" aria-pressed="' + (N.range === r) + '">' + r + ' days</button>'; }).join('') + '</div>';
  }
  function chartHtml(bs, big) {
    if (!bs || !bs.length) return '';
    return '<span class="ac-bars' + (big ? ' big' : '') + '" aria-hidden="true">' + bs.map(function (b) { return '<i' + (b.last ? ' class="last"' : '') + ' style="height:' + b.h + '%"></i>'; }).join('') + '</span>';
  }
  function cardHtml(c) {
    var t = c.tone;
    return '<button type="button" class="ac" data-act="ancard" data-id="' + esc(c.id) + '" aria-label="' + esc(c.label + ', ' + c.big + ', ' + t.word + '. Open the details.') + '">'
      + '<span class="ac-t"><span class="ac-l">' + esc(c.label) + '</span><span class="ac-v t-' + esc(t.tone) + '">' + esc(t.word) + '</span></span>'
      + '<span class="ac-big tn">' + esc(c.big) + '</span><span class="ac-d k-' + esc(t.key) + '">' + esc(c.delta) + '</span>' + chartHtml(c.bars, false) + '</button>';
  }
  function areaHtml(a, d) {
    var cs = V.cardsFor(a.id, d, N.range);
    return '<section class="an-area" aria-label="' + esc(a.name) + '"><div class="an-ah"><h2>' + esc(a.name) + '</h2><span class="q">' + esc(a.q) + '</span></div>'
      + '<div class="an-sl" role="region" tabindex="0" aria-label="' + esc(a.name) + ' cards. Scroll sideways for more.">' + cs.map(cardHtml).join('') + '</div>'
      + '<div class="an-dots" aria-hidden="true">' + cs.map(function (c, i) { return '<i' + (i === 0 ? ' class="on"' : '') + '></i>'; }).join('') + '</div></section>';
  }
  function needsHtml(d) {
    var ns = V.needs(d), h = '<section class="card an-need" aria-label="Needs us now"><div class="an-ph"><h2>Needs us now</h2><span class="sm mut">Right now, not by date</span></div>';
    if (!ns.length) return h + '<div class="an-ok">Nothing is waiting on us. Nice.</div></section>';
    return h + '<ul class="an-nl">' + ns.map(function (x) { var t = V.snapTone(x.n);
      return '<li><button type="button" data-act="ancard" data-id="' + esc(x.id) + '"><b class="an-nn t-' + esc(t.key) + ' tn">' + esc(String(x.n)) + '</b><span>' + esc(x.text) + '</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></li>'; }).join('') + '</ul></section>';
  }
  function whoName() { var c = V.clientOf(N.owner); if (!c) return N.owner === 'All' ? 'Everyone' : N.owner; for (var i = 0; i < N.clients.length; i++) if (N.clients[i].id === c) return N.clients[i].name; return 'This client'; }
  function headline(d) {
    var k = V.needs(d).length;
    if (V.clientOf(N.owner)) return k ? whoName() + ': ' + k + (k === 1 ? ' thing needs us.' : ' things need us.') : whoName() + ' is all clear.';
    if (N.owner === 'All') return k ? k + (k === 1 ? ' thing needs us. The rest is on track.' : ' things need us. The rest is on track.') : 'Nothing is waiting on us.';
    return k ? N.owner + ' has ' + k + (k === 1 ? ' thing' : ' things') + ' to look at.' : N.owner + ' is all clear.';
  }
  /* 1.9.47 Audience: who sees this client's content (location, industry, seniority). From LinkedIn's big export, so it is the whole account, not one post. */
  var AU_HELP = 'Where the readers are, what they do and how senior they are. LinkedIn gives this for the whole account, not for one post. On LinkedIn open Analytics, then Content, press Export, pick a long period, and add the file here.';
  function audienceHtml(d) {
    var cid = V.clientOf(N.owner); if (!cid) return '';
    var a = d.audience, has = V.hasAudience(a), h = '<section class="card an-aud" aria-label="Audience"><div class="an-ph"><h2>Who sees the content</h2></div>';
    var pick = '<input type="file" id="au_file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>'
      + '<button type="button" class="btn' + (has ? '' : ' pri') + '" data-act="anaudpick"' + (N.audBusy ? ' disabled' : '') + '>' + (N.audBusy ? 'Reading the file...' : has ? 'Replace the file' : 'Add the LinkedIn file') + '</button>';
    if (!has) return h + '<p class="an-au-help">' + esc(AU_HELP) + '</p>' + pick + '</section>';
    var both = a.viewers.length && a.followers.length, tab = N.audTab === 'followers' && a.followers.length ? 'followers' : a.viewers.length ? 'viewers' : 'followers';
    h += '<p class="an-au-help">' + esc(tab === 'viewers' ? 'People who saw the content' : 'People who follow the page') + ', ' + esc(V.audiencePeriod(a)) + '. The whole account, not one post.</p>';
    if (both) h += '<div class="seg an-aus" role="group" aria-label="Which people">' + [['viewers', 'Who saw it'], ['followers', 'Followers']].map(function (x) { return '<button type="button" data-act="anaud" data-id="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
    V.audienceGroups(a[tab], 50).forEach(function (g) {
      var open = !!(N.audMore || {})[tab + g.cat], rows = open ? g.rows : g.rows.slice(0, 5), more = g.rows.length - rows.length;
      h += '<div class="an-ag"><h3>' + esc(g.title) + '</h3>' + rows.map(function (r) { return '<div class="an-ar"><span class="l priv">' + esc(r.value) + '</span><span class="v tn">' + esc(r.text) + '</span><div class="tr"><i style="width:' + num(r.w) + '%"></i></div></div>'; }).join('')
        + (more > 0 || open && g.rows.length > 5 ? '<button type="button" class="btn sm" data-act="anaudmore" data-id="' + esc(tab + g.cat) + '">' + (open ? 'Show fewer' : 'Show ' + more + ' more') + '</button>' : '') + '</div>';
    });
    h += '<div class="an-au-foot"><span class="sm mut">Added by ' + esc(a.updated_by || 'the team') + (a.updated_at ? ' on ' + esc(dayLabel(a.updated_at)) : '') + '</span><div class="an-acts">' + pick
      + '<button type="button" class="btn" data-act="anaudrm">' + (N.audAsk ? 'Tap again to remove' : 'Remove') + '</button></div></div>';
    return h + '</section>';
  }
  var TABLES = { outreach: ['leads'], content: ['posts'], work: ['today', 'tasks'], clients: ['clients'], other: ['other'] };
  function areaOf(id) { for (var i = 0; i < V.AREAS.length; i++) if (V.AREAS[i].ids.indexOf(id) >= 0) return V.AREAS[i]; return null; }
  function detailHtml(d, id) {
    var h = '<div class="stack an"><button type="button" class="back" data-act="anback">\u2039 Analytics</button>';
    var a = areaOf(id), c = (V.cardsFor(a ? a.id : 'x', d, N.range).filter(function (x) { return x.id === id; })[0]);
    if (id === 'other') return h + '<h1>More numbers</h1><div class="sub">Inbox, audits, templates and the calendar load. Right now, not by date.</div><div class="an-block">' + BLOCKS.other(d) + '</div></div>';
    if (!a || !c) return h + '<div class="card empty">That number is not here any more.</div></div>';
    var isC = !!V.clientOf(N.owner), who = whoName(), series = V.CARDS[id].kind === 'snap' ? null : ((((d.periods || {}).ranges || {})[String(N.range)] || {})[id] || {}).s, bs = V.bars(series);
    h += '<div class="an-dh"><div class="an-dk">' + esc(a.name) + ' \u00B7 ' + esc(who) + '</div><h1>' + esc(c.label) + '</h1>'
      + '<div class="an-db"><span class="ac-big tn">' + esc(c.big) + '</span><span class="ac-v t-' + esc(c.tone.tone) + '">' + esc(c.tone.word) + '</span></div>'
      + '<div class="ac-d k-' + esc(c.tone.key) + '">' + esc(c.delta) + '</div><p class="an-wh">' + esc(c.what) + '</p></div>';
    if (bs.length) h += '<section class="card an-ch"><div class="an-ph"><h2>Day by day, last ' + N.range + ' days</h2></div>' + chartHtml(bs, true) + '<div class="an-ax"><span>' + N.range + ' days ago</span><span>Today</span></div></section>';
    var bp = N.owner === 'All' ? V.byPerson(id, d, N.range) : null;   /* never on a client tab */
    if (bp) h += '<section class="card an-bp"><div class="an-ph"><h2>By person</h2></div>' + bp.map(function (p) {
      return '<div class="an-pr2">' + avatar(p.name) + '<span class="nm">' + esc(p.name) + '</span><span class="tr"><i style="width:' + p.w + '%"></i></span><b class="tn">' + esc(p.v) + '</b></div>'; }).join('') + '</section>';
    h += '<button type="button" class="btn pri" data-act="tgo" data-id="' + esc(a.go) + '">' + esc(a.goLabel) + '</button>';
    var noTables = isC && a.id !== 'content', show = noTables ? false : N.tables == null ? id === 'nonum' : N.tables;
    if (!noTables) h += '<button type="button" class="btn" data-act="antables" aria-expanded="' + !!show + '">' + (show ? 'Hide the detail tables' : 'Show the detail tables') + '</button>';
    if (show) h += '<div class="an-block">' + (TABLES[a.id] || []).map(function (k) { return BLOCKS[k](d); }).join('') + '</div>';
    return h + '</div>';
  }
  U.screens.analytics = function () {
    var d = need(N.owner), h = '<div class="stack an">';
    if (N.open) { if (d && !d.empty) return detailHtml(d, N.open) ; N.open = null; }
    h += head(d && !d.empty ? headline(d) : 'Live counts from the app. Nothing here is example data.');
    if (N.err) h += '<div class="banner warn">Could not load the numbers. ' + esc(N.err) + ' <button type="button" class="btn sm" data-act="anretry">Try again</button></div>';
    if (!d) return h + (N.err ? '' : '<div class="sk" style="height:320px"></div>') + '</div>';
    if (d.empty) return h + '<div class="card empty">Nothing to count yet' + (N.owner === 'All' ? '' : ' for ' + esc(whoName())) + (V.clientOf(N.owner) ? '. Once a post for this client goes live, its numbers appear here.' : '. Add a lead or a task and the numbers appear here.') + '</div>' + audienceHtml(d) + '</div>';
    h += '<div class="an-cmp">Compared with the ' + N.range + ' days before.</div>' + needsHtml(d) + V.areasFor(!!V.clientOf(N.owner)).map(function (a) { return areaHtml(a, d); }).join('') + audienceHtml(d);
    if (!V.clientOf(N.owner)) h += '<div class="an-moreb"><button type="button" class="btn" data-act="ancard" data-id="other">More numbers: inbox, audits, calendar load</button></div>';
    return h + '</div>';
  };
  var BLOCKS = {
    today: function (d) {
      var T = d.tasks, F = d.followups, M = d.team, ppl = N.owner === 'All' ? PEOPLE : [N.owner];
      var goal = M ? num(M.target) * ppl.length : 0, done = M ? ppl.reduce(function (s, o) { return s + num((M.by[o] || {}).today); }, 0) : 0;
      var h = kpis([kpi('Comments today', done + (goal ? ' / ' + goal : ''), goal ? V.fill(done, goal) + '% of the target' : '', goal && done >= goal ? 'good' : ''),
        kpi('Late tasks', num(T.late), num(T.open) + ' open', T.late ? 'bad' : 'good'), kpi('Overdue follow-ups', num(F.overdue), '', F.overdue ? 'bad' : 'good'), kpi('Follow-ups due today', num(F.due_today), num(F.next_7) + ' in the next 7 days', F.due_today ? 'warn' : '')]);
      if (M) h += panel('Watchlist comments today', 'Comments on the watchlist. Target ' + num(M.target) + ' a day each. Set the target in Leads, Watchlist.',
        '<div class="an-prog">' + ppl.map(function (o) { var b = M.by[o] || { today: 0, last7: 0 }, f = V.fill(b.today, M.target);
          return '<div class="an-pr"><span class="nm priv">' + esc(o) + '</span><div class="tr"><i class="' + (f >= 100 ? 'good' : f ? '' : 'bad') + '" style="width:' + Math.max(f, 2) + '%"></i></div><span class="v tn"><b>' + num(b.today) + '</b> / ' + num(M.target) + '</span><span class="s tn">' + num(b.last7) + ' in 7 days</span></div>'; }).join('') + '</div>');
      return h;
    },
    posts: function (d) {
      var R = d.results, P = d.posts, h = '';
      if (R) {
        var t = R.totals, s = V.splitNumbers(R.posts);
        h += '<div class="an-three">' + kpis([kpi('Impressions', fmtN(t.impressions), 'Total', ''), kpi('Engagement', t.engagement_rate == null ? 'none yet' : t.engagement_rate + '%', 'Per impression', t.engagement_rate == null ? '' : 'good'),
          kpi('With numbers', fmtN(t.posts), s.missing.length ? num(s.missing.length) + (s.missing.length === 1 ? ' needs' : ' need') + ' numbers' : 'All counted', s.missing.length ? 'warn' : 'good')]) + '</div>';
        h += panel('What worked', 'Your posts with numbers, the one with the most impressions first. Impressions are the total for that post. Add numbers to a post and it joins the list.', worked(R, s));
        if (s.missing.length) h += panel(s.missing.length + (s.missing.length === 1 ? ' live post needs' : ' live posts need') + ' numbers', 'Type them in, or open the post to upload the LinkedIn export file. Clients see their own numbers on the client door.',
          table([['Post'], ['Whose'], ['Type'], ['']], s.missing.slice(0, 50).map(function (p) { return postRow(p, false); })), 'an-todo');
        h += '<div class="an-moreb"><button type="button" class="btn" data-act="anmore" aria-expanded="' + !!N.more + '">' + (N.more ? 'Show less' : 'Show all the detail') + '</button></div>';
        if (N.more) {
          var rows = R.by_type || [];
          if (rows.length) {
            var best = rows[0] && rows[0].engagement_rate != null ? rows[0].type : null;
            h += panel('What worked, by post type', 'Averages for posts with numbers, best engagement first. Hit and Miss come from the takeaway on each post.',
              table([['Type'], ['Posts', 1], ['Impressions', 1], ['Reactions', 1], ['Comments', 1], ['Saves', 1], ['Engagement', 1], ['Hit / Miss', 1]], rows.map(function (r) {
                return '<tr' + (r.type === best ? ' class="best"' : '') + '>' + td('Type', '<b>' + esc(r.label) + '</b>' + (r.type === best ? ' ' + U.pill('Best', 'good') : ''), 0, 'an-main') + td('Posts', num(r.posts) + (r.with_numbers < r.posts ? '<span class="an-ks an-wn">' + num(r.with_numbers) + ' with numbers</span>' : ''), 1)
                  + td('Impressions', fmtN(r.avg_impressions), 1) + td('Reactions', fmtN(r.avg_reactions), 1) + td('Comments', fmtN(r.avg_comments), 1) + td('Saves', fmtN(r.avg_saves), 1)
                  + td('Engagement', r.engagement_rate == null ? '–' : '<b>' + r.engagement_rate + '%</b>', 1) + td('Hit / Miss', num(r.hits) + ' / ' + num(r.misses), 1) + '</tr>';
              })));
          }
          if (s.done.length) h += panel('Every post with numbers', 'Newest first. Edit fixes a typed number. File opens the post to upload the LinkedIn export.',
            table([['Post'], ['Takeaway']].concat(KEYS.map(function (k) { return [k[1], 1]; }), [['']]), s.done.slice(0, 100).map(function (p) { return postRow(p, true); })));
        }
      }
      if (N.more || !R) {
        var pmax = Math.max.apply(null, Object.keys(P.by_status).map(function (k) { return num(P.by_status[k]); }).concat([1]));
        h += panel('Where the posts are', 'Every post by its step. Past their date means a date has gone by and the post is not published.',
          '<div class="an-two">' + bars(Object.keys(P.by_status).map(function (k) { return [k.charAt(0).toUpperCase() + k.slice(1), P.by_status[k], String(num(P.by_status[k]))]; }), pmax)
          + kpis([kpi('Past their date', num(P.late), '', P.late ? 'bad' : ''), kpi('Due in 7 days', num(P.due_7d), '', ''), kpi('No date', num(P.unscheduled), '', P.unscheduled ? 'warn' : ''), kpi('Published, 30 days', num(P.published_30d), '', 'good')]) + '</div>');
      }
      return h;
    },
    leads: function (d) {
      var L = d.leads, F = d.followups, keys = ['sent', 'accepted', 'comment', 'dm', 'guide', 'audit', 'booked'];
      var fmax = Math.max.apply(null, L.funnel.map(function (x) { return num(x.reached); }).concat([1])), ar = Object.keys(L.away_reasons || {});
      var h = kpis([kpi('Leads', num(L.total), num(L.open) + ' open', ''), kpi('Accept rate', pc(L.accept_rate), num(L.accepted_total) + ' of ' + num(L.sent_total) + ' requests', ''),
        kpi('Calls booked', num(L.booked), pc(L.booked_rate) + ' of all leads', L.booked ? 'good' : ''), kpi('Overdue follow-ups', num(F.overdue), num(F.due_today) + ' due today', F.overdue ? 'bad' : 'good')]);
      h += '<div class="an-grid">' + panel('Lead funnel', 'How many leads ever reached each step, and what share of the step before.', bars(L.funnel.map(function (x) { return [x.label, x.reached, num(x.reached) + (x.pct_of_prev == null ? '' : ' · ' + num(x.pct_of_prev) + '%')]; }), fmax))
        + panel('Follow-ups by person', 'Open leads by their next date. Booked and Away leads are left out. ' + num(F.no_date) + ' open leads have no date.',
          table([['Person'], ['Overdue', 1], ['Today', 1], ['Next 7 days', 1]], Object.keys(F.by_owner).map(function (o) { var b = F.by_owner[o]; return '<tr>' + td('Person', '<b class="priv">' + esc(o) + '</b>', 0, 'an-main') + td('Overdue', '<span class="' + (b.overdue ? 'an-bad' : '') + '">' + num(b.overdue) + '</span>', 1) + td('Today', num(b.due_today), 1) + td('Next 7 days', num(b.next_7), 1) + '</tr>'; })))
        + panel('Time in each stage', 'Average whole days a lead spent in a stage before it moved on. A dash means nobody has left that stage yet.',
          table([['Stage'], ['Leads now', 1], ['Average days', 1]], keys.map(function (k) { var v = L.days_in_stage[k]; return '<tr>' + td('Stage', esc(STAGE_LAB[k]), 0, 'an-main') + td('Leads now', num(L.by_stage[k]), 1) + td('Average days', v == null ? '–' : esc(String(v)), 1) + '</tr>'; })))
        + (ar.length ? panel('Why leads went Away', '', bars(ar.map(function (k) { return [k, L.away_reasons[k], String(num(L.away_reasons[k]))]; }), num(L.away), 'warn')) : '') + '</div>';
      return h;
    },
    tasks: function (d) {
      var T = d.tasks;
      return kpis([kpi('Open', num(T.open), num(T.blocked) + ' blocked', T.blocked ? 'warn' : ''), kpi('Late', num(T.late), 'Past their due date', T.late ? 'bad' : 'good'), kpi('Done in 7 days', num(T.done_7d), num(T.done_30d) + ' in 30 days', T.done_7d ? 'good' : ''), kpi('On time', pc(T.on_time_rate), 'Finished by their due date', '')])
        + panel('Tasks by person', '', table([['Person'], ['Open', 1], ['Late', 1], ['Done', 1]], Object.keys(T.by_owner).map(function (o) { var b = T.by_owner[o]; return '<tr>' + td('Person', '<b class="priv">' + esc(o) + '</b>', 0, 'an-main') + td('Open', num(b.open), 1) + td('Late', '<span class="' + (b.late ? 'an-bad' : '') + '">' + num(b.late) + '</span>', 1) + td('Done', num(b.done), 1) + '</tr>'; })));
    },
    clients: function (d) {
      var C = d.clients;
      return kpis([kpi('Active clients', num(C.active), 'of ' + num(C.total), ''), kpi('Check-ins overdue', num(C.overdue_checkin), '', C.overdue_checkin ? 'bad' : 'good'), kpi('Pilots ending in 14 days', num(C.pilot_ending_14d), '', C.pilot_ending_14d ? 'warn' : ''), kpi('Posts waiting on a client', num(d.posts.by_status.review), 'Sent for approval', '')])
        + panel('Clients by stage', '', '<div class="an-stages">' + Object.keys(C.by_stage).map(function (k) { return '<span class="pill ' + (num(C.by_stage[k]) ? '' : 'mut') + '">' + esc(k.charAt(0).toUpperCase() + k.slice(1)) + ' <b class="tn">' + num(C.by_stage[k]) + '</b></span>'; }).join('') + '</div>');
    },
    other: function (d) {
      var I = d.inbox, A = d.audits, Tp = d.templates, wk = d.calendar.weeks, mx = Math.max.apply(null, wk.map(function (w) { return num(w.count); }).concat([1]));
      return kpis([kpi('Unread in inbox', num(I.unread), num(I.total) + ' in all, ' + num(I.last_7d) + ' this week', I.unread ? 'bad' : 'good'), kpi('Audits', num(A.total), num(A.logged) + ' logged', ''), kpi('Booked after an audit', num(A.booked_after), A.booked_rate == null ? 'No audits yet' : pc(A.booked_rate) + ' of audits', ''), kpi('Templates approved', num(Tp.approved), num(Tp.draft) + ' still drafts', Tp.draft ? 'warn' : '')])
        + panel('Calendar load, next 8 weeks', 'Events, posts and every lead, task and client date, per week. Weeks start on Monday.',
          '<div class="an-wk" role="img" aria-label="Dates per week">' + wk.map(function (w) { return '<div title="Week of ' + esc(w.start) + '"><span class="tn">' + num(w.count) + '</span><i style="height:' + Math.max(3, Math.round(num(w.count) / mx * 100)) + '%"></i><small>' + esc(w.start.slice(8, 10) + '/' + w.start.slice(5, 7)) + '</small></div>'; }).join('') + '</div>');
    }
  };
  /* ---------- post results rows (1.9.0, rebuilt 1.9.19) ---------- */
  var KEYS = [['impressions', 'Impressions'], ['reactions', 'Reactions'], ['comments', 'Comments'], ['reposts', 'Reposts'], ['saves', 'Saves'], ['profile_views', 'Profile views'], ['dms', 'DMs']];
  var fmtN = function (v) { return v == null ? '–' : Number(v).toLocaleString('en-US'); };
  var DAYMON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var dayLabel = function (v) { var x = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(v || '')); return x && DAYMON[+x[2] - 1] ? (+x[3]) + ' ' + DAYMON[+x[2] - 1] : ''; };
  /* What worked: the best posts, each with its total impressions. Everything from the server goes through esc. */
  function worked(R, s) {
    var top = V.topPosts(R.posts, 5);
    if (!top.length) return '<div class="empty">No numbers yet. Add numbers to a live post and your best posts show here.</div>';
    var line = V.typeLine(R.by_type), h = (line ? '<div class="an-tl">' + esc(line) + '</div>' : '') + '<ol class="an-rank">';
    top.forEach(function (p, i) {
      var nb = p.numbers, er = num(nb.impressions) > 0 ? Math.round((num(nb.reactions) + num(nb.comments) + num(nb.reposts)) / nb.impressions * 1000) / 10 : null;
      h += '<li class="an-rk' + (i === 0 ? ' first' : '') + '"><span class="an-n tn" aria-hidden="true">' + (i + 1) + '</span><div class="an-rm"><div class="an-rt priv">' + esc(p.label || p.ref || 'Post') + '</div>'
        + '<div class="an-rs"><span class="priv">' + esc(p.who) + '</span>' + (TYPE_NAME[p.type] ? ' · ' + esc(TYPE_NAME[p.type]) : '') + (dayLabel(p.published_at) ? ' · ' + esc(dayLabel(p.published_at)) : '') + (p.verdict && VERDICT[p.verdict] ? ' ' + U.pill(VERDICT[p.verdict][0], VERDICT[p.verdict][1]) : '')
        + (p.url ? ' <a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">open</a>' : '') + '</div></div>'
        + '<div class="an-ri"><b class="tn">' + fmtN(nb.impressions) + '</b><span>impressions</span>' + (er == null ? '' : '<span class="an-re tn">' + er + '% engaged</span>') + '</div></li>';
    });
    return h + '</ol>' + (R.posts && s.done.length > top.length ? '<div class="sm mut an-rmore">Showing the best ' + top.length + ' of ' + s.done.length + ' posts with numbers.</div>' : '');
  }
  U.acts.anmore = function () { N.more = !N.more; U.render(); };
  var TYPE_NAME = { text: 'Single text', link: 'Text with link', static: 'Static visual', motion: 'Motion infographic', gif: 'GIF', video: 'Video', carousel: 'Carousel' };
  var VERDICT = { hit: ['Hit', 'good'], ok: ['OK', ''], miss: ['Miss', 'warn'] };
  function postRow(p, full) {
    var nb = p.numbers || {}, open = N.statOpen === p.id;
    var acts = '<div class="an-acts"><button type="button" class="btn sm' + (full ? '' : ' pri') + '" data-act="anstat" data-id="' + esc(p.id) + '">' + (p.numbers ? 'Edit' : 'Add numbers') + '</button><button type="button" class="btn sm" data-act="anopen" data-id="' + esc(p.id) + '" title="Open the post to upload the LinkedIn file">File</button></div>';
    var h = '<tr>' + td('Post', '<span class="an-ref">' + esc(p.ref) + '</span> <span class="priv an-title">' + esc(p.label) + '</span>' + (p.url ? ' <a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer" class="sm">open</a>' : '')
      + (full ? '<div class="an-meta"><span class="priv">' + esc(p.who) + '</span>' + (TYPE_NAME[p.type] ? ' · ' + esc(TYPE_NAME[p.type]) : '') + '</div>' : ''), 0, 'an-main') + (full ? '' : td('Whose', '<span class="priv">' + esc(p.who) + '</span>') + td('Type', esc(TYPE_NAME[p.type] || '')));
    if (full) h += td('Takeaway', (p.verdict ? U.pill(VERDICT[p.verdict][0], VERDICT[p.verdict][1]) + ' ' : '') + '<span class="priv">' + esc(p.takeaway || '') + '</span>', 0, 'an-take' + (p.verdict || p.takeaway ? '' : ' none')) + KEYS.map(function (k) { return td(k[1], fmtN(nb[k[0]]), 1); }).join('');
    h += td('', open ? '' : acts, 0, 'an-actc') + '</tr>';
    if (open) h += '<tr class="an-edit"><td colspan="' + (full ? 10 : 4) + '"><div class="an-form">' + KEYS.map(function (k) { return '<label class="f">' + esc(k[1]) + '<input id="ps_' + k[0] + '" type="number" min="0" step="1" inputmode="numeric" value="' + (nb[k[0]] == null ? '' : esc(String(nb[k[0]]))) + '"></label>'; }).join('')
      + '<div class="an-acts"><button type="button" class="btn pri sm" data-act="anstatsave" data-id="' + esc(p.id) + '">Save</button><button type="button" class="btn sm" data-act="anstat" data-id="">Cancel</button></div></div></td></tr>';
    return h;
  }
  U.acts.anrange = function (el) { N.range = V.pickRange(el.getAttribute('data-id')); try { window.localStorage.setItem(RANGE_KEY, String(N.range)); } catch (e) {} U.render(); keepPeople(); };
  function toTop() { var m = document.getElementById('main'); if (m) m.scrollTop = 0; try { window.scrollTo(0, 0); } catch (e) {} }
  U.acts.ancard = function (el) { var id = el.getAttribute('data-id'); if (id !== 'other' && !Object.prototype.hasOwnProperty.call(V.CARDS, id)) return; N.open = id; N.tables = null; N.statOpen = null; U.render(); toTop(); };
  U.acts.anback = function () { N.open = null; N.tables = null; N.statOpen = null; U.render(); toTop(); keepPeople(); };
  U.acts.antables = function () { var show = N.tables == null ? N.open === 'nonum' : N.tables; N.tables = !show; U.render(); };
  /* The dots under a slider follow how far it is scrolled. Scroll does not bubble, so one listener on the page catches it. */
  document.addEventListener('scroll', function (e) {
    var t = e.target; if (t && t.classList && t.classList.contains('an-people')) { N.pscroll = t.scrollLeft; return; }
    if (!t || !t.classList || !t.classList.contains('an-sl')) return;
    var a = t.children[0], b = t.children[1], dots = t.nextElementSibling ? t.nextElementSibling.children : [];
    if (!a || !dots.length) return;
    var step = b ? b.offsetLeft - a.offsetLeft : a.offsetWidth, i = Math.round(t.scrollLeft / (step || 1));
    if (t.scrollLeft + t.clientWidth >= t.scrollWidth - 2) i = dots.length - 1;
    for (var k = 0; k < dots.length; k++) dots[k].className = k === i ? 'on' : '';
  }, true);
  U.acts.anstat = function (el) { N.statOpen = el.getAttribute('data-id') || null; U.render(); var f = document.getElementById('ps_impressions'); if (f) f.focus(); };
  U.acts.anstatsave = function (el) {
    if (N.saving) return;
    var id = el.getAttribute('data-id'), b = {};
    KEYS.forEach(function (k) { var i = document.getElementById('ps_' + k[0]); b[k[0]] = i ? i.value.trim() : ''; });
    N.saving = true;
    fetch('/app/api/posts/' + encodeURIComponent(id) + '/stats', { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: JSON.stringify(b) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Not saved.'); return j; }); })
      .then(function () { N.saving = false; N.statOpen = null; N.cache = {}; U.toast('Numbers saved.'); U.render(); })
      .catch(function (e) { N.saving = false; U.toast('<b>Not saved.</b> ' + esc(e.message)); });
  };
  U.acts.anopen = function (el) { if (U.openPost) U.openPost(el.getAttribute('data-id')); };   /* 1.9.7: the LinkedIn file is read on the post itself */
  U.acts.anwho = function (el) { var p = el.getAttribute('data-id'), c = V.clientOf(p); N.owner = p === 'All' || PEOPLE.indexOf(p) >= 0 || (c && N.clients.some(function (x) { return x.id === c; })) ? p : 'All'; N.open = null; N.tables = null; U.render(); keepPeople(); };
  U.acts.anaud = function (el) { N.audTab = el.getAttribute('data-id') === 'followers' ? 'followers' : 'viewers'; N.audAsk = false; U.render(); };
  U.acts.anaudmore = function (el) { var k = el.getAttribute('data-id') || ''; N.audMore = N.audMore || {}; N.audMore[k] = !N.audMore[k]; U.render(); };
  U.acts.anaudpick = function () { var i = document.getElementById('au_file'); if (i && !N.audBusy) i.click(); };
  function audSend(method, cid, body) {
    return fetch('/app/api/clients/' + encodeURIComponent(cid) + '/audience', { method: method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Not saved.'); return j; }); });
  }
  function audDone(msg) { N.audBusy = false; N.audAsk = false; N.cache = {}; N.err = null; U.toast(msg); U.render(); }
  function audFail(e) { N.audBusy = false; U.toast('<b>Not saved.</b> ' + esc(e && e.message || 'Try again.')); U.render(); }
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || t.id !== 'au_file' || !t.files || !t.files.length) return;
    var f = t.files[0], cid = V.clientOf(N.owner); t.value = '';
    var bad = V.audienceFileOk(f); if (bad) { U.toast(esc(bad)); return; }
    if (!cid || N.audBusy) return;
    N.audBusy = true; U.render();
    var r = new FileReader(); r.onerror = function () { audFail(new Error('Could not read that file.')); };
    r.onload = function () { audSend('POST', cid, { file: V.b64(new Uint8Array(r.result)) }).then(function () { audDone('Audience saved.'); }).catch(audFail); };
    r.readAsArrayBuffer(f);
  });
  U.acts.anaudrm = function () {
    var cid = V.clientOf(N.owner); if (!cid || N.audBusy) return;
    if (!N.audAsk) { N.audAsk = true; U.render(); return; }
    N.audBusy = true; audSend('DELETE', cid).then(function () { audDone('Audience removed.'); }).catch(audFail);
  };
  U.acts.anretry = function () { N.err = null; N.cache = {}; U.render(); };
})();
/* 1.9.0: the old Stats screen now lives inside Analytics. An old #stats bookmark opens Analytics. */
(function () { var U = window.U; U.screens.stats = function () { return U.screens.analytics(); }; var l0 = U.isLive; U.isLive = function (k) { return k === 'stats' || l0(k); }; })();
