/* Analytics (1.8.1). The numbers come from /app/api/analytics, worked out on the server from the live tables.
   Two things live here: the Analytics screen (Daily menu) and the small Numbers strip on Today, Leads, Tasks and Calendar.
   Every figure is a count or a percent of real rows. Nothing here is example data. */
(function () {
  var U = window.U, S = U.S, esc = U.esc, ME = window.UNS_ME || {};
  var live0 = U.isLive; U.isLive = function (k) { return k === 'analytics' || live0(k); };
  var PEOPLE = ['Tabish', 'Ali', 'Mehak'];
  var STAGE_LAB = { sent: 'Connection sent', accepted: 'Accepted', comment: 'First comment', dm: 'DM sent', guide: 'Guide sent', audit: 'Audit', booked: 'Call booked', away: 'Away' };
  var N = { cache: {}, busy: {}, err: null, owner: 'All' };

  var css = document.createElement('style');
  css.textContent = '.nm-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.nm-t{background:var(--surface-2);border-radius:var(--radius-control);padding:10px 14px;min-width:0;text-align:left;border:0;color:inherit;font:inherit}'
    + '.nm-t b{display:block;font-family:var(--fd);font-size:22px;font-weight:800;line-height:1.15}.nm-t span{display:block;font-size:12px;color:var(--dim);overflow-wrap:anywhere}.nm-t.bad b{color:var(--bad)}'
    + '.nm-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.nm-h .eyebrow{margin:0}'
    + '.nm-row{display:grid;grid-template-columns:130px minmax(0,1fr) 92px;gap:10px;align-items:center;padding:6px 0}.nm-row .l{font-size:13px;overflow-wrap:anywhere}.nm-row .v{font-size:13px;text-align:right;color:var(--dim)}'
    + '.nm-wk{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:8px;align-items:end;height:120px}.nm-wk div{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;height:100%;font-size:11px;color:var(--dim)}.nm-wk i{display:block;width:100%;min-height:2px;background:var(--acc);border-radius:4px 4px 0 0}'
    + '.nm-tb{width:100%;border-collapse:collapse;font-size:13px}.nm-tb th,.nm-tb td{padding:8px 6px;text-align:left;border-top:1px solid var(--line)}.nm-tb th{font-weight:600;color:var(--dim);border-top:0}.nm-tb td.n,.nm-tb th.n{text-align:right}'
    + '@media(max-width:620px){.nm-strip{grid-template-columns:repeat(2,minmax(0,1fr))}.nm-row{grid-template-columns:96px minmax(0,1fr) 70px}}';
  document.head.appendChild(css);

  function api(path) {
    return fetch('/app/api' + path, { credentials: 'same-origin', headers: { 'x-uns': '1' } })
      .catch(function () { throw new Error('No connection. Try again when you are back online.'); })
      .then(function (r) { if (r.status === 401) { location.replace('/app/login.html'); throw new Error('auth'); } return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); });
  }
  /* One fetch per person, kept for 15 seconds, so moving between screens does not hammer the server. */
  function need(owner) {
    var c = N.cache[owner];
    if ((c && Date.now() - c.at < 15000) || N.busy[owner]) return c ? c.d : null;
    N.busy[owner] = true;
    api('/analytics?owner=' + encodeURIComponent(owner)).then(function (d) { N.cache[owner] = { d: d, at: Date.now() }; N.err = null; N.busy[owner] = false; U.render(); })
      .catch(function (e) { N.busy[owner] = false; N.cache[owner] = N.cache[owner] || { d: null, at: Date.now() }; N.cache[owner].at = Date.now(); N.err = e.message === 'auth' ? null : e.message; U.render(); });
    return c ? c.d : null;
  }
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
  wrap('home', 'home'); wrap('followups', 'followups'); wrap('tasks', 'tasks'); wrap('calendar', 'calendar'); wrap('posts', 'posts'); wrap('inbox', 'inbox'); wrap('templates', 'templates'); wrap('audits', 'audits'); wrap('clients', 'clients');

  /* ---------- the Analytics screen ---------- */
  function head(sub) {
    var seg = ['All'].concat(PEOPLE).map(function (p) { return '<button type="button" data-act="anwho" data-id="' + esc(p) + '" aria-pressed="' + (N.owner === p) + '">' + esc(p === 'All' ? 'Everyone' : p) + '</button>'; }).join('');
    return '<div class="head"><div><h1>Analytics</h1><div class="sub">' + esc(sub) + '</div></div><div class="row"><div class="seg" role="group" aria-label="Whose numbers">' + seg + '</div></div></div>';
  }
  function bars(rows, max) {
    return rows.map(function (r) { return '<div class="nm-row"><span class="l">' + esc(r[0]) + '</span><div class="bar"><i style="width:' + (max ? Math.min(100, Math.round(num(r[1]) / max * 100)) : 0) + '%"></i></div><span class="v">' + esc(r[2]) + '</span></div>'; }).join('');
  }
  U.screens.analytics = function () {
    var d = need(N.owner), h = '<div class="stack">';
    h += head('Counted live from Leads, Tasks, Follow-ups, Calendar and Clients. Nothing here is example data.');
    if (N.err) h += '<div class="banner warn">Could not load the numbers. ' + esc(N.err) + ' <button type="button" class="btn sm" data-act="anretry">Try again</button></div>';
    if (!d) return h + (N.err ? '' : '<div class="sk" style="height:320px"></div>') + '</div>';
    if (d.empty) return h + '<div class="card empty">Nothing to count yet' + (N.owner === 'All' ? '' : ' for ' + esc(N.owner)) + '. Add a lead or a task and the numbers appear here.</div></div>';
    var L = d.leads, T = d.tasks, F = d.followups, C = d.clients;

    h += '<div class="tday-tiles">' + [tile('Leads', num(L.total), num(L.open) + ' open', ''), tile('Accept rate', pc(L.accept_rate), num(L.accepted_total) + ' of ' + num(L.sent_total) + ' requests', ''),
      tile('Calls booked', num(L.booked), pc(L.booked_rate) + ' of all leads', ''), tile('Open tasks', num(T.open), num(T.late) + ' late', T.late ? 'bad' : '')].map(function (x) { return x.replace('nm-t', 'card tile nm-t'); }).join('') + '</div>';

    h += teamSection(d) + resultsSection(d);
    var fmax = Math.max.apply(null, L.funnel.map(function (x) { return num(x.reached); }).concat([1]));
    h += '<section class="card stack" style="gap:8px"><h2>Lead funnel</h2><div class="sm mut">How many leads ever reached each step, and what share of the step before.</div>'
      + bars(L.funnel.map(function (x) { return [x.label, x.reached, num(x.reached) + (x.pct_of_prev == null ? '' : ' · ' + num(x.pct_of_prev) + '%')]; }), fmax) + '</section>';

    var keys = ['sent', 'accepted', 'comment', 'dm', 'guide', 'audit', 'booked'];
    h += '<section class="card stack" style="gap:8px"><h2>Time in each stage</h2><div class="sm mut">Average whole days a lead spent in a stage before it moved on. A dash means nobody has left that stage yet.</div>'
      + '<table class="nm-tb"><thead><tr><th>Stage</th><th class="n">Leads now</th><th class="n">Average days</th></tr></thead><tbody>' + keys.map(function (k) {
        var v = L.days_in_stage[k]; return '<tr><td>' + esc(STAGE_LAB[k]) + '</td><td class="n">' + num(L.by_stage[k]) + '</td><td class="n">' + (v == null ? '&ndash;' : esc(String(v))) + '</td></tr>'; }).join('')
      + '</tbody></table></section>';

    var ar = Object.keys(L.away_reasons || {});
    if (ar.length) h += '<section class="card stack" style="gap:8px"><h2>Why leads went Away</h2>' + bars(ar.map(function (k) { return [k, L.away_reasons[k], String(num(L.away_reasons[k]))]; }), num(L.away)) + '</section>';

    h += '<section class="card stack" style="gap:8px"><h2>Tasks</h2><div class="tday-tiles">' + [tile('Open', num(T.open), num(T.blocked) + ' blocked', ''), tile('Done in 7 days', num(T.done_7d), num(T.done_30d) + ' in 30 days', ''),
      tile('Late', num(T.late), 'Past their due date', T.late ? 'bad' : ''), tile('On time', pc(T.on_time_rate), 'Finished by their due date', '')].map(function (x) { return x.replace('nm-t', 'card tile nm-t'); }).join('') + '</div>'
      + '<table class="nm-tb"><thead><tr><th>Owner</th><th class="n">Open</th><th class="n">Late</th><th class="n">Done</th></tr></thead><tbody>' + Object.keys(T.by_owner).map(function (o) {
        var b = T.by_owner[o]; return '<tr><td>' + esc(o) + '</td><td class="n">' + num(b.open) + '</td><td class="n">' + num(b.late) + '</td><td class="n">' + num(b.done) + '</td></tr>'; }).join('') + '</tbody></table></section>';

    h += '<section class="card stack" style="gap:8px"><h2>Follow-ups</h2><div class="sm mut">Open leads by their next date. Booked and Away leads are left out.</div><div class="tday-tiles">'
      + [tile('Overdue', num(F.overdue), '', F.overdue ? 'bad' : ''), tile('Due today', num(F.due_today), '', ''), tile('Next 7 days', num(F.next_7), '', ''), tile('No date', num(F.no_date), 'Open leads', '')].map(function (x) { return x.replace('nm-t', 'card tile nm-t'); }).join('') + '</div>'
      + '<table class="nm-tb"><thead><tr><th>Owner</th><th class="n">Overdue</th><th class="n">Today</th><th class="n">Next 7</th></tr></thead><tbody>' + Object.keys(F.by_owner).map(function (o) {
        var b = F.by_owner[o]; return '<tr><td>' + esc(o) + '</td><td class="n">' + num(b.overdue) + '</td><td class="n">' + num(b.due_today) + '</td><td class="n">' + num(b.next_7) + '</td></tr>'; }).join('') + '</tbody></table></section>';

    var P = d.posts, I = d.inbox, A = d.audits, Tp = d.templates, pmax = Math.max.apply(null, Object.keys(P.by_status).map(function (k) { return num(P.by_status[k]); }).concat([1]));
    h += '<section class="card stack" style="gap:8px"><h2>Posts</h2><div class="sm mut">Where every post is in the flow. Past their date means a date has gone by and the post is not published.</div>'
      + bars(Object.keys(P.by_status).map(function (k) { return [k.charAt(0).toUpperCase() + k.slice(1), P.by_status[k], String(num(P.by_status[k]))]; }), pmax)
      + '<div class="tday-tiles">' + [tile('Past their date', num(P.late), '', P.late ? 'bad' : ''), tile('Due in 7 days', num(P.due_7d), '', ''), tile('No date', num(P.unscheduled), '', ''), tile('Published, 30 days', num(P.published_30d), '', '')].map(function (x) { return x.replace('nm-t', 'card tile nm-t'); }).join('') + '</div></section>';
    h += '<section class="card stack" style="gap:8px"><h2>Inbox, audits and templates</h2><div class="tday-tiles">' + [tile('Unread in inbox', num(I.unread), num(I.total) + ' in all, ' + num(I.last_7d) + ' this week', I.unread ? 'bad' : ''), tile('Audits', num(A.total), num(A.logged) + ' logged', ''),
      tile('Booked after audit', num(A.booked_after), pc(A.booked_rate) + ' of audits', ''), tile('Templates approved', num(Tp.approved), num(Tp.draft) + ' still drafts', '')].map(function (x) { return x.replace('nm-t', 'card tile nm-t'); }).join('') + '</div></section>';
    var wk = d.calendar.weeks, mx = Math.max.apply(null, wk.map(function (w) { return num(w.count); }).concat([1]));
    h += '<section class="card stack" style="gap:8px"><h2>Calendar load</h2><div class="sm mut">Events, posts and every lead, task and client date, per week for the next 8 weeks. Weeks start on Monday.</div>'
      + '<div class="nm-wk" role="img" aria-label="Dates per week">' + wk.map(function (w) { return '<div title="Week of ' + esc(w.start) + '"><span>' + num(w.count) + '</span><i style="height:' + Math.round(num(w.count) / mx * 80) + 'px"></i><span>' + esc(w.start.slice(8, 10) + '/' + w.start.slice(5, 7)) + '</span></div>'; }).join('') + '</div></section>';

    h += '<section class="card stack" style="gap:8px"><h2>Clients</h2><div class="sm mut">' + num(C.active) + ' active of ' + num(C.total) + '. ' + num(C.overdue_checkin) + ' check-in' + (C.overdue_checkin === 1 ? '' : 's') + ' overdue, ' + num(C.pilot_ending_14d) + ' pilot' + (C.pilot_ending_14d === 1 ? '' : 's') + ' ending in 14 days.</div><div class="row" style="flex-wrap:wrap;gap:8px">'
      + Object.keys(C.by_stage).map(function (k) { return '<span class="pill ' + (num(C.by_stage[k]) ? '' : 'mut') + '">' + esc(k.charAt(0).toUpperCase() + k.slice(1)) + ' ' + num(C.by_stage[k]) + '</span>'; }).join('') + '</div></section>';
    return h + '</div>';
  };
  /* ---------- 1.9.0: post results (the old Stats screen, now real) and the team today (moved off Leads) ---------- */
  var KEYS = [['impressions', 'Impressions'], ['reactions', 'Reactions'], ['comments', 'Comments'], ['reposts', 'Reposts'], ['saves', 'Saves'], ['profile_views', 'Profile views'], ['dms', 'DMs']];
  var fmtN = function (v) { return v == null ? '–' : Number(v).toLocaleString('en-US'); };
  function teamSection(d) {
    var T = d.team; if (!T) return '';
    var ppl = N.owner === 'All' ? PEOPLE : [N.owner];
    return '<section class="card stack" style="gap:8px"><h2>Team today</h2><div class="sm mut">Watchlist comments. Target ' + num(T.target) + ' a day each. Set the target in Leads, Watchlist.</div><div class="tday-tiles">'
      + ppl.map(function (o) { var b = T.by[o] || { today: 0, last7: 0 }; return tile(o, num(b.today) + '/' + num(T.target), num(b.last7) + ' in the last 7 days', b.today >= T.target ? '' : '').replace('nm-t', 'card tile nm-t'); }).join('')
      + (N.owner === 'All' ? tile('Team today', num(T.today_total), 'Comments by all three', '').replace('nm-t', 'card tile nm-t') : '') + '</div></section>';
  }
  /* 1.9.8: what worked, by post type. Averages over posts with numbers; the best engagement first. */
  var TYPE_NAME = { text: 'Single text', link: 'Text with link', static: 'Static visual', motion: 'Motion infographic', gif: 'GIF', video: 'Video', carousel: 'Carousel' };
  var VERDICT = { hit: ['Hit', 'good'], ok: ['OK', ''], miss: ['Miss', 'warn'] };
  function workedTable(rows) {
    if (!rows.length) return '';
    var best = rows[0] && rows[0].engagement_rate != null ? rows[0].type : null;
    var h = '<h3 style="margin:8px 0 0">What worked, by post type</h3><div class="sm mut">Averages for posts with numbers. Best engagement first. Hit and Miss come from the takeaway on each post.</div>'
      + '<div class="scroll"><table class="nm-tb"><thead><tr><th>Type</th><th class="n">Posts</th><th class="n">Impressions</th><th class="n">Reactions</th><th class="n">Comments</th><th class="n">Saves</th><th class="n">Engagement</th><th class="n">Hit / Miss</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      h += '<tr' + (r.type === best ? ' style="background:var(--tint)"' : '') + '><td><b>' + esc(r.label) + '</b>' + (r.type === best ? ' ' + U.pill('Best', 'good') : '') + '</td><td class="n">' + num(r.posts) + (r.with_numbers < r.posts ? '<div class="sm mut">' + num(r.with_numbers) + ' with numbers</div>' : '') + '</td>'
        + '<td class="n">' + fmtN(r.avg_impressions) + '</td><td class="n">' + fmtN(r.avg_reactions) + '</td><td class="n">' + fmtN(r.avg_comments) + '</td><td class="n">' + fmtN(r.avg_saves) + '</td>'
        + '<td class="n">' + (r.engagement_rate == null ? '-' : r.engagement_rate + '%') + '</td><td class="n">' + num(r.hits) + ' / ' + num(r.misses) + '</td></tr>';
    });
    return h + '</tbody></table></div><h3 style="margin:12px 0 0">Every post</h3>';
  }
  function resultsSection(d) {
    var R = d.results; if (!R) return '';
    var t = R.totals, open = N.statOpen;
    var h = '<section class="card stack" style="gap:8px"><h2>Post results</h2><div class="sm mut">Numbers for live posts, typed in or read from the LinkedIn export file. Clients see their own on the client door.</div>'
      + '<div class="tday-tiles">' + [tile('Impressions', fmtN(t.impressions), 'From ' + num(t.posts) + ' post' + (t.posts === 1 ? '' : 's') + ' with numbers', ''), tile('Reactions', fmtN(t.reactions), fmtN(t.comments) + ' comments, ' + fmtN(t.reposts) + ' reposts', ''),
        tile('Engagement', t.engagement_rate == null ? 'none yet' : t.engagement_rate + '%', 'Reactions, comments, reposts per impression', ''), tile('Profile views and DMs', fmtN(t.profile_views) + ' / ' + fmtN(t.dms), 'What turns into leads', '')].map(function (x) { return x.replace('nm-t', 'card tile nm-t'); }).join('') + '</div>';
    h += workedTable(R.by_type || []);
    if (!R.posts.length) return h + '<div class="empty">No live posts yet. When a post is marked Published in Posts, it shows here for its numbers.</div></section>';
    h += '<div class="scroll"><table class="nm-tb"><thead><tr><th>Post</th><th>Whose</th><th>Type</th><th>Takeaway</th>' + KEYS.map(function (k) { return '<th class="n">' + k[1] + '</th>'; }).join('') + '<th></th></tr></thead><tbody>';
    R.posts.slice(0, 100).forEach(function (p) {
      var nb = p.numbers || {};
      h += '<tr><td style="min-width:180px"><b>' + esc(p.ref) + '</b> ' + esc(p.label) + (p.url ? ' <a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer" class="sm">open</a>' : '') + '</td><td>' + esc(p.who) + '</td><td class="sm">' + esc(TYPE_NAME[p.type] || '') + '</td><td class="sm" style="min-width:140px">' + (p.verdict ? U.pill(VERDICT[p.verdict][0], VERDICT[p.verdict][1]) + ' ' : '') + esc(p.takeaway || '') + '</td>';
      if (open === p.id) {
        h += KEYS.map(function (k) { return '<td class="n"><input id="ps_' + k[0] + '" type="number" min="0" step="1" inputmode="numeric" style="width:84px" aria-label="' + k[1] + '" value="' + (nb[k[0]] == null ? '' : esc(String(nb[k[0]]))) + '"></td>'; }).join('')
          + '<td><div class="row" style="gap:6px;flex-wrap:nowrap"><button type="button" class="btn pri sm" data-act="anstatsave" data-id="' + esc(p.id) + '">Save</button><button type="button" class="btn sm" data-act="anstat" data-id="">Cancel</button></div></td></tr>';
      } else {
        h += KEYS.map(function (k) { return '<td class="n">' + fmtN(nb[k[0]]) + '</td>'; }).join('') + '<td><div class="row" style="gap:6px;flex-wrap:nowrap"><button type="button" class="btn sm" data-act="anstat" data-id="' + esc(p.id) + '">' + (p.numbers ? 'Edit' : 'Add numbers') + '</button><button type="button" class="btn sm" data-act="anopen" data-id="' + esc(p.id) + '" title="Open the post to upload the LinkedIn file">File</button></div></td></tr>';
      }
    });
    return h + '</tbody></table></div>' + (R.posts.length > 100 ? '<div class="sm mut">Showing the newest 100.</div>' : '') + '</section>';
  }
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
  U.acts.anwho = function (el) { var p = el.getAttribute('data-id'); N.owner = p === 'All' || PEOPLE.indexOf(p) >= 0 ? p : 'All'; U.render(); };
  U.acts.anretry = function () { N.err = null; N.cache = {}; U.render(); };
})();
/* 1.9.0: the old Stats screen now lives inside Analytics. An old #stats bookmark opens Analytics. */
(function () { var U = window.U; U.screens.stats = function () { return U.screens.analytics(); }; var l0 = U.isLive; U.isLive = function (k) { return k === 'stats' || l0(k); }; })();
