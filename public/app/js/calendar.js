/* Calendar (1.8.0, posts calendar since 1.9.7). Everyone's posts, live and planned, plus our events.
   Tap a day to log a post that is already on LinkedIn or schedule a new one, as many as you like on one day. Month and agenda views, owner filter. */
(function () {
  var U = window.U, S = U.S, esc = U.esc, pill = U.pill, ME = window.UNS_ME || {};
  var live0 = U.isLive; U.isLive = function (k) { return k === 'calendar' || live0(k); };
  var PEOPLE = U.OWNERS || ['Tabish', 'Ali', 'Mehak'];
  var KINDS = [['event', 'Event'], ['call', 'Call'], ['meeting', 'Meeting'], ['deadline', 'Deadline'], ['reminder', 'Reminder']];
  var ITEM_LAB = { lead: 'Lead', task: 'Task', client: 'Client', pilot: 'Pilot', post: 'Post' };
  var MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var C = { y: null, m: null, view: 'month', day: null, owner: 'All', layers: { event: 1, post: 1 }, data: null, pform: null, key: null, at: 0, busy: false, err: null, form: null, saving: false };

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
  css.textContent += '.ce.pp{color:#fff;border:0}.cal-pp{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:middle}';
  /* 1.9.14: Month, Week and Agenda look. Colours are the app's own tokens; the dot tones are the only fixed colours. */
  css.textContent += '.cv{max-width:760px}.cv-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}.cv-top h1{margin:0}.cv-eye{font-size:13px;color:var(--muted)}'
    + '.cv-nav{display:flex;align-items:center;gap:6px}.cv-lab{font:700 15px/1.2 var(--fd);min-width:96px;text-align:center}.cv-nav button{width:44px;height:44px;min-height:44px;padding:0;border-radius:14px;border:1px solid var(--line);background:var(--surface);display:grid;place-items:center}.cv-nav svg{width:18px;height:18px}'
    + '.cv-seg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;border:1px solid var(--line);border-radius:16px;background:var(--surface)}.cv-seg button{border:0;background:none;border-radius:12px;min-height:44px;font-weight:600;font-size:15px;color:var(--muted)}.cv-seg button[aria-pressed="true"]{background:var(--brand);color:var(--brand-fg)}'
    + '.cv-chips{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.cv-sp{flex:1 1 0}.cv-chip{min-height:40px;padding:0 18px;border-radius:999px;border:1px solid var(--line);background:none;font-weight:600;color:var(--fg)}.cv-chip[aria-pressed="true"]{border-color:var(--brand);background:var(--tint);color:var(--brand-text)}'
    + '.cv-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.cv-dh{text-align:center;font-size:13px;color:var(--muted);padding:2px 0;margin-bottom:-2px}'
    + '.cv-cell{position:relative;min-height:56px;border-radius:14px;border:1.5px solid transparent;background:var(--surface);display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:6px;padding:9px 2px 6px;color:var(--fg);min-width:0}.cv-cell b{font:700 16px/1 var(--fd)}.cv-cell.blank{background:none}'
    + '.cv-cell.today{border-color:var(--brand)}.cv-cell.sel{background:var(--brand);color:var(--brand-fg);border-color:var(--brand)}.cv-cell.sel .cv-dot{box-shadow:0 0 0 1.5px var(--brand-fg)}.cv-cell.sel .cv-dot.h{border-color:var(--brand-fg)}'
    + '.cv-dots{display:flex;gap:4px;height:9px;align-items:center;justify-content:center}.cv-lns{display:none}'
    + '.cv-dot{display:inline-block;flex:none;width:9px;height:9px;border-radius:50%;background:var(--dc,var(--muted))}.cv-dot.h{background:none;border:2px solid var(--muted)}'
    + '.st-attract{--dc:#4A5BD6}.st-nurture{--dc:#17795A}.st-close{--dc:#A35A0B}.st-none{--dc:#9AA0AA}:root[data-theme="dark"] .st-attract{--dc:#8C9EFF}:root[data-theme="dark"] .st-nurture{--dc:#4CC9A4}:root[data-theme="dark"] .st-close{--dc:#F0A257}:root[data-theme="dark"] .st-none{--dc:#7D8494}.cv-rk.st-attract,.cv-rk.st-nurture,.cv-rk.st-close{color:var(--dc)}.cv-mix{border:1px solid var(--line);border-radius:18px;background:var(--surface);padding:14px 16px;display:flex;flex-direction:column;gap:10px}.cv-mixh{display:flex;justify-content:space-between;font-size:14px;color:var(--muted)}.cv-bar{display:flex;gap:4px;height:10px}.cv-bar i{display:block;height:100%;border-radius:99px;background:var(--dc)}.cv-mixk{display:flex;gap:6px 16px;flex-wrap:wrap;font-size:13px;color:var(--muted)}.cv-mixk span{display:inline-flex;align-items:center;gap:6px}.o-tabish{--dc:#4A5BD6}.o-us{--dc:#4A5BD6}.o-ali{--dc:#0F9D8A}.o-mehak{--dc:#D14D8B}.o-client{--dc:#8A8F98}'
    + ':root[data-theme="dark"] .o-tabish,:root[data-theme="dark"] .o-us{--dc:#8C9EFF}:root[data-theme="dark"] .o-ali{--dc:#4CC9A4}:root[data-theme="dark"] .o-mehak{--dc:#F08AB8}:root[data-theme="dark"] .o-client{--dc:#A9B0C0}'
    + '.cv-key{display:flex;gap:6px 16px;flex-wrap:wrap;font-size:13px;color:var(--muted)}.cv-key span{display:inline-flex;align-items:center;gap:6px}'
    + '.cv-acts{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 6px}.cv-dh3{margin:0;font:800 20px/1.2 var(--fd);letter-spacing:-.02em}'
    + '.cv-row{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;border:0;border-top:1px solid var(--line);background:none;padding:12px 0;color:inherit;min-width:0}.cv-row:first-of-type{border-top:0}'
    + '.cv-row .cv-dot{margin-top:7px}.cv-rb{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}.cv-rt{font-weight:600;font-size:15px;overflow-wrap:anywhere}.cv-rs{font-size:13px;color:var(--muted);overflow-wrap:anywhere}.cv-rk{flex:none;font-size:13px;font-weight:600;color:var(--muted);padding-top:2px}.cv-tc{flex:0 0 46px;font-size:13px;color:var(--muted);padding-top:2px}'
    + '.cv-wkl{display:flex;flex-direction:column;gap:10px}.cv-wk{display:flex;gap:12px;align-items:flex-start;padding:12px 16px;border:1.5px solid var(--line);border-radius:18px;background:var(--surface)}.cv-wk.sel{border-color:var(--brand)}.cv-wk.none{align-items:center;padding:8px 16px}'
    + '.cv-wd{flex:0 0 48px;border:0;background:none;text-align:center;padding:4px 0;color:inherit;min-height:44px}.cv-wd small{display:block;font-size:13px;color:var(--muted)}.cv-wd b{display:block;font:800 22px/1.1 var(--fd)}.cv-wd.flat{display:flex;gap:8px;align-items:baseline;flex:0 0 auto;min-height:0}.cv-wd.flat b{font-size:20px}.cv-wk.today .cv-wd b{color:var(--brand-text)}'
    + '.cv-wb{flex:1 1 auto;min-width:0}.cv-none{color:var(--muted);font-size:14px;padding:6px 0;display:inline-block}'
    + '.cv-gh{font-weight:700;font-size:14px;color:var(--muted);margin:6px 2px -4px}.cv-gh.now{color:var(--brand-text)}.cv-gh.late{color:var(--bad)}.cv-card{border:1px solid var(--line);border-radius:16px;background:var(--surface);padding:2px 16px}.cv-lt{font-size:12px;color:var(--muted);padding-top:10px}'
    + '@media(min-width:900px){.cv{max-width:1040px}.cv-cell{min-height:104px;align-items:stretch;padding:8px 8px 6px;gap:4px;text-align:left}.cv-cell b{font-size:14px}.cv-dots{display:none}.cv-lns{display:flex;flex-direction:column;gap:3px;font-size:12px;font-weight:500;min-width:0}.cv-ln{display:flex;gap:6px;align-items:center;min-width:0}.cv-ln>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cv-ln.mut{color:var(--muted)}.cv-cell.sel .cv-ln.mut{color:var(--brand-fg)}}';
  document.head.appendChild(css);
  /* one colour per person, so a glance at the month shows whose posts are where */
  var PCOL = { Tabish: '#4f5bd5', Ali: '#0f9d8a', Mehak: '#d14d8b' };
  function pcol(it) { return it.client ? '#8a8f98' : (PCOL[it.who] || '#4f5bd5'); }
  var PSTAT = { draft: 'Draft', review: 'Waiting for approval', feedback: 'Changes asked', approved: 'Approved', scheduled: 'Scheduled', published: 'Live' };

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
    if (C.view === 'agenda') return { from: addDays(today(), -35), to: addDays(today(), 30) };   /* 1.9.14: the 35 days before are fetched too, so the Late card works */
    if (C.view === 'week') { var ws = window.UNSCal.weekStart(C.day); return { from: addDays(ws, -1), to: addDays(ws, 7) }; }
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
      if (it.date === date && C.layers[layer] && mineOnly(it.owner)) out.push({ src: 'item', it: it, time: it.time || '' });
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
    if (it.kind === 'post') return '<button type="button" class="ce pp" style="background:' + pcol(it) + (it.status === 'published' ? '' : ';opacity:.75') + '" data-act="calgo" data-kind="post" data-ref="' + esc(it.ref) + '" title="' + esc(it.who + ': ' + it.title) + '">' + esc((it.time ? it.time + ' ' : '') + it.who) + '</button>';
    return '<button type="button" class="ce ' + (late ? 'warn' : 'mut') + '" data-act="calgo" data-kind="' + esc(it.kind) + '" data-ref="' + esc(it.ref) + '" title="' + esc(ITEM_LAB[it.kind] + ': ' + it.title) + '">' + esc(ITEM_LAB[it.kind] + ': ' + it.title) + '</button>';
  }

  /* ---------- 1.9.14: dots, rows, Month, Week, Agenda ---------- */
  var K = window.UNSCal;
  /* one description of an entry, so the dot colour is decided in one place (UNSCal.founderDot) */
  function spec(x) { return x.src === 'event' ? { kind: x.e.kind || 'event' } : x.it.kind === 'post' ? { kind: 'post', who: x.it.who, client: !!x.it.client, stage: x.it.stage || null } : { kind: x.it.kind }; }
  function dot(x) { var d = K.founderDot(spec(x)); return '<span class="cv-dot ' + esc(d.tone) + (d.hollow ? ' h' : '') + '" aria-hidden="true"></span>'; }
  function isLate(x, date) { return date < today() && (x.src === 'item') && !(x.it.kind === 'post' && x.it.status === 'published'); }
  function crow(x, date, o) {
    o = o || {}; var t, parts = [], right, act, extra = '', rk = '';
    if (x.src === 'event') {
      var e = x.e; t = e.title; right = lab(KINDS, e.kind);
      act = 'data-act="caledit" data-id="' + esc(e.id) + '"';
      if (e.owner) parts.push(esc(e.owner));
      if (!o.timecol) parts.push(e.start_time ? esc(e.start_time) + (e.end_time ? ' to ' + esc(e.end_time) : '') : 'All day');
      if (e.location) parts.push(esc(e.location));
      if (o.detail) {
        if (e.lead_id && U.live) { var l = (U.live.leads || []).filter(function (z) { return z.id === e.lead_id; })[0]; if (l) extra += '<span class="cv-rs">Lead: ' + esc(l.name) + '</span>'; }
        if (e.client_id && C.data) { var c = (C.data.clients || []).filter(function (z) { return z.id === e.client_id; })[0]; if (c) extra += '<span class="cv-rs">Client: ' + esc(c.name) + '</span>'; }
        if (e.notes) extra += '<span class="cv-rs">' + esc(e.notes) + '</span>';
      }
    } else {
      var it = x.it; t = it.title; act = 'data-act="calgo" data-kind="' + esc(it.kind) + '" data-ref="' + esc(it.ref) + '"';
      if (it.kind === 'post') { right = K.stageLabel(it.stage) || 'Post'; rk = K.stageLabel(it.stage) ? ' ' + K.founderTone({ stage: it.stage }) : ''; parts.push(esc(it.who)); if (!o.timecol && it.time) parts.push(esc(it.time)); parts.push(esc(PSTAT[it.status] || it.status)); }
      else { right = ITEM_LAB[it.kind] || ''; if (it.sub) parts.push(esc(it.sub)); if (it.owner) parts.push(esc(it.owner)); }
    }
    var tm = o.timecol ? '<span class="cv-tc">' + esc((x.time || '') || 'All day') + '</span>' : '';
    return '<button type="button" class="cv-row" ' + act + '>' + tm + dot(x) + '<span class="cv-rb"><span class="cv-rt priv">' + esc(t) + '</span><span class="cv-rs">' + parts.join(' · ') + (isLate(x, date) ? ' · <span class="bad">late</span>' : '') + '</span>' + extra + '</span><span class="cv-rk' + rk + '">' + esc(right) + '</span></button>';
  }

  /* ---------- month ---------- */
  function month() {
    var t = today(), cells = K.monthCells(C.y, C.m), h = '';
    h += '<div class="cv-grid cv-dh" aria-hidden="true">' + DN.map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div><div class="cv-grid" role="group" aria-label="' + esc(MN[C.m] + ' ' + C.y) + '">';
    cells.forEach(function (c) {
      if (!c.iso) { h += '<span class="cv-cell blank"></span>'; return; }
      var es = entries(c.iso), dd = K.dotsFor(es.map(spec), K.founderDot);
      var dots = dd.dots.map(function (d) { return '<span class="cv-dot ' + esc(d.tone) + (d.hollow ? ' h' : '') + '"></span>'; }).join('');
      var lines = es.slice(0, 2).map(function (x) { return '<span class="cv-ln">' + dot(x) + '<span>' + esc(x.src === 'event' ? x.e.title : x.it.kind === 'post' ? x.it.who : x.it.title) + '</span></span>'; }).join('') + (es.length > 2 ? '<span class="cv-ln mut">+' + (es.length - 2) + ' more</span>' : '');
      h += '<button type="button" class="cv-cell' + (c.iso === t ? ' today' : '') + (c.iso === C.day ? ' sel' : '') + '" data-act="calday" data-date="' + c.iso + '" aria-label="' + esc(longDay(c.iso)) + (es.length ? ', ' + es.length + ' item' + (es.length === 1 ? '' : 's') : '') + '"><b>' + c.d + '</b><span class="cv-dots">' + dots + '</span><span class="cv-lns">' + lines + '</span></button>';
    });
    return h + '</div>';
  }
  function legend() {
    return '<div class="cv-key">' + K.STAGES.map(function (x) { return '<span><i class="cv-dot st-' + x[0] + '"></i>' + x[1] + '</span>'; }).join('') + '<span><i class="cv-dot st-none"></i>No stage</span><span><i class="cv-dot h"></i>Call, task or event</span></div>';
  }

  /* ---------- one day (Month panel, and the chosen day in Week) ---------- */
  function dayActions() {
    var past = C.day <= today(), future = C.day >= today();
    return (past ? '<button type="button" class="btn sm pri" data-act="calpost" data-mode="log">Log a past post</button>' : '')
      + (future ? '<button type="button" class="btn sm' + (past ? '' : ' pri') + '" data-act="calpost" data-mode="schedule">Schedule a post</button>' : '')
      + '<button type="button" class="btn sm" data-act="calnew" data-date="' + C.day + '">Add event</button>';
  }
  function dayPanel() {
    var es = entries(C.day);
    return '<div class="card cal-day"><h3 class="cv-dh3">' + esc(longDay(C.day)) + '</h3><div class="cv-acts">' + dayActions() + '</div>'
      + (C.pform && C.pform.date === C.day ? postForm() : '')
      + (es.length ? es.map(function (x) { return crow(x, C.day, { detail: true }); }).join('') : '<div class="empty" style="margin-top:8px">Nothing on this day.</div>') + '</div>';
  }

  /* ---------- 1.9.7: log or schedule a post on the chosen day ---------- */
  function whoseOpts(v) {
    var cl = (C.data && C.data.clients) || [];
    return '<option value="">Choose</option><optgroup label="Us">' + PEOPLE.map(function (x) { return '<option value="f:' + esc(x) + '"' + ('f:' + x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</optgroup>'
      + (cl.length ? '<optgroup label="Clients">' + cl.map(function (c) { return '<option value="c:' + esc(c.id) + '"' + ('c:' + c.id === v ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</optgroup>' : '');
  }
  function postForm() {
    var f = C.pform, log = f.mode === 'log';
    var h = '<div class="card tight stack" style="gap:10px;margin:10px 0;border-color:var(--brand)"><div class="row" style="justify-content:space-between"><b>' + (log ? 'Log a post that is already live' : 'Schedule a post') + '</b><button type="button" class="btn sm" data-act="calpostx">Close</button></div>'
      + (f.added ? '<div class="banner">' + esc(f.added) + ' Add another for this day, or close.</div>' : '')
      + '<div class="cal-form"><label class="f">Whose post<select id="pf_who">' + whoseOpts(f.who) + '</select></label>' + inputF('Time', 'pf_time', f.time, 'type="time"')
      + '<label class="f">Funnel stage<select id="pf_stage">' + opts([['', 'No stage']].concat(K.STAGES), f.stage || '') + '</select></label>'
      + '<label class="f">Pillar<select id="pf_pillar">' + pillarOpts(f.who, f.pillar) + '</select></label>';
    if (log) h += '<div class="w">' + inputF('LinkedIn link of the post', 'pf_url', f.url, 'type="url" placeholder="https://www.linkedin.com/posts/..." autocomplete="off"') + '</div>';
    h += '<div class="w">' + inputF('Title (for us' + (log ? ', optional' : '') + ')', 'pf_title', f.title, 'maxlength="160" autocomplete="off"') + '</div>'
      + '<div class="w"><label class="f">Post text (optional)<textarea id="pf_body" rows="4" maxlength="3000">' + esc(f.body || '') + '</textarea></label></div></div>'
      + '<div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn pri sm" data-act="calpostsave"' + (C.saving ? ' disabled' : '') + '>' + (log ? 'Log post' : 'Schedule post') + '</button>';
    if (log) h += '<span class="sm mut">or</span><button type="button" class="btn sm" data-act="calpostfile"' + (C.saving ? ' disabled' : '') + '>Log it from the LinkedIn file</button><input id="pf_file" type="file" accept=".xlsx" hidden>';
    h += '</div><div class="sm mut">' + (log ? 'The LinkedIn file brings the link, date, time and every number in one go. On LinkedIn open the post, press View analytics, then Export.' : 'Our own posts go straight to Scheduled. A client post starts as a draft and still needs the client\'s yes.') + '</div></div>';
    return h;
  }
  /* 1.9.30: the pillars of whoever the post is for */
  function pillarOpts(who, cur) {
    var list = ((C.data && C.data.pillars) || []).filter(function (x) { return x.owner_key === who; });
    return opts([['', list.length ? 'No pillar' : 'No pillars yet']].concat(list.map(function (x) { return [x.id, x.name]; })), cur || '');
  }
  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'pf_who') return;
    var s = document.getElementById('pf_pillar'); if (s) s.innerHTML = pillarOpts(e.target.value, '');
  });
  function pfRead() { var f = C.pform; if (!f) return; ['who', 'time', 'url', 'title', 'body', 'stage', 'pillar'].forEach(function (k) { var e = document.getElementById('pf_' + k); if (e) f[k] = e.value; }); }
  function whoBody(v) { return v.indexOf('c:') === 0 ? { client_id: v.slice(2) } : v.indexOf('f:') === 0 ? { for_founder: v.slice(2) } : null; }
  function defaultWho() { var w = C.owner === 'Me' ? ME.name : C.owner; return PEOPLE.indexOf(w) >= 0 ? 'f:' + w : (PEOPLE.indexOf(ME.name) >= 0 ? 'f:' + ME.name : ''); }
  function pfDone(msg) {
    var f = C.pform; C.saving = false;
    C.pform = { mode: f.mode, date: f.date, who: f.who, stage: f.stage, pillar: f.pillar, time: '', url: '', title: '', body: '', added: msg };
    return refresh().then(function () { U.toast(msg); });
  }
  A_post();
  function A_post() {
    var A = U.acts;
    A.calpost = function (el) { C.pform = { mode: el.getAttribute('data-mode'), date: C.day, who: defaultWho(), time: '', url: '', title: '', body: '' }; C.form = null; U.render(); var w = document.getElementById('pf_who'); if (w) w.focus(); };
    A.calpostx = function () { C.pform = null; U.render(); };
    A.calpostsave = function () {
      if (C.saving || !C.pform) return; pfRead(); var f = C.pform, who = whoBody(f.who || '');
      if (!who) { U.toast('Choose whose post it is first.'); return; }
      C.saving = true;
      if (f.mode === 'log') {
        api('POST', '/posts/log', Object.assign({ url: (f.url || '').trim(), date: f.date, time: f.time || null, tz: 'Asia/Karachi', title: (f.title || '').trim() || null, body: f.body || '' }, who))
          .then(function (r) {
            var tag = {}; if (f.stage) tag.stage = f.stage; if (f.pillar) tag.pillar_id = f.pillar;
            return (f.stage || f.pillar) && r && r.id ? api('PATCH', '/posts/' + r.id, tag) : null;
          })
          .then(function () { return pfDone('Post logged.'); }).catch(fail);
        return;
      }
      var b = Object.assign({ title: (f.title || '').trim() || 'Post for ' + shortDay(f.date), body: f.body || '', scheduled_date: f.date, post_time: f.time || null, tz: 'Asia/Karachi', stage: f.stage || null, pillar_id: f.pillar || null }, who);
      api('POST', '/posts', b).then(function (r) { return who.for_founder ? api('PATCH', '/posts/' + r.id, { status: 'scheduled' }) : null; })
        .then(function () { return pfDone(who.for_founder ? 'Post scheduled.' : 'Draft added. Send it to the client for approval from Posts.'); }).catch(fail);
    };
    A.calpostfile = function () { pfRead(); var i = document.getElementById('pf_file'); if (i) i.click(); };
    document.addEventListener('change', function (e) {
      var el = e.target; if (!el || el.id !== 'pf_file' || !C.pform || !el.files || !el.files[0]) return;
      var file = el.files[0], who = whoBody(C.pform.who || ''); el.value = '';
      if (!who) { U.toast('Choose whose post it is first.'); return; }
      if (file.size > 60000) { U.toast('<b>Not read.</b> This file is too big for a post analytics export.'); return; }
      if (!U.fileBase64) { U.toast('Open Posts once, then try again.'); return; }
      C.saving = true; U.render();
      U.fileBase64(file).then(function (b64) { return api('POST', '/posts/log-file', Object.assign({ file: b64, title: (C.pform.title || '').trim() || null }, who)); })
        .then(function (r) { var d = r && r.date; return pfDone('Post logged from the LinkedIn file, with its numbers.'); }).catch(fail);
    });
  }
  /* ---------- 1.9.21: this week's mix of funnel stages, for the posts that show (owner filter applies) ---------- */
  function mix() {
    var posts = [];
    K.weekDays(C.day).forEach(function (d) { entries(d).forEach(function (x) { if (x.src === 'item' && x.it.kind === 'post') posts.push(spec(x)); }); });
    var m = K.weekMix(posts);
    if (!m.total) return '';
    var parts = K.STAGES.map(function (x) { return [x[0], x[1], m[x[0]]]; }).concat([['none', 'No stage', m.none]]).filter(function (x) { return x[2] > 0; });
    return '<div class="cv-mix" role="group" aria-label="This week&#39;s mix"><div class="cv-mixh"><span>This week&#39;s mix</span><span>' + m.total + ' post' + (m.total === 1 ? '' : 's') + '</span></div>'
      + '<div class="cv-bar" aria-hidden="true">' + parts.map(function (x) { return '<i class="st-' + x[0] + '" style="flex:' + x[2] + ' 1 0"></i>'; }).join('') + '</div>'
      + '<div class="cv-mixk">' + parts.map(function (x) { return '<span><i class="cv-dot st-' + x[0] + '"></i>' + esc(x[1]) + ' ' + x[2] + '</span>'; }).join('') + '</div></div>';
  }
  /* ---------- week: one card per day ---------- */
  function week() {
    var t = today(), h = '<div class="cv-wkl">';
    K.weekDays(C.day).forEach(function (d) {
      var es = entries(d), x = new Date(d + 'T12:00:00Z'), wd = DN[(x.getUTCDay() + 6) % 7], num = x.getUTCDate(), sel = d === C.day;
      var dn = '<button type="button" class="cv-wd" data-act="calday" data-date="' + d + '" aria-label="' + esc(longDay(d)) + '"><small>' + wd + '</small><b>' + num + '</b></button>';
      if (!es.length && !sel) { h += '<div class="cv-wk none' + (d === t ? ' today' : '') + '"><button type="button" class="cv-wd flat" data-act="calday" data-date="' + d + '" aria-label="' + esc(longDay(d)) + '"><small>' + wd + '</small><b>' + num + '</b></button><span class="cv-none">Nothing planned</span></div>'; return; }
      h += '<div class="cv-wk' + (d === t ? ' today' : '') + (sel ? ' sel' : '') + '">' + dn + '<div class="cv-wb">' + es.map(function (z) { return crow(z, d, { detail: true }); }).join('')
        + (es.length ? '' : '<span class="cv-none">Nothing planned</span>')
        + (sel ? '<div class="cv-acts">' + dayActions() + '</div>' + (C.pform && C.pform.date === C.day ? postForm() : '') : '') + '</div></div>';
    });
    return h + '</div>';
  }

  /* ---------- agenda: today first, grouped by day ---------- */
  function agenda() {
    var h = '', t = today(), any = false;
    var late = [];
    if (C.data) { for (var j = 1; j <= 35; j++) { var dd = addDays(t, -j), ls = entries(dd).filter(function (x) { return x.src === 'item' && !(x.it.kind === 'post' && x.it.status === 'published'); }); ls.forEach(function (x) { late.push([dd, x]); }); } }
    if (late.length) h += '<div class="cv-gh late">Late</div><div class="cv-card">' + late.map(function (p) { return '<div class="cv-lt">' + esc(shortDay(p[0])) + '</div>' + crow(p[1], p[0], { detail: true }); }).join('') + '</div>';
    for (var i = 0; i <= 30; i++) {
      var d = addDays(t, i), es = entries(d);
      if (!es.length) continue; any = true;
      h += '<div class="cv-gh' + (i === 0 ? ' now' : '') + '">' + esc(i === 0 ? 'Today · ' + longDay(d) : i === 1 ? 'Tomorrow · ' + longDay(d) : longDay(d)) + '</div><div class="cv-card">' + es.map(function (x) { return crow(x, d, { timecol: true, detail: true }); }).join('') + '</div>';
    }
    if (!any && !late.length) return '<div class="empty">Nothing in the next 30 days. Open Month, tap a day, and schedule a post or add an event.</div>';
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
    var VIEWS = [['month', 'Month'], ['week', 'Week'], ['agenda', 'Agenda']];
    var label = C.view === 'month' ? K.monthLabel(C.y, C.m) : C.view === 'week' ? K.weekLabel(C.day) : 'Next 30 days';
    var nav = C.view === 'agenda' ? '<b class="cv-lab">' + esc(label) + '</b>'
      : '<div class="cv-nav"><button type="button" data-act="calnavm" data-d="-1" aria-label="Previous ' + C.view + '">' + U.icon('left') + '</button><b class="cv-lab">' + esc(label) + '</b><button type="button" data-act="calnavm" data-d="1" aria-label="Next ' + C.view + '">' + U.icon('right') + '</button></div>';
    var top = '<div class="cv-top"><div><div class="cv-eye">Unscrollable · Back end</div><h1>Calendar</h1></div>' + nav + '</div>';
    var seg = '<div class="cv-seg" role="group" aria-label="View">' + VIEWS.map(function (v) { return '<button type="button" data-act="calview" data-v="' + v[0] + '" aria-pressed="' + (C.view === v[0]) + '">' + v[1] + '</button>'; }).join('') + '</div>';
    var chips = '<div class="cv-chips" role="group" aria-label="Whose calendar">' + ['All'].concat(PEOPLE).map(function (w) { return '<button type="button" class="cv-chip" data-act="calown" data-v="' + esc(w) + '" aria-pressed="' + (C.owner === w || (C.owner === 'Me' && w === ME.name)) + '">' + esc(w) + '</button>'; }).join('')
      + '<span class="cv-sp"></span><button type="button" class="btn sm" data-act="caltoday">Today</button><button type="button" class="btn pri sm" data-act="calnew" data-date="' + (C.day || today()) + '">Add event</button></div>';
    var h = '<div class="stack cv">' + top + seg + chips;
    if (C.err) h += '<div class="banner warn">Could not load the calendar. ' + esc(C.err) + ' <button type="button" class="btn sm" data-act="calretry">Try again</button></div>';
    if (C.form) h += formCard();
    if (!C.data && !C.err) h += '<div class="sk" style="height:320px"></div>';
    else if (C.data) h += C.view === 'month' ? month() + legend() + dayPanel() : C.view === 'week' ? mix() + week() + legend() : agenda();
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
  A.calview = function (el) { C.view = el.getAttribute('data-v'); if (C.view === 'month') { C.y = +C.day.slice(0, 4); C.m = +C.day.slice(5, 7) - 1; } C.key = null; U.render(); };
  A.calown = function (el) { C.owner = el.getAttribute('data-v'); U.render(); };
  A.callayer = function (el) { C.layers[el.getAttribute('data-v')] = el.checked ? 1 : 0; U.render(); };
  A.calday = function (el) { C.day = el.getAttribute('data-date'); if (C.pform && C.pform.date !== C.day) C.pform = null; U.render(); };
  A.calnavm = function (el) {
    var d = +el.getAttribute('data-d');
    if (C.view === 'week') { C.day = addDays(C.day, 7 * d); C.y = +C.day.slice(0, 4); C.m = +C.day.slice(5, 7) - 1; C.key = null; U.render(); return; }
    var n = K.addMonths(C.y, C.m, d); C.y = n.y; C.m = n.m; C.day = ymd(n.y, n.m, 1); C.key = null; U.render();
  };
  A.caltoday = function () { var t = today(); C.y = +t.slice(0, 4); C.m = +t.slice(5, 7) - 1; C.day = t; C.key = null; U.render(); };
  A.calretry = function () { C.err = null; C.key = null; U.render(); };
  A.calgo = function (el) {
    var k = el.getAttribute('data-kind'), ref = el.getAttribute('data-ref');
    if (k === 'lead') { S.ui.lopen = ref; U.go('leads'); }
    else if (k === 'task') { U.go('tasks'); }
    else if (k === 'post') { if (U.openPost) U.openPost(ref); else U.go('posts'); }
    else { S.ui.clId = ref; U.go('clients'); }
  };
})();
