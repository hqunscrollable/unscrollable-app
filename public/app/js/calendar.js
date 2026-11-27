/* Calendar (1.8.0). The team calendar. Shows our own events plus dates that already live elsewhere:
   lead next due, task due, client check-in and pilot end. Month and agenda views, owner filter, add, edit, delete. */
(function () {
  var U = window.U, S = U.S, esc = U.esc, pill = U.pill, ME = window.UNS_ME || {};
  var live0 = U.isLive; U.isLive = function (k) { return k === 'calendar' || live0(k); };
  var PEOPLE = U.OWNERS || ['Tabish', 'Ali', 'Mehak'];
  var KINDS = [['event', 'Event'], ['call', 'Call'], ['meeting', 'Meeting'], ['deadline', 'Deadline'], ['reminder', 'Reminder']];
  var ITEM_LAB = { lead: 'Lead', task: 'Task', client: 'Client', pilot: 'Pilot', post: 'Post' };
  var MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var C = { y: null, m: null, view: 'month', day: null, owner: 'All', layers: { event: 1, lead: 1, task: 1, client: 1, post: 1 }, data: null, key: null, at: 0, busy: false, err: null, form: null, saving: false };

  var css = document.createElement('style');
  css.textContent = '.cal-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.cal-bar .grow{flex:1 1 auto}'
    + '.cal-dn{font:600 12px/1 Inter,sans-serif;width:26px;height:26px;border-radius:50%;border:0;background:none;color:inherit;display:grid;place-items:center;cursor:pointer}'
    + '.cal-g .cd.today .cal-dn{background:var(--brand);color:var(--brand-fg)}.cal-g .cd.sel{outline:2px solid var(--brand);outline-offset:-2px}'
    + '.cal-more{font-size:11px;color:var(--muted);background:none;border:0;padding:0 4px;text-align:left;cursor:pointer}'
    + '.cal-ent{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line)}.cal-ent:first-child{border-top:0}'
    + '.cal-t{flex:0 0 64px;font:600 13px/1.3 Inter,sans-serif;color:var(--muted)}.cal-b{flex:1 1 auto;min-width:0}.cal-b .t{font-weight:600;overflow-wrap:anywhere}'
    + '.cal-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.cal-form .w{grid-column:1/-1}@media(max-width:620px){.cal-form{grid-template-columns:minmax(0,1fr)}}'
    + '.cal-day h3{margin:0 0 4px}.cal-lay{display:flex;gap:14px;flex-wrap:wrap;font-size:13px}.cal-lay label{display:flex;gap:6px;align-items:center}.cal-lay input[type=checkbox]{width:18px;height:18px;min-height:0;flex:0 0 18px;margin:0;padding:0}'
    + '@media(max-width:620px){.cal-g .cd{flex-direction:row;flex-wrap:wrap;align-content:flex-start;gap:3px;min-height:58px}.cal-g .cd .cal-dn{flex:0 0 100%;margin:0 auto}'
    + '.cal-g .ce{width:7px;height:7px;padding:0;border-radius:50%;font-size:0;line-height:0}.cal-more{display:none}}';
  document.head.appendChild(css);

  function api(method, path, body) {
    return fetch('/app/api' + path, { method: method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw new Error('No connection. Try again when you are back online.'); })
      .then(function (r) { if (r.status === 401) { location.replace('/app/login.html'); throw new Error('auth'); } return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); });
  }
  function today() { return (C.data && C.data.today) || (U.live && U.live.today) || new Date().toISOString().slice(0, 10); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(y, m, d) { var t = new Date(Date.UTC(y, m, d, 12)); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); }
  function addDays(d, n) { var x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function longDay(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function shortDay(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function lab(l, v) { for (var i = 0; i < l.length; i++) if (l[i][0] === v) return l[i][1]; return v || ''; }
  function opts(list, v) { return list.map(function (x) { var a = Array.isArray(x) ? x[0] : x, b = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(a) + '"' + (a === v ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join(''); }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function head(t, sub, actions) { return '<div class="head"><div><h1>' + esc(t) + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div><div class="row">' + (actions || '') + '</div></div>'; }
  function ensureMonth() { if (C.y == null) { var t = today(); C.y = +t.slice(0, 4); C.m = +t.slice(5, 7) - 1; } if (!C.day) C.day = today(); }

  /* the window we fetch: the month on screen plus a week either side, or the next 30 days for the agenda */
  function range() {
    ensureMonth();
    if (C.view === 'agenda') return { from: today(), to: addDays(today(), 30) };
    return { from: addDays(ymd(C.y, C.m, 1), -7), to: addDays(ymd(C.y, C.m + 1, 0), 7) };
  }
  function load(force) {
    var r = range(), key = r.from + '|' + r.to;
    /* Data older than a few seconds is fetched again, so a task or lead date changed on another screen shows up when you come back. */
    if (C.busy || (!force && C.key === key && Date.now() - C.at < 4000)) return;
    C.busy = true;
    api('GET', '/calendar?from=' + r.from + '&to=' + r.to).then(function (d) { C.data = d; C.key = key; C.at = Date.now(); C.err = null; C.busy = false; U.render(); })
      .catch(function (e) { C.busy = false; C.key = key; C.at = Date.now(); C.err = e.message === 'auth' ? null : e.message; U.render(); });
  }
  function refresh() { var r = range(); return api('GET', '/calendar?from=' + r.from + '&to=' + r.to).then(function (d) { C.data = d; C.key = r.from + '|' + r.to; C.at = Date.now(); C.err = null; U.render(); }); }
  function fail(e) { C.saving = false; if (e.message !== 'auth') U.toast('<b>Not saved.</b> ' + esc(e.message)); U.render(); }

  /* ---------- what is on a day ---------- */
  function mineOnly(o) { if (C.owner === 'All') return true; var who = C.owner === 'Me' ? ME.name : C.owner; return !o || o === who || o === 'Everyone'; }
  function entries(date) {
    var out = [];
    if (!C.data) return out;
    if (C.layers.event) C.data.events.forEach(function (e) { if (e.date === date && mineOnly(e.owner)) out.push({ src: 'event', e: e, time: e.start_time || '' }); });
    C.data.items.forEach(function (it) {
      var layer = it.kind === 'pilot' ? 'client' : it.kind;
      if (it.date === date && C.layers[layer] && mineOnly(it.owner)) out.push({ src: 'item', it: it, time: '' });
    });
    out.sort(function (a, b) {
      if (a.src !== b.src) return a.src === 'event' ? -1 : 1;
      if (a.time && b.time) return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
      if (a.time) return -1; if (b.time) return 1; return 0;
    });
    return out;
  }
  function chip(x, date) {
    if (x.src === 'event') {
      var e = x.e;
      return '<button type="button" class="ce" data-act="caledit" data-id="' + esc(e.id) + '" title="' + esc(e.title) + '">' + esc((e.start_time ? e.start_time + ' ' : '') + e.title) + '</button>';
    }
    var it = x.it, late = date < today();
    return '<button type="button" class="ce ' + (late ? 'warn' : 'mut') + '" data-act="calgo" data-kind="' + esc(it.kind) + '" data-ref="' + esc(it.ref) + '" title="' + esc(ITEM_LAB[it.kind] + ': ' + it.title) + '">' + esc(ITEM_LAB[it.kind] + ': ' + it.title) + '</button>';
  }

  /* ---------- month ---------- */
  function month() {
    var y = C.y, m = C.m, first = new Date(Date.UTC(y, m, 1, 12)), dow = (first.getUTCDay() + 6) % 7, dim = new Date(Date.UTC(y, m + 1, 0, 12)).getUTCDate();
    var cells = Math.ceil((dow + dim) / 7) * 7, t = today(), h = '';
    h += '<div class="cal-bar" style="justify-content:space-between;margin-bottom:12px"><h2>' + MN[m] + ' ' + y + '</h2><div class="row"><button type="button" class="btn sm" data-act="calnavm" data-d="-1" aria-label="Previous month">' + U.icon('left') + '</button><button type="button" class="btn sm" data-act="caltoday">Today</button><button type="button" class="btn sm" data-act="calnavm" data-d="1" aria-label="Next month">' + U.icon('right') + '</button></div></div>';
    h += '<div class="cal"><div class="cal-h">' + DN.map(function (d) { return '<div>' + d + '</div>'; }).join('') + '</div><div class="cal-g">';
    for (var i = 0; i < cells; i++) {
      var dn = i - dow + 1, inm = dn >= 1 && dn <= dim, iso = ymd(y, m, dn), es = entries(iso);
      var shown = es.slice(0, 3).map(function (x) { return chip(x, iso); }).join('');
      var more = es.length > 3 ? '<button type="button" class="cal-more" data-act="calday" data-date="' + iso + '">+' + (es.length - 3) + ' more</button>' : '';
      h += '<div class="cd' + (inm ? '' : ' out') + (iso === t ? ' today' : '') + (iso === C.day ? ' sel' : '') + '"><button type="button" class="cal-dn" data-act="calday" data-date="' + iso + '" aria-label="' + esc(longDay(iso)) + (es.length ? ', ' + es.length + ' item' + (es.length === 1 ? '' : 's') : '') + '">' + new Date(Date.UTC(y, m, dn, 12)).getUTCDate() + '</button>' + shown + more + '</div>';
    }
    h += '</div></div>';
    return h;
  }

  /* ---------- one day (also used by the agenda) ---------- */
  function entryRow(x, date) {
    if (x.src === 'event') {
      var e = x.e, link = '';
      if (e.lead_id && U.live) { var l = (U.live.leads || []).filter(function (z) { return z.id === e.lead_id; })[0]; if (l) link = '<div class="d">Lead: ' + esc(l.name) + '</div>'; }
      if (e.client_id && C.data) { var c = (C.data.clients || []).filter(function (z) { return z.id === e.client_id; })[0]; if (c) link += '<div class="d">Client: ' + esc(c.name) + '</div>'; }
      return '<div class="cal-ent"><div class="cal-t">' + (e.start_time ? esc(e.start_time) + (e.end_time ? '<br>' + esc(e.end_time) : '') : 'All day') + '</div><div class="cal-b"><div class="t">' + esc(e.title) + '</div><div class="d">' + esc(lab(KINDS, e.kind)) + (e.owner ? ' · ' + esc(e.owner) : '') + (e.location ? ' · ' + esc(e.location) : '') + '</div>' + link + (e.notes ? '<div class="d">' + esc(e.notes) + '</div>' : '') + '</div><button type="button" class="btn sm" data-act="caledit" data-id="' + esc(e.id) + '">Edit</button></div>';
    }
    var it = x.it, late = date < today();
    return '<div class="cal-ent"><div class="cal-t">' + esc(ITEM_LAB[it.kind]) + '</div><div class="cal-b"><div class="t">' + esc(it.title) + '</div><div class="d">' + esc(it.sub || '') + (it.owner ? (it.sub ? ' · ' : '') + esc(it.owner) : '') + (late ? ' · <span class="bad">late</span>' : '') + '</div></div><button type="button" class="btn sm" data-act="calgo" data-kind="' + esc(it.kind) + '" data-ref="' + esc(it.ref) + '">Open</button></div>';
  }
  function dayPanel() {
    var es = entries(C.day);
    return '<div class="card cal-day"><div class="cal-bar" style="justify-content:space-between"><h3>' + esc(longDay(C.day)) + '</h3><button type="button" class="btn sm pri" data-act="calnew" data-date="' + C.day + '">Add event</button></div>'
      + (es.length ? es.map(function (x) { return entryRow(x, C.day); }).join('') : '<div class="empty" style="margin-top:8px">Nothing on this day.</div>') + '</div>';
  }
  function agenda() {
    var h = '', any = false, d;
    for (var i = 0; i <= 30; i++) {
      d = addDays(today(), i); var es = entries(d);
      if (!es.length) continue; any = true;
      h += '<div class="card cal-day" style="margin-bottom:12px"><h3>' + esc(i === 0 ? 'Today, ' + shortDay(d) : i === 1 ? 'Tomorrow, ' + shortDay(d) : shortDay(d)) + '</h3>' + es.map(function (x) { return entryRow(x, d); }).join('') + '</div>';
    }
    var late = [];
    if (C.data) { for (var j = 1; j <= 35; j++) { var dd = addDays(today(), -j), ls = entries(dd).filter(function (x) { return x.src === 'item'; }); ls.forEach(function (x) { late.push([dd, x]); }); } }
    if (late.length) h = '<div class="card cal-day" style="margin-bottom:12px"><h3>Late</h3>' + late.map(function (p) { return '<div class="d" style="margin-top:8px">' + esc(shortDay(p[0])) + '</div>' + entryRow(p[1], p[0]); }).join('') + '</div>' + h;
    if (!h) return '<div class="empty">Nothing in the next 30 days. Add an event, or set due dates on leads, tasks and clients.</div>';
    return h;
  }

  /* ---------- form ---------- */
  function inputF(l, id, v, extra) { return '<label class="f">' + l + '<input id="' + id + '" value="' + esc(v == null ? '' : v) + '" ' + (extra || '') + '></label>'; }
  function formCard() {
    var f = C.form, leads = (U.live && U.live.leads) || [], cl = (C.data && C.data.clients) || [];
    return '<div class="card"><h3 style="margin-bottom:10px">' + (f.id ? 'Edit event' : 'New event') + '</h3><div class="cal-form">'
      + '<div class="w">' + inputF('Title', 'cal_title', f.title, 'maxlength="160" autocomplete="off"') + '</div>'
      + '<label class="f">Type<select id="cal_kind">' + opts(KINDS, f.kind) + '</select></label>'
      + '<label class="f">Who<select id="cal_owner">' + opts(PEOPLE.concat(['Everyone']), f.owner) + '</select></label>'
      + inputF('Date', 'cal_date', f.date, 'type="date"') + inputF('Start (optional)', 'cal_start', f.start_time, 'type="time"') + inputF('End (optional)', 'cal_end', f.end_time, 'type="time"')
      + inputF('Where', 'cal_loc', f.location, 'maxlength="160" placeholder="Zoom, office, phone"')
      + '<label class="f">Lead<select id="cal_lead"><option value="">None</option>' + leads.map(function (l) { return '<option value="' + esc(l.id) + '"' + (l.id === f.lead_id ? ' selected' : '') + '>' + esc(l.name + (l.company ? ', ' + l.company : '')) + '</option>'; }).join('') + '</select></label>'
      + '<label class="f">Client<select id="cal_client"><option value="">None</option>' + cl.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === f.client_id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>'
      + '<label class="cl-chk" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="cal_vis"' + (f.visible_to_client ? ' checked' : '') + '> Show on the client door (only with a client chosen)</label>'
      + '<div class="w"><label class="f">Notes<textarea id="cal_notes" maxlength="1000" rows="3">' + esc(f.notes || '') + '</textarea></label></div></div>'
      + '<div class="row" style="margin-top:12px"><button type="button" class="btn pri sm" data-act="calsave">' + (f.id ? 'Save changes' : 'Add event') + '</button><button type="button" class="btn sm" data-act="calcancel">Cancel</button>'
      + (f.id ? (f.confirmDel ? '<button type="button" class="btn sm" data-act="caldelete" style="margin-left:auto">Yes, delete it</button>' : '<button type="button" class="btn sm" data-act="calask" style="margin-left:auto">Delete</button>') : '') + '</div></div>';
  }

  /* ---------- screen ---------- */
  U.screens.calendar = function () {
    ensureMonth(); load(false);
    var tabs = '<div class="tabs" role="group" aria-label="View"><button type="button" data-act="calview" data-v="month" aria-pressed="' + (C.view === 'month') + '">Month</button><button type="button" data-act="calview" data-v="agenda" aria-pressed="' + (C.view === 'agenda') + '">Agenda</button></div>';
    var who = ['All', 'Me'].concat(PEOPLE).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var own = '<div class="tabs" role="group" aria-label="Whose calendar">' + who.map(function (w) { return '<button type="button" data-act="calown" data-v="' + esc(w) + '" aria-pressed="' + (C.owner === w) + '">' + (w === 'All' ? 'Everyone' : esc(w)) + '</button>'; }).join('') + '</div>';
    var lay = '<div class="cal-lay"><span class="mut">Show</span>' + [['event', 'Events'], ['lead', 'Lead dates'], ['task', 'Task dues'], ['client', 'Client dates'], ['post', 'Posts']].map(function (l) { return '<label><input type="checkbox" data-act="callayer" data-v="' + l[0] + '"' + (C.layers[l[0]] ? ' checked' : '') + '>' + l[1] + '</label>'; }).join('') + '</div>';
    var h = '<div class="stack">' + head('Calendar', 'Our events and every date that is already in Leads, Tasks and Clients.', '<button type="button" class="btn pri" data-act="calnew" data-date="' + (C.day || today()) + '">Add event</button>')
      + '<div class="cal-bar">' + tabs + own + '</div>' + lay;
    if (C.err) h += '<div class="banner warn">Could not load the calendar. ' + esc(C.err) + ' <button type="button" class="btn sm" data-act="calretry">Try again</button></div>';
    if (C.form) h += formCard();
    if (!C.data && !C.err) h += '<div class="sk" style="height:320px"></div>';
    else if (C.data) h += (C.view === 'month' ? month() + dayPanel() : agenda());
    return h + '</div>';
  };

  /* ---------- actions ---------- */
  var A = U.acts;
  function blank(date) { return { id: null, title: '', kind: 'event', date: date || today(), start_time: '', end_time: '', owner: ME.name || 'Tabish', lead_id: '', client_id: '', location: '', notes: '', visible_to_client: false }; }
  A.calnew = function (el) { C.form = blank(el.getAttribute('data-date')); U.render(); window.scrollTo(0, 0); var t = document.getElementById('cal_title'); if (t) t.focus(); };
  A.caledit = function (el) {
    var id = el.getAttribute('data-id'), e = C.data && C.data.events.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    C.form = { id: e.id, title: e.title, kind: e.kind, date: e.date, start_time: e.start_time || '', end_time: e.end_time || '', owner: e.owner || 'Everyone', lead_id: e.lead_id || '', client_id: e.client_id || '', location: e.location || '', notes: e.notes || '', visible_to_client: !!e.visible_to_client };
    U.render(); window.scrollTo(0, 0);
  };
  A.calcancel = function () { C.form = null; U.render(); };
  A.calask = function () { if (C.form) { C.form.confirmDel = true; U.render(); } };
  A.calsave = function () {
    if (C.saving || !C.form) return;
    var b = { title: val('cal_title'), kind: val('cal_kind'), date: val('cal_date'), start_time: val('cal_start'), end_time: val('cal_end'), owner: val('cal_owner'), location: val('cal_loc'), notes: val('cal_notes'), lead_id: val('cal_lead'), client_id: val('cal_client') };
    var vis = document.getElementById('cal_vis'); b.visible_to_client = !!(vis && vis.checked && b.client_id);
    var id = C.form.id; C.saving = true;
    api(id ? 'PATCH' : 'POST', id ? '/calendar/' + id : '/calendar', b)
      .then(function () { C.saving = false; if (b.date) { C.day = b.date; C.y = +b.date.slice(0, 4); C.m = +b.date.slice(5, 7) - 1; } C.form = null; return refresh(); })
      .then(function () { U.toast(id ? 'Saved.' : 'Event added.'); }).catch(fail);
  };
  A.caldelete = function () {
    if (C.saving || !C.form || !C.form.id) return; C.saving = true;
    api('DELETE', '/calendar/' + C.form.id).then(function () { C.saving = false; C.form = null; return refresh(); }).then(function () { U.toast('Deleted.'); }).catch(fail);
  };
  A.calview = function (el) { C.view = el.getAttribute('data-v'); C.key = null; U.render(); };
  A.calown = function (el) { C.owner = el.getAttribute('data-v'); U.render(); };
  A.callayer = function (el) { C.layers[el.getAttribute('data-v')] = el.checked ? 1 : 0; U.render(); };
  A.calday = function (el) { C.day = el.getAttribute('data-date'); U.render(); };
  A.calnavm = function (el) { var d = +el.getAttribute('data-d'), m = C.m + d, y = C.y; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } C.y = y; C.m = m; C.day = ymd(y, m, 1); C.key = null; U.render(); };
  A.caltoday = function () { var t = today(); C.y = +t.slice(0, 4); C.m = +t.slice(5, 7) - 1; C.day = t; C.key = null; U.render(); };
  A.calretry = function () { C.err = null; C.key = null; U.render(); };
  A.calgo = function (el) {
    var k = el.getAttribute('data-kind'), ref = el.getAttribute('data-ref');
    if (k === 'lead') { S.ui.lopen = ref; U.go('leads'); }
    else if (k === 'task') { U.go('tasks'); }
    else if (k === 'post') { U.go('posts'); }
    else { S.ui.clId = ref; U.go('clients'); }
  };
})();
