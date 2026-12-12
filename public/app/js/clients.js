/* Clients (1.7.2). Delivery only: whose move it is, next step, journey, touches, checklist, terms, tasks.
   Money (price, payments, revenue share) is not here. It goes in a Billing section later. */
(function () {
  var U = window.U, S = U.S, esc = U.esc, pill = U.pill, ME = window.UNS_ME || {};
  var live0 = U.isLive; U.isLive = function (k) { return k === 'clients' || live0(k); };
  var D = null, ERR = null, busy = false, saving = false;
  var PEOPLE = U.OWNERS || ['Tabish', 'Ali', 'Mehak'];
  var STAGES = [['onboarding', 'Onboarding'], ['pilot', 'Pilot'], ['active', 'Active'], ['review', 'Review'], ['ended', 'Ended']];
  var TERMS = [['open', 'Not sent'], ['sent', 'Sent, waiting'], ['agreed', 'Agreed']];
  var TONE = { onboarding: '', pilot: 'warn', active: 'good', review: 'warn', ended: 'mut' };
  var CHECKS = ['Terms sent', 'Terms agreed', 'Kickoff done', 'First post live', 'First review done'];

  var css = document.createElement('style');
  css.textContent = '.cl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px}'
    + '.cl-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}@media(max-width:620px){.cl-form{grid-template-columns:minmax(0,1fr)}}'
    + '.cl-form .w{grid-column:1/-1}.cl-say{font:800 18px/1.3 "Plus Jakarta Sans",Inter,sans-serif;overflow-wrap:anywhere}'
    + '.cl-ev{font-size:13px;padding:6px 0;border-top:1px solid var(--line);display:flex;gap:10px;justify-content:space-between}.cl-ev:first-child{border-top:0}'
    + '.cl-rail{display:flex;gap:6px;flex-wrap:wrap}.cl-rail span{font-size:12px;font-weight:600;padding:3px 10px;border-radius:99px;background:var(--surface-2);color:var(--muted);border:1px solid var(--line)}'
    + '.cl-rail span.on{background:var(--brand);color:var(--brand-fg);border-color:transparent}.cl-rail span.done{color:var(--fg)}'
    + '.cl-week{display:flex;gap:6px}.cl-week i{width:22px;height:22px;border-radius:6px;background:var(--surface-2);border:1px solid var(--line)}.cl-week i.on{background:var(--brand);border-color:transparent}'
    + '.cl-chk{display:flex;gap:8px;align-items:center;padding:6px 0;font-size:14px}.cl-chk input{width:18px;height:18px}'
    + '.cl-need{border-left:4px solid var(--warn)}';
  document.head.appendChild(css);

  function api(method, path, body) {
    return fetch('/app/api' + path, { method: method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw new Error('No connection. Try again when you are back online.'); })
      .then(function (r) { if (r.status === 401) { location.replace('/app/login.html'); throw new Error('auth'); } return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); });
  }
  document.addEventListener('uns-photo', function () { load(); });   /* 1.9.32: a client photo was just saved */
  function load() {
    busy = true;
    return api('GET', '/clients').then(function (d) { D = d; ERR = null; busy = false; U.render(); }).catch(function (e) { busy = false; ERR = e.message; U.render(); });
  }
  function fail(e) { saving = false; if (e.message !== 'auth') U.toast('<b>Not saved.</b> ' + esc(e.message)); U.render(); }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function lab(l, v) { for (var i = 0; i < l.length; i++) if (l[i][0] === v) return l[i][1]; return v || ''; }
  function opts(list, v) { return list.map(function (x) { var a = Array.isArray(x) ? x[0] : x, b = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(a) + '"' + (a === v ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join(''); }
  function today() { return (U.live && U.live.today) || new Date().toISOString().slice(0, 10); }
  function fmt(d) { return d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''; }
  function get(id) { return D && D.clients.filter(function (c) { return c.id === id; })[0]; }
  function tasksOf(id) { return D.tasks.filter(function (t) { return t.client_id === id && t.status !== 'done'; }); }
  function inputF(l, id, v, extra) { return '<label class="f">' + l + '<input id="' + id + '" value="' + esc(v == null ? '' : v) + '" ' + (extra || '') + '></label>'; }
  function checks(c) { try { var a = JSON.parse(c.checklist || '[]'); return CHECKS.map(function (_, i) { return a[i] ? 1 : 0; }); } catch (e) { return [0, 0, 0, 0, 0]; } }
  function privHead(h) { return h.replace('<h1>', '<h1 class="priv">').replace('<div class="sub">', '<div class="sub priv">'); }
  function head(t, sub, actions) { return '<div class="head"><div><h1>' + esc(t) + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div><div class="row">' + (actions || '') + '</div></div>'; }
  function touchDays(id) { var s = {}; D.events.forEach(function (e) { if (e.client_id === id && e.kind === 'touch' && e.day) s[e.day] = 1; }); return s; }
  function lastTouch(id) {
    var t = D.events.filter(function (e) { return e.client_id === id && e.kind === 'touch'; })[0];
    if (!t) return null;
    return Math.max(0, Math.round((Date.parse(today() + 'T12:00:00Z') - Date.parse(String(t.day || t.at).slice(0, 10) + 'T12:00:00Z')) / 864e5));
  }
  /* the one sentence: whose move, and how quiet it has been */
  function say(c) {
    var q = lastTouch(c.id), quiet = q == null ? 'No contact logged yet' : q === 0 ? 'Spoke today' : 'Last contact ' + q + ' day' + (q === 1 ? '' : 's') + ' ago';
    var who = c.ball === 'them' ? 'Waiting on them' : 'Your move, ' + c.owner;
    return who + '. ' + quiet + '.';
  }
  function needsUs(c) {
    if (c.stage === 'ended') return false;
    var q = lastTouch(c.id);
    return (c.ball === 'us' && (q == null || q >= 2)) || (c.next_checkin && c.next_checkin <= today());
  }

  /* ---------- skeleton ---------- */
  function skel() { return '<div class="cl-grid"><div class="sk" style="height:150px"></div><div class="sk" style="height:150px"></div></div>'; }

  /* ---------- list ---------- */
  function newCard() {
    var leads = ((U.live && U.live.leads) || []).filter(function (l) { return !D.clients.some(function (c) { return c.lead_id === l.id; }); });
    return '<div class="card"><h3 style="margin-bottom:8px">New client</h3><div class="stack" style="gap:10px">'
      + (leads.length ? '<label class="f">From a lead<select id="cn_lead"><option value="">Not from a lead</option>' + leads.map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.name + (l.company ? ', ' + l.company : '')) + '</option>'; }).join('') + '</select></label>' : '')
      + inputF('Name (if not from a lead)', 'cn_name', '', 'maxlength="120"')
      + '<label class="f">Owner<select id="cn_owner">' + opts(PEOPLE, ME.name) + '</select></label>'
      + inputF('Package', 'cn_pkg', '', 'maxlength="120" placeholder="Pilot, 30 days"')
      + '<div class="row"><button type="button" class="btn pri sm" data-act="clcreate">Add client</button><button type="button" class="btn sm" data-act="clnew" data-id="0">Cancel</button></div></div></div>';
  }
  function card(c) {
    var late = c.next_checkin && c.next_checkin < today();
    return '<div class="card stack' + (needsUs(c) ? ' cl-need' : '') + '" style="gap:10px"><div class="row" style="justify-content:space-between;flex-wrap:nowrap;gap:8px"><div style="min-width:0"><h2 class="priv" style="overflow-wrap:anywhere">' + esc(c.name) + '</h2><div class="mut sm">' + esc(c.company || c.package || '') + '</div></div>' + pill(lab(STAGES, c.stage), TONE[c.stage]) + '</div>'
      + '<div class="cl-say">' + esc(say(c)) + '</div>'
      + '<div class="sm"><span class="mut">Next:</span> ' + esc(c.next_step || 'Nothing set') + (c.next_checkin ? ' <span class="' + (late ? 'bad' : 'mut') + '">(' + (late ? 'late, ' : '') + fmt(c.next_checkin) + ')</span>' : '') + '</div>'
      + '<div class="row"><button type="button" class="btn pri sm" data-act="cltouch" data-id="' + esc(c.id) + '">Log a touch</button><button type="button" class="btn sm" data-act="clopen" data-id="' + esc(c.id) + '">Details</button></div></div>';
  }
  function listView() {
    var h = head('Clients', 'Whose move it is, and what happens next.', '<button type="button" class="btn pri sm" data-act="clnew" data-id="1">New client</button>');
    if (S.ui.clNew && D) h += newCard();
    if (!D) return h + (ERR ? '<div class="banner">Could not load clients. ' + esc(ERR) + '</div>' : skel());
    if (!D.clients.length) return h + '<div class="empty">No clients yet. Press New client, or pick a lead.</div>';
    var need = D.clients.filter(needsUs);
    if (need.length) h += '<div class="card cl-need"><b>Needs us today:</b> ' + need.map(function (c) { return esc(c.name); }).join(', ') + '</div>';
    return h + '<div class="cl-grid">' + D.clients.map(card).join('') + '</div>';
  }

  /* ---------- details ---------- */
  function detail(c) {
    var tasks = tasksOf(c.id), evs = D.events.filter(function (e) { return e.client_id === c.id; }).slice(0, 15), ck = checks(c);
    var si = 0; STAGES.forEach(function (s, i) { if (s[0] === c.stage) si = i; });
    var next = STAGES[si + 1];
    var days = touchDays(c.id), wk = '';
    for (var i = 6; i >= 0; i--) { var d = new Date(Date.parse(today() + 'T12:00:00Z') - i * 864e5).toISOString().slice(0, 10); wk += '<i class="' + (days[d] ? 'on' : '') + '" title="' + d + '"></i>'; }
    var h = '<div class="row"><button type="button" class="btn sm" data-act="clopen" data-id="">All clients</button></div>'
      + privHead(head(c.name, esc(c.company || ''), '<button type="button" class="btn pri sm" data-act="cltouch" data-id="' + esc(c.id) + '">Log a touch</button>'));
    h += '<div class="card stack" style="gap:12px"><div class="cl-say">' + esc(say(c)) + '</div>'
      + '<div class="row"><span class="mut sm">Ball is with</span><button type="button" class="btn sm' + (c.ball === 'us' ? ' pri' : '') + '" data-act="clball" data-id="' + esc(c.id) + '" data-v="us">Us</button><button type="button" class="btn sm' + (c.ball === 'them' ? ' pri' : '') + '" data-act="clball" data-id="' + esc(c.id) + '" data-v="them">Them</button></div>'
      + '<div class="cl-rail">' + STAGES.map(function (s, i) { return '<span class="' + (i === si ? 'on' : i < si ? 'done' : '') + '">' + s[1] + '</span>'; }).join('') + '</div>'
      + (next ? '<div class="row"><button type="button" class="btn sm" data-act="clstage" data-id="' + esc(c.id) + '" data-v="' + next[0] + '">Move to ' + next[1] + '</button></div>' : '')
      + '<div><div class="mut sm" style="margin-bottom:6px">Last 7 days of contact</div><div class="cl-week">' + wk + '</div></div></div>';
    h += signinCard(c) + doorCard(c) + itemsCard(c) + reportsCard(c) + liCard(c);
    h += '<div class="card"><h3 style="margin-bottom:6px">Checklist</h3>' + CHECKS.map(function (t, i) { return '<label class="cl-chk"><input type="checkbox" data-act="clchk" data-id="' + esc(c.id) + '" data-i="' + i + '"' + (ck[i] ? ' checked' : '') + '> ' + esc(t) + '</label>'; }).join('') + '</div>';
    h += '<div class="card"><h3 style="margin-bottom:8px">Plan and terms</h3><div class="cl-form">'
      + '<label class="f">Terms<select id="cd_terms_status">' + opts(TERMS, c.terms_status) + '</select></label>'
      + '<label class="f">Owner<select id="cd_owner">' + opts(PEOPLE, c.owner) + '</select></label>'
      + inputF('Package', 'cd_package', c.package, 'maxlength="120"')
      + inputF('Next check-in', 'cd_next_checkin', c.next_checkin, 'type="date"')
      + inputF('Pilot starts', 'cd_pilot_start', c.pilot_start, 'type="date"')
      + inputF('Pilot ends', 'cd_pilot_end', c.pilot_end, 'type="date"')
      + '<div class="w">' + inputF('Next step', 'cd_next_step', c.next_step, 'maxlength="200"') + '</div>'
      /* 1.9.32: the client's photo and headline, for the LinkedIn preview of their posts (here, in their space and on the approval link) */
      + '<div class="w cl-face"><span class="cl-ph">' + (c.avatar_v ? '<img src="/app/api/avatar/client/' + esc(c.id) + '?v=' + esc(String(c.avatar_v)) + '" alt="" width="48" height="48">' : '<span aria-hidden="true">' + esc(String(c.name || '?').charAt(0).toUpperCase()) + '</span>') + '</span>'
      + '<button type="button" class="btn sm" data-act="photo" data-kind="client" data-id="' + esc(c.id) + '">' + (c.avatar_v ? 'Change photo' : 'Add their LinkedIn photo') + '</button></div>'
      + '<div class="w">' + inputF('LinkedIn headline (shows under their name in the post preview)', 'cd_li_headline', c.li_headline, 'maxlength="220" placeholder="Copy it from their LinkedIn profile"') + '</div>'
      + '<div class="w">' + inputF('LinkedIn profile link (the Save to UNS button uses it to find their posts)', 'cd_linkedin_url', c.linkedin_url, 'type="url" maxlength="300" placeholder="https://www.linkedin.com/in/their-name/"') + '</div>'
      + '<div class="w"><label class="f">Terms in short<textarea id="cd_terms" rows="4" maxlength="2000" placeholder="What we do, for how long, what happens after the pilot. Money goes in Billing.">' + esc(c.terms || '') + '</textarea></label></div>'
      + '<div class="w"><label class="f">Notes<textarea id="cd_notes" rows="3" maxlength="2000">' + esc(c.notes || '') + '</textarea></label></div>'
      + '</div><div class="row" style="margin-top:10px"><button type="button" class="btn pri sm" data-act="clsave" data-id="' + esc(c.id) + '"' + (saving ? ' disabled' : '') + '>Save</button></div></div>';
    h += '<div class="card"><h3 style="margin-bottom:8px">Tasks</h3>'
      + (tasks.length ? '<div class="list">' + tasks.map(function (t) {
        return '<div class="item"><div class="mn"><div class="t">' + esc(t.title) + '</div><div class="d">' + esc(t.owner || '') + (t.due ? ' · ' + fmt(t.due) : '') + '</div></div></div>';
      }).join('') + '</div>' : '<div class="empty">No open tasks.</div>')
      + '<div class="cl-form" style="margin-top:10px"><div class="w">' + inputF('New task', 'ct_title', '', 'maxlength="200"') + '</div>'
      + '<label class="f">Owner<select id="ct_owner">' + opts(PEOPLE, c.owner) + '</select></label>' + inputF('Due', 'ct_due', '', 'type="date"')
      + '</div><div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="cltask" data-id="' + esc(c.id) + '">Add task</button></div></div>';
    h += '<div class="card"><h3 style="margin-bottom:8px">History</h3>' + (evs.length ? evs.map(function (e) { return '<div class="cl-ev"><span>' + esc(e.detail || e.kind) + '</span><span class="mut">' + esc(e.by || '') + ' · ' + esc(String(e.at).slice(0, 10)) + '</span></div>'; }).join('') : '<div class="empty">Nothing yet.</div>') + '</div>';
    return h;
  }

  /* 1.9.13: a client's own sign-in. They set their password with a 7 day setup link and stay signed in on their phone. */
  var SETUP = {};
  function waLink(text) { return 'https://wa.me/?text=' + encodeURIComponent(text); }
  function signinCard(c) {
    var s = c.signin, link = SETUP[c.id], first = String(c.name || '').split(' ')[0];
    var state = !s ? ['No sign-in yet', 'mut'] : !s.active ? ['Switched off', 'mut'] : s.waiting ? ['Password not set yet', 'warn'] : ['On', 'good'];
    var h = '<div class="card stack" style="gap:10px"><div class="row" style="justify-content:space-between"><h3>Client sign-in</h3>' + pill(state[0], state[1]) + '</div>'
      + '<div class="sm mut">' + esc(first) + ' signs in on the normal sign-in page and stays signed in on their phone. They see only their own space: posts waiting for their yes, their calendar where they can suggest posts, what went live, their numbers and their LinkedIn.</div>';
    if (s) h += '<div class="sm">Sign-in ID: <b>' + esc(s.login_id) + '</b>' + (s.email ? ' · ' + esc(s.email) : '') + (s.last_seen ? ' · last in ' + esc(fmt(String(s.last_seen).slice(0, 10))) : '') + '</div>';
    if (link) {
      var full = location.origin + link, msg = 'Hi ' + first + ', here is your Unscrollable sign-in. Your sign-in ID is ' + (s ? s.login_id : '') + '. Set your password here (the link works for 7 days): ' + full;
      h += '<label class="f">Setup link, shown only now. Send it to ' + esc(first) + '.<input id="su_url" readonly value="' + esc(full) + '"></label>'
        + '<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn pri sm" data-act="clsucopy">Copy link</button><a class="btn sm" href="' + esc(waLink(msg)) + '" target="_blank" rel="noopener noreferrer">Send by WhatsApp</a></div>';
    }
    if (!s) h += '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><label class="f" style="flex:1;min-width:140px">Sign-in ID<input id="su_id_' + esc(c.id) + '" maxlength="30" autocapitalize="none" placeholder="' + esc(first.toLowerCase()) + '"></label>'
      + '<label class="f" style="flex:1;min-width:160px">Email (optional, for approval links)<input id="su_em_' + esc(c.id) + '" type="email" maxlength="160"></label>'
      + '<button type="button" class="btn pri sm" data-act="clsumake" data-id="' + esc(c.id) + '">Give them a sign-in</button></div>';
    else h += '<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm' + (s.active ? '' : ' pri') + '" data-act="clsulink" data-id="' + esc(c.id) + '">' + (s.active ? 'New setup link' : 'Switch back on') + '</button>'
      + (s.active ? '<button type="button" class="btn sm" data-act="clsuoff" data-id="' + esc(c.id) + '">Switch off</button>' : '') + '</div>'
      + '<div class="sm mut">A new setup link signs them out and lets them set a new password.</div>';
    return h + '</div>';
  }

  /* Client door (1.9.0): one private link per client. The link is shown once, right after it is made; only a hash is kept. */
  var DOORURL = {};
  function doorCard(c) {
    var d = c.door, on = d && d.active, url = DOORURL[c.id];
    var h = '<div class="card stack" style="gap:10px"><div class="row" style="justify-content:space-between"><h3>Client door</h3>' + pill(on ? 'On' : d ? 'Switched off' : 'Not made yet', on ? 'good' : 'mut') + '</div>'
      + '<div class="sm mut">Their own private page: posts waiting for their yes, what is coming up, what went live and the numbers. No sign-in. Anyone with the link can open it, so send it only to them.</div>';
    if (on && d.last_opened_at) h += '<div class="sm">Opened ' + esc(String(d.opened)) + ' time' + (d.opened === 1 ? '' : 's') + ', last on ' + esc(fmt(String(d.last_opened_at).slice(0, 10))) + '.</div>';
    else if (on) h += '<div class="sm">Not opened yet.</div>';
    if (url) h += '<label class="f">Copy this link now. It is shown only once.<input id="door_url" readonly value="' + esc(url) + '"></label>';
    h += '<div class="row" style="gap:8px">' + (url ? '<button type="button" class="btn pri sm" data-act="cldoorcopy">Copy link</button>' : '')
      + '<button type="button" class="btn sm' + (url ? '' : ' pri') + '" data-act="cldoor" data-id="' + esc(c.id) + '">' + (on ? 'Make a new link' : 'Make the link') + '</button>'
      + (on ? '<button type="button" class="btn sm" data-act="cldooroff" data-id="' + esc(c.id) + '">Switch off</button>' : '') + '</div>'
      + (on && !url ? '<div class="sm mut">Lost the link? Make a new one. The old one stops working.</div>' : '') + '</div>';
    return h;
  }

  /* LinkedIn (1.9.3): the client's own LinkedIn, for posting only (Publish now comes in 1.9.4). Never for signing in. */
  var LI = null, liBusy = false;
  function liLoad() { liBusy = true; return api('GET', '/linkedin/clients').then(function (j) { LI = j.clients || {}; liBusy = false; U.render(); }).catch(function () { LI = {}; liBusy = false; }); }
  function liCard(c) {
    if (!LI && !liBusy) liLoad();
    var s = LI && LI[c.id];
    var h = '<div class="card stack" style="gap:10px"><div class="row" style="justify-content:space-between"><h3>LinkedIn</h3>' + pill(!LI ? '...' : !s ? 'Not connected' : s.state === 'expired' ? 'Ran out' : s.state === 'soon' ? 'Runs out soon' : 'Connected', s && s.state === 'ok' ? 'good' : 'mut') + '</div>'
      + '<div class="sm mut">Their own LinkedIn, used only to post approved posts for them (coming next). Never to sign in. They can also connect or disconnect it on their client door.</div>';
    if (s && U.liStatus) h += U.liStatus(s);
    h += '<div class="row" style="gap:8px"><button type="button" class="btn sm' + (s ? '' : ' pri') + '" data-act="clliconnect" data-id="' + esc(c.id) + '">' + (s ? 'Connect again' : 'Connect LinkedIn') + '</button>'
      + (s ? '<button type="button" class="btn sm" data-act="cllioff" data-id="' + esc(c.id) + '">Disconnect</button>' : '') + '</div>'
      + (s ? '' : '<div class="sm mut">Connect only with them present: the LinkedIn sign-in that opens must be theirs.</div>') + '</div>';
    return h;
  }

  U.screens.clients = function () {
    if (!D && !busy && !ERR) load();
    var c = S.ui.clId && D && get(S.ui.clId);
    return '<div class="stack">' + (c ? detail(c) : listView()) + '</div>';
  };

  var A = U.acts;
  function patch(id, b, msg) {
    return api('PATCH', '/clients/' + id, b).then(load).then(function () { if (msg) U.toast(msg); }).catch(fail);
  }
  A.clnew = function (el) { S.ui.clNew = el.getAttribute('data-id') === '1'; U.render(); };
  A.clopen = function (el) { S.ui.clId = el.getAttribute('data-id') || null; U.render(); window.scrollTo(0, 0); };
  A.clcreate = function () {
    var lead = val('cn_lead'), body = lead ? { lead_id: lead, owner: val('cn_owner'), package: val('cn_pkg') } : { name: val('cn_name'), owner: val('cn_owner'), package: val('cn_pkg') };
    api('POST', '/clients', body).then(function (r) { S.ui.clNew = false; S.ui.clId = r.id; return load(); }).then(function () { U.toast('Client added.'); }).catch(fail);
  };
  A.cltouch = function (el) {
    api('POST', '/clients/' + el.getAttribute('data-id') + '/touch', {}).then(load).then(function () { U.toast('Logged. Ball is with them.'); }).catch(fail);
  };
  A.clsumake = function (el) {
    var id = el.getAttribute('data-id'), li = document.getElementById('su_id_' + id), em = document.getElementById('su_em_' + id);
    api('POST', '/clients/' + id + '/signin', { login_id: li ? li.value : '', email: em ? em.value : '' }).then(function (r) { SETUP[id] = r.path; return load(); }).then(function () { U.toast('Sign-in made. Send them the setup link.'); }).catch(fail);
  };
  A.clsulink = function (el) {
    var id = el.getAttribute('data-id');
    if (!confirm('Make a new setup link? They are signed out and set a new password with it.')) return;
    api('POST', '/clients/' + id + '/signin/link', {}).then(function (r) { SETUP[id] = r.path; return load(); }).then(function () { U.toast('New setup link made. Send it to them.'); }).catch(fail);
  };
  A.clsuoff = function (el) {
    var id = el.getAttribute('data-id');
    if (!confirm('Switch this sign-in off? They are signed out at once.')) return;
    api('POST', '/clients/' + id + '/signin/off', {}).then(function () { delete SETUP[id]; return load(); }).then(function () { U.toast('Sign-in switched off.'); }).catch(fail);
  };
  A.clsucopy = function () { var i = document.getElementById('su_url'); if (!i) return; i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { U.toast('Copied.'); }, function () { document.execCommand('copy'); U.toast('Copied.'); }); };
  A.cldoor = function (el) {
    var id = el.getAttribute('data-id'), c = get(id);
    if (c && c.door && c.door.active && !confirm('Make a new link? The old link stops working at once.')) return;
    api('POST', '/clients/' + id + '/door', {}).then(function (r) { DOORURL[id] = r.url; return load(); }).then(function () { U.toast('Link made. Copy it and send it to them.'); }).catch(fail);
  };
  A.cldooroff = function (el) {
    var id = el.getAttribute('data-id');
    if (!confirm('Switch the client door off? The link stops working at once.')) return;
    api('DELETE', '/clients/' + id + '/door').then(function () { delete DOORURL[id]; return load(); }).then(function () { U.toast('Door switched off.'); }).catch(fail);
  };
  A.clliconnect = function (el) {
    U.liGo('/linkedin/clients/' + el.getAttribute('data-id') + '/connect').catch(fail);
  };
  A.cllioff = function (el) {
    if (!confirm('Disconnect their LinkedIn? We delete the stored key at once and ask LinkedIn to cancel it.')) return;
    api('DELETE', '/linkedin/clients/' + el.getAttribute('data-id')).then(liLoad).then(function () { U.toast('LinkedIn disconnected.'); }).catch(fail);
  };
  A.cldoorcopy = function () {
    var i = document.getElementById('door_url'); if (!i) return;
    (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { U.toast('Copied.'); }).catch(function () { i.select(); U.toast('Press Ctrl+C to copy.'); });
  };
  /* 1.9.24: Reports. PDF reports for this client, shown on their client door, newest first. Read only for them.
     Every title, period and name goes through esc(). The PDF is sent as it is; the server checks it really is a PDF. */
  var REP = {}, repBusy = false, upBusy = false;
  function repLoad(cid) {
    if (repBusy) return; repBusy = true;
    api('GET', '/clients/' + cid + '/reports').then(function (j) { REP[cid] = j.reports || []; repBusy = false; U.render(); }).catch(function () { REP[cid] = []; repBusy = false; });
  }
  function repDay(iso) { try { return iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''; } catch (e) { return ''; } }   /* the local day, not the UTC one */
  function repSize(n) { return !n ? '' : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  function reportsCard(c) {
    var list = REP[c.id], first = String(c.name || '').split(' ')[0];
    if (!list) repLoad(c.id);
    var h = '<div class="card stack" style="gap:10px"><div class="row" style="justify-content:space-between"><h3>Reports</h3>' + pill(!list ? '...' : list.length ? list.length + ' shared' : 'None yet', list && list.length ? 'good' : 'mut') + '</div>'
      + '<div class="sm mut">PDF reports for this client. They open or save them on their client door, newest first. They cannot change or delete them.</div>';
    if (list && list.length) h += '<div class="list">' + list.map(function (r) {
      var seen = r.opened ? 'Opened ' + r.opened + ' time' + (r.opened === 1 ? '' : 's') + ', last on ' + repDay(r.last_opened_at) : 'Not opened yet';
      return '<div class="item" style="flex-wrap:wrap;gap:8px"><div class="mn" style="min-width:200px"><div class="t" style="overflow-wrap:anywhere">' + esc(r.title) + (r.is_new ? ' ' + pill('New', 'warn') : '') + '</div>'
        + '<div class="d">' + (r.period ? esc(r.period) + ' · ' : '') + 'Added ' + esc(repDay(r.file_at)) + ' · ' + esc(repSize(r.size)) + ' · ' + esc(seen) + '</div></div>'
        + '<div class="row" style="gap:6px;flex-wrap:wrap">'
        + '<button type="button" class="btn sm" data-act="clrepopen" data-id="' + esc(c.id) + '" data-r="' + esc(r.id) + '">Open</button>'
        + '<button type="button" class="btn sm" data-act="clrepname" data-id="' + esc(c.id) + '" data-r="' + esc(r.id) + '">Rename</button>'
        + '<button type="button" class="btn sm" data-act="clrepnew" data-id="' + esc(c.id) + '" data-r="' + esc(r.id) + '" data-v="' + (r.is_new ? '0' : '1') + '">' + (r.is_new ? 'Not new' : 'Mark new') + '</button>'
        + '<button type="button" class="btn sm" data-act="clreprep" data-id="' + esc(c.id) + '" data-r="' + esc(r.id) + '">Replace PDF</button>'
        + '<button type="button" class="btn sm" data-act="clrepdel" data-id="' + esc(c.id) + '" data-r="' + esc(r.id) + '">Delete</button></div></div>';
    }).join('') + '</div>';
    h += '<div class="cl-form"><label class="f">Title<input id="rp_title_' + esc(c.id) + '" maxlength="120" placeholder="LinkedIn report"></label>'
      + '<label class="f">Period (optional)<input id="rp_period_' + esc(c.id) + '" maxlength="60" placeholder="5 Sep to 3 Dec 2026"></label>'
      + '<label class="f w">PDF, up to 15 MB<input id="rp_file_' + esc(c.id) + '" type="file" accept="application/pdf,.pdf"></label>'
      + '<label class="cl-chk w"><input type="checkbox" id="rp_new_' + esc(c.id) + '" checked> Show it as new on their door until they open it</label></div>'
      + '<div class="row"><button type="button" class="btn pri sm" data-act="clrepup" data-id="' + esc(c.id) + '"' + (upBusy ? ' disabled' : '') + '>' + (upBusy ? 'Uploading...' : 'Upload report') + '</button></div>';
    return h + '</div>';
  }
  function repSend(method, path, file, meta) {
    var h = { 'x-uns': '1', 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(file.name || 'report.pdf') };
    if (meta.title != null) h['x-report-title'] = encodeURIComponent(meta.title);
    if (meta.period != null) h['x-report-period'] = encodeURIComponent(meta.period);
    if (meta.isNew) h['x-report-new'] = '1';
    return fetch('/app/api' + path, { method: method, credentials: 'same-origin', headers: h, body: file })
      .catch(function () { throw new Error('No connection. Try again when you are back online.'); })
      .then(function (r) { if (r.status === 401) { location.replace('/app/login.html'); throw new Error('auth'); } return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); });
  }
  function repCheck(file) {
    if (!file) return 'Pick a PDF first.';
    if (file.size > 15 * 1024 * 1024) return 'Reports can be up to 15 MB.';
    return '';
  }
  A.clrepup = function (el) {
    var cid = el.getAttribute('data-id'), f = document.getElementById('rp_file_' + cid), file = f && f.files && f.files[0];
    var title = val('rp_title_' + cid), nw = document.getElementById('rp_new_' + cid);
    if (!title) { U.toast('Give the report a title.'); return; }
    var why = repCheck(file); if (why) { U.toast(why); return; }
    if (upBusy) return; upBusy = true; U.render();
    repSend('POST', '/clients/' + cid + '/reports', file, { title: title, period: val('rp_period_' + cid), isNew: !nw || nw.checked })
      .then(function () { upBusy = false; delete REP[cid]; repLoad(cid); U.toast('Report uploaded. It is on their door now.'); })
      .catch(function (e) { upBusy = false; fail(e); });
  };
  A.clrepopen = function (el) {
    var w = null; try { w = window.open('', '_blank'); if (w) w.opener = null; } catch (e) { w = null; }
    fetch('/app/api/clients/' + el.getAttribute('data-id') + '/reports/' + el.getAttribute('data-r') + '/file', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('This report could not be opened.'); return r.blob(); })
      .then(function (b) { var url = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })); if (w) w.location.href = url; else window.location.href = url; setTimeout(function () { URL.revokeObjectURL(url); }, 120000); })
      .catch(function (e) { if (w) { try { w.close(); } catch (x) { /* gone */ } } fail(e); });
  };
  function repFind(cid, rid) { return (REP[cid] || []).filter(function (r) { return r.id === rid; })[0]; }
  A.clrepname = function (el) {
    var cid = el.getAttribute('data-id'), rid = el.getAttribute('data-r'), r = repFind(cid, rid); if (!r) return;
    var t = prompt('Report title', r.title); if (t == null) return;
    var p = prompt('Period (optional), for example 5 Sep to 3 Dec 2026', r.period || ''); if (p == null) return;
    api('PATCH', '/clients/' + cid + '/reports/' + rid, { title: t, period: p }).then(function () { delete REP[cid]; repLoad(cid); U.toast('Renamed.'); }).catch(fail);
  };
  A.clrepnew = function (el) {
    var cid = el.getAttribute('data-id');
    api('PATCH', '/clients/' + cid + '/reports/' + el.getAttribute('data-r'), { is_new: el.getAttribute('data-v') === '1' }).then(function () { delete REP[cid]; repLoad(cid); }).catch(fail);
  };
  A.clreprep = function (el) {
    var cid = el.getAttribute('data-id'), rid = el.getAttribute('data-r');
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/pdf,.pdf';
    inp.addEventListener('change', function () {
      var file = inp.files && inp.files[0], why = repCheck(file); if (why) { U.toast(why); return; }
      if (!confirm('Replace the PDF? The title stays. The client sees the new file at once.')) return;
      repSend('PUT', '/clients/' + cid + '/reports/' + rid + '/file', file, {}).then(function () { delete REP[cid]; repLoad(cid); U.toast('PDF replaced.'); }).catch(fail);
    });
    inp.click();
  };
  A.clrepdel = function (el) {
    var cid = el.getAttribute('data-id'), rid = el.getAttribute('data-r'), r = repFind(cid, rid);
    if (!confirm('Delete "' + (r ? r.title : 'this report') + '"? It goes from their door at once and cannot be brought back.')) return;
    api('DELETE', '/clients/' + cid + '/reports/' + rid).then(function () { delete REP[cid]; repLoad(cid); U.toast('Report deleted.'); }).catch(fail);
  };
  A.clball = function (el) { patch(el.getAttribute('data-id'), { ball: el.getAttribute('data-v') }); };
  A.clstage = function (el) { patch(el.getAttribute('data-id'), { stage: el.getAttribute('data-v') }, 'Moved.'); };
  A.clchk = function (el) {
    var c = get(el.getAttribute('data-id')); if (!c) return;
    var ck = checks(c); ck[+el.getAttribute('data-i')] = el.checked ? 1 : 0;
    patch(c.id, { checklist: ck });
  };
  A.clsave = function (el) {
    if (saving) return; saving = true;
    var b = {}; ['terms_status', 'owner', 'package', 'pilot_start', 'pilot_end', 'next_step', 'next_checkin', 'terms', 'notes', 'linkedin_url', 'li_headline'].forEach(function (k) { b[k] = val('cd_' + k); });
    api('PATCH', '/clients/' + el.getAttribute('data-id'), b)
      .then(function () { saving = false; return load(); }).then(function () { U.toast('Saved.'); })
      .catch(function (e) { if (e.message === 'Nothing to change.') { saving = false; U.toast('Nothing changed.'); U.render(); } else fail(e); });
  };
  A.cltask = function (el) {
    var t = val('ct_title'); if (!t) { U.toast('Write the task first.'); return; }
    api('POST', '/tasks', { title: t, owner: val('ct_owner'), due: val('ct_due') || null, area: 'Clients', client_id: el.getAttribute('data-id') })
      .then(load).then(function () { U.toast('Task added.'); }).catch(fail);
  };
  /* 1.9.28: Approvals. Things that are not posts (an About text, an email signature, emails) for the client's yes on their door.
     They approve the whole item or ask for changes, and can comment on one part. Approved items are locked: saving a change sends a new version.
     Every title, label, text and comment goes through esc(). Files are checked by the server (PNG, JPG, GIF, WebP or PDF, up to 10 MB). */
  var ITM = {}, itBusy = {}, ITOPEN = {}, ITFULL = {}, ED = {}, itNew = {}, itSaving = false, SHARE = {}, NEWFILE = {};
  var IT_STATE = { draft: ['Draft, only us', 'mut'], pending: ['Waiting on the client', 'warn'], changes: ['Changes asked', 'bad'], approved: ['Approved, locked', 'good'] };
  function itLoad(cid) {
    if (itBusy[cid]) return; itBusy[cid] = true;
    api('GET', '/clients/' + cid + '/items').then(function (j) { ITM[cid] = j.items || []; itBusy[cid] = false; U.render(); }).catch(function () { ITM[cid] = []; itBusy[cid] = false; });
  }
  function itOpenLoad(cid, iid) {
    return api('GET', '/clients/' + cid + '/items/' + iid).then(function (x) {
      ITFULL[iid] = x;
      if (x.status !== 'draft') api('GET', '/clients/' + cid + '/items/' + iid + '/share').then(function (j) { SHARE[iid] = j; U.render(); }).catch(function () { delete SHARE[iid]; }); else delete SHARE[iid];
      ED[iid] = { title: x.title, parts: x.parts.map(function (p) { var f = (x.files || []).filter(function (y) { return y.id === p.file_id; })[0]; return { label: p.label, text: p.text, file_id: p.file_id, file_name: f ? f.name : '' }; }) };
      U.render();
    });
  }
  function itSync(iid) {   /* what is typed goes into the model before the card is drawn again */
    var e = ED[iid]; if (!e) return;
    var t = document.getElementById('it_t_' + iid); if (t) e.title = t.value;
    e.parts.forEach(function (p, n) { var l = document.getElementById('it_l_' + iid + '_' + n), x = document.getElementById('it_x_' + iid + '_' + n); if (l) p.label = l.value; if (x) p.text = x.value; });
  }
  function partsOut(e) { return e.parts.map(function (p) { return { label: p.label, text: p.text, file_id: p.file_id || null }; }); }
  function itEditor(cid, iid) {
    var e = ED[iid], it = ITFULL[iid]; if (!e || !it) return '<div class="sm mut">Loading...</div>';
    var h = '<div class="stack" style="gap:10px;border-top:1px solid var(--line);padding-top:10px;margin-top:6px">';
    if (it.status === 'changes' && it.change_note) h += '<div class="cl-need card" style="padding:10px"><b>They asked for changes:</b> ' + esc(it.change_note) + '</div>';
    h += '<label class="f">Title<input id="it_t_' + esc(iid) + '" maxlength="120" value="' + esc(e.title) + '"></label>';
    e.parts.forEach(function (p, n) {
      h += '<div class="card stack" style="gap:8px;padding:10px"><div class="row" style="justify-content:space-between"><b class="sm">Part ' + (n + 1) + '</b>'
        + (e.parts.length > 1 ? '<button type="button" class="btn sm" data-act="itpartdel" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '" data-n="' + n + '">Remove part</button>' : '') + '</div>'
        + '<label class="f">Label<input id="it_l_' + esc(iid) + '_' + n + '" maxlength="60" placeholder="Email 1" value="' + esc(p.label) + '"></label>'
        + '<label class="f">Text<textarea id="it_x_' + esc(iid) + '_' + n + '" rows="5" maxlength="10000" placeholder="The words, as they should read">' + esc(p.text) + '</textarea></label>'
        + '<div class="row" style="gap:6px;flex-wrap:wrap"><span class="sm mut">' + (p.file_id ? 'File: ' + esc(p.file_name || 'attached') : 'No file') + '</span>'
        + '<button type="button" class="btn sm" data-act="itfilepick" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '" data-n="' + n + '">' + (p.file_id ? 'Change file' : 'Add image or PDF') + '</button>'
        + (p.file_id ? '<button type="button" class="btn sm" data-act="itfileopen" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '" data-f="' + esc(p.file_id) + '">Open</button><button type="button" class="btn sm" data-act="itfiledrop" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '" data-n="' + n + '">Remove file</button>' : '')
        + '</div></div>';
    });
    h += '<input type="file" id="it_file" accept="image/png,image/jpeg,image/gif,image/webp,application/pdf" hidden>';
    var locked = it.status !== 'draft';
    h += '<div class="row" style="gap:6px;flex-wrap:wrap">'
      + (e.parts.length < 12 ? '<button type="button" class="btn sm" data-act="itpartadd" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '">Add a part</button>' : '')
      + '<button type="button" class="btn sm pri" data-act="itsave" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '"' + (itSaving ? ' disabled' : '') + '>' + (locked ? 'Save as version ' + (it.version + 1) + ' and send' : 'Save draft') + '</button>'
      + (it.status === 'draft' ? '<button type="button" class="btn sm pri" data-act="itsend" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '">Send to the client</button>' : '')
      + '<button type="button" class="btn sm" data-act="itdel" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '">Delete</button></div>';
    if (locked) h += '<div class="sm mut">' + (it.status === 'approved' ? 'Approved and locked. Saving a change makes a new version that goes back to the client for their yes.' : 'The client can see this now. Saving a change makes a new version.') + '</div>';
    var sh = SHARE[iid];   /* 1.9.33: tell the client it is ready, by WhatsApp, a copy or an email */
    if (it.status !== 'draft' && sh && typeof sh.whatsapp === 'string' && sh.whatsapp.indexOf('https://wa.me/?text=') === 0) h += '<div class="cl-form" style="display:block"><b class="sm">Tell the client it is ready</b>'
      + '<textarea id="it_msg_' + esc(iid) + '" readonly rows="3" style="width:100%;margin:6px 0">' + esc(sh.text) + '</textarea>'
      + '<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn pri sm" data-act="itmsgcopy" data-i="' + esc(iid) + '">Copy message</button>'
      + '<a class="btn sm" href="' + esc(sh.whatsapp) + '" target="_blank" rel="noopener noreferrer">Send by WhatsApp</a>'
      + (sh.can_email ? '<button type="button" class="btn sm" data-act="itmail" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '">Send by email</button>' : '<span class="sm mut">No email on file for them, so no email button.</span>') + '</div></div>';
    var vs = it.versions || [];
    if (vs.length) h += '<div class="sm mut">Versions sent: ' + vs.map(function (v) { return esc('v' + v.version + ' (' + repDay(v.at) + (it.approved_version === v.version ? ', approved' : '') + ')'); }).join(', ') + '</div>';
    var cms = it.comments || [];
    h += '<div><b class="sm">Comments' + (cms.length ? ' (' + cms.length + ')' : '') + '</b>' + (cms.length ? '' : '<div class="sm mut">No comments yet.</div>');
    cms.forEach(function (c) {
      var pl = c.part == null ? '' : (it.parts[c.part] ? it.parts[c.part].label : 'Part ' + (c.part + 1));
      h += '<div class="item" style="display:block"><div class="d">' + esc((c.side === 'us' ? c.by_name + ' (us)' : c.by_name) + ' · version ' + c.version + ' · ' + repDay(c.created_at) + (pl ? ' · on ' + pl : '')) + '</div><div class="t" style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(c.text) + '</div></div>';
    });
    h += '<div class="row" style="gap:6px;margin-top:6px"><input id="it_c_' + esc(iid) + '" maxlength="1000" placeholder="Reply to the client" style="flex:1"><button type="button" class="btn sm" data-act="itcomment" data-id="' + esc(cid) + '" data-i="' + esc(iid) + '">Send</button></div></div>';
    return h + '</div>';
  }
  function itemsCard(c) {
    var list = ITM[c.id];
    if (!list) itLoad(c.id);
    if (ITOPEN[c.id]) itSync(ITOPEN[c.id]);   /* keep what is typed when the screen is drawn again */
    var wait = (list || []).filter(function (x) { return x.status === 'pending'; }).length;
    var h = '<div class="card stack" style="gap:10px"><div class="row" style="justify-content:space-between"><h3>Approvals</h3>' + pill(!list ? '...' : wait ? wait + ' waiting' : list.length ? list.length + ' items' : 'None yet', wait ? 'warn' : list && list.length ? 'good' : 'mut') + '</div>'
      + '<div class="sm mut">Things that are not posts, like an About text, an email signature or emails. The client sees them on their door, approves each one as a whole or asks for changes, and can comment on one part. You and the person who added it get an email when they answer.</div>';
    if (list && list.length) h += '<div class="list">' + list.map(function (x) {
      var st = IT_STATE[x.status] || [x.status, 'mut'], open = ITOPEN[c.id] === x.id;
      return '<div class="item" style="display:block"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><div class="mn" style="min-width:200px"><div class="t" style="overflow-wrap:anywhere">' + esc(x.title) + ' ' + pill(st[0], st[1]) + '</div>'
        + '<div class="d">' + esc('Version ' + x.version + ' · ' + x.parts.length + (x.parts.length === 1 ? ' part' : ' parts') + ' · added by ' + (x.created_by || 'us') + (x.comments ? ' · ' + x.comments + (x.comments === 1 ? ' comment' : ' comments') : '')) + '</div></div>'
        + '<button type="button" class="btn sm" data-act="itopen" data-id="' + esc(c.id) + '" data-i="' + esc(x.id) + '">' + (open ? 'Close' : 'Open') + '</button></div>'
        + (open ? itEditor(c.id, x.id) : '') + '</div>';
    }).join('') + '</div>';
    if (itNew[c.id]) h += '<div class="cl-form"><label class="f">Title<input id="itn_t_' + esc(c.id) + '" maxlength="120" placeholder="LinkedIn About text"></label>'
      + '<label class="f">First part label<input id="itn_l_' + esc(c.id) + '" maxlength="60" placeholder="About"></label>'
      + '<label class="f" style="grid-column:1/-1">Text<textarea id="itn_x_' + esc(c.id) + '" rows="4" maxlength="10000" placeholder="The words. Add a file here, and more parts after."></textarea></label>'
      + '<div class="row" style="grid-column:1/-1;gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-act="itnewfile" data-id="' + esc(c.id) + '">Add image or PDF</button><span class="sm mut" id="itn_fn_' + esc(c.id) + '">' + (NEWFILE[c.id] ? esc(NEWFILE[c.id].name) : 'No file') + '</span>' + (NEWFILE[c.id] ? '<button type="button" class="btn sm" data-act="itnewfiledrop" data-id="' + esc(c.id) + '">Remove file</button>' : '') + '</div>'
      + '<input type="file" id="itn_file" accept="image/png,image/jpeg,image/gif,image/webp,application/pdf" hidden>'
      + '<div class="row"><button type="button" class="btn pri sm" data-act="itcreate" data-id="' + esc(c.id) + '">Add as a draft</button><button type="button" class="btn sm" data-act="itnew" data-id="' + esc(c.id) + '">Cancel</button></div></div>';
    else h += '<div class="row"><button type="button" class="btn sm" data-act="itnew" data-id="' + esc(c.id) + '">Add something for approval</button></div>';
    return h + '</div>';
  }
  function itRefresh(cid, iid) { delete ITM[cid]; itLoad(cid); return iid ? itOpenLoad(cid, iid) : Promise.resolve(); }
  A.itnew = function (el) { var cid = el.getAttribute('data-id'); itNew[cid] = !itNew[cid]; U.render(); };
  var itnPick = null;
  A.itnewfile = function (el) { itnPick = el.getAttribute('data-id'); var i = document.getElementById('itn_file'); if (i) i.click(); };
  A.itnewfiledrop = function (el) { delete NEWFILE[el.getAttribute('data-id')]; U.render(); };
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || t.id !== 'itn_file' || !t.files || !t.files[0] || !itnPick) return;
    var file = t.files[0], cid = itnPick; t.value = '';
    if (file.size > 10 * 1024 * 1024) { U.toast('Files can be up to 10 MB.'); return; }
    NEWFILE[cid] = file;
    var sp = document.getElementById('itn_fn_' + cid); if (sp) sp.textContent = file.name;   /* no redraw, so what is typed stays */
  });
  function itUpload(cid, iid, file) {
    return fetch('/app/api/clients/' + cid + '/items/' + iid + '/files', { method: 'POST', credentials: 'same-origin', headers: { 'x-uns': '1', 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name || 'file') }, body: file })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Upload failed'); return j; }); });
  }
  A.itmsgcopy = function (el) { var i = document.getElementById('it_msg_' + el.getAttribute('data-i')); if (!i) return; i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { U.toast('Copied.'); }, function () { document.execCommand('copy'); U.toast('Copied.'); }); };
  A.itmail = function (el) {
    var cid = el.getAttribute('data-id'), iid = el.getAttribute('data-i');
    api('POST', '/clients/' + cid + '/items/' + iid + '/email', {}).then(function () { U.toast('Email sent.'); }).catch(fail);
  };
  A.itcreate = function (el) {
    var cid = el.getAttribute('data-id'), t = val('itn_t_' + cid), x = val('itn_x_' + cid);
    if (!t) { U.toast('Give it a title.'); return; }
    if (!x) { U.toast('Write the text first. You can add a file after.'); return; }
    var label = val('itn_l_' + cid), file = NEWFILE[cid];
    api('POST', '/clients/' + cid + '/items', { title: t, parts: [{ label: label, text: x }] })
      .then(function (it) {
        if (!file) return it;
        return itUpload(cid, it.id, file).then(function (f) { return api('PUT', '/clients/' + cid + '/items/' + it.id, { version: it.version, title: it.title, parts: [{ label: it.parts[0].label, text: x, file_id: f.id }] }); });
      })
      .then(function (it) { itNew[cid] = false; delete NEWFILE[cid]; ITOPEN[cid] = it.id; return itRefresh(cid, it.id); }).then(function () { U.toast('Added as a draft. Send it when it is ready.'); }).catch(fail);
  };
  A.itopen = function (el) {
    var cid = el.getAttribute('data-id'), iid = el.getAttribute('data-i');
    if (ITOPEN[cid] === iid) { ITOPEN[cid] = null; U.render(); return; }
    ITOPEN[cid] = iid; U.render(); itOpenLoad(cid, iid).catch(fail);
  };
  A.itpartadd = function (el) { var iid = el.getAttribute('data-i'); itSync(iid); ED[iid].parts.push({ label: '', text: '', file_id: null, file_name: '' }); U.render(); };
  A.itpartdel = function (el) { var iid = el.getAttribute('data-i'); itSync(iid); ED[iid].parts.splice(+el.getAttribute('data-n'), 1); U.render(); };
  A.itfiledrop = function (el) { var iid = el.getAttribute('data-i'), p = ED[iid].parts[+el.getAttribute('data-n')]; itSync(iid); p.file_id = null; p.file_name = ''; U.render(); };
  var itPick = null;
  A.itfilepick = function (el) { itSync(el.getAttribute('data-i')); itPick = { cid: el.getAttribute('data-id'), iid: el.getAttribute('data-i'), n: +el.getAttribute('data-n') }; var i = document.getElementById('it_file'); if (i) i.click(); };
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || t.id !== 'it_file' || !t.files || !t.files[0] || !itPick) return;
    var file = t.files[0], at = itPick; t.value = '';
    if (file.size > 10 * 1024 * 1024) { U.toast('Files can be up to 10 MB.'); return; }
    U.toast('Uploading...');
    fetch('/app/api/clients/' + at.cid + '/items/' + at.iid + '/files', { method: 'POST', credentials: 'same-origin', headers: { 'x-uns': '1', 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name || 'file') }, body: file })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Upload failed'); return j; }); })
      .then(function (f) { var p = ED[at.iid] && ED[at.iid].parts[at.n]; if (p) { p.file_id = f.id; p.file_name = f.name; } U.render(); U.toast('File added. Save to keep it.'); })
      .catch(fail);
  });
  A.itfileopen = function (el) {
    var w = window.open('', '_blank'); if (w) w.opener = null;
    fetch('/app/api/clients/' + el.getAttribute('data-id') + '/items/' + el.getAttribute('data-i') + '/files/' + el.getAttribute('data-f'), { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('This file could not be opened.'); return r.blob(); })
      .then(function (b) { var u = URL.createObjectURL(b); if (w) w.location.href = u; setTimeout(function () { URL.revokeObjectURL(u); }, 120000); })
      .catch(function (e) { if (w) w.close(); fail(e); });
  };
  A.itsave = function (el) {
    var cid = el.getAttribute('data-id'), iid = el.getAttribute('data-i'), it = ITFULL[iid]; if (!it || itSaving) return;
    itSync(iid);
    if (it.status !== 'draft' && !confirm('This sends version ' + (it.version + 1) + ' to the client for their yes' + (it.status === 'approved' ? ', in place of the approved one' : '') + '. Go ahead?')) return;
    itSaving = true;
    api('PUT', '/clients/' + cid + '/items/' + iid, { version: it.version, title: ED[iid].title, parts: partsOut(ED[iid]) })
      .then(function (x) { itSaving = false; U.toast(x.status === 'draft' ? 'Draft saved.' : 'Version ' + x.version + ' sent to the client.'); return itRefresh(cid, iid); }).catch(function (e) { itSaving = false; fail(e); });
  };
  A.itsend = function (el) {
    var cid = el.getAttribute('data-id'), iid = el.getAttribute('data-i'), it = ITFULL[iid]; if (!it) return;
    itSync(iid);
    var e = ED[iid], same = e.title === it.title && JSON.stringify(partsOut(e)) === JSON.stringify(it.parts);
    if (!same) { U.toast('Save the draft first, then send it.'); return; }
    api('POST', '/clients/' + cid + '/items/' + iid + '/send', { version: it.version }).then(function () { U.toast('Sent. It is on their page now. Tell them it is ready below.'); return itRefresh(cid, iid); }).catch(fail);
  };
  A.itcomment = function (el) {
    var cid = el.getAttribute('data-id'), iid = el.getAttribute('data-i'), t = val('it_c_' + iid);
    if (!t) { U.toast('Write the reply first.'); return; }
    itSync(iid);
    api('POST', '/clients/' + cid + '/items/' + iid + '/comments', { text: t }).then(function () { return itRefresh(cid, iid); }).then(function () { U.toast('Reply sent.'); }).catch(fail);
  };
  A.itdel = function (el) {
    var cid = el.getAttribute('data-id'), iid = el.getAttribute('data-i'), it = ITFULL[iid];
    if (!confirm('Delete "' + (it ? it.title : 'this item') + '"? It goes from their door at once, with its files and comments, and cannot be brought back.')) return;
    api('DELETE', '/clients/' + cid + '/items/' + iid).then(function () { ITOPEN[cid] = null; delete ITFULL[iid]; delete ED[iid]; return itRefresh(cid); }).then(function () { U.toast('Deleted.'); }).catch(fail);
  };
  /* end 1.9.28 */
})();
