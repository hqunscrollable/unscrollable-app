/* Delivery (1.8.2): Posts, Inbox, Templates, Audits. Real data saved on the server (tables posts, post_versions, templates, inbox_items, audits).
   The server enforces every rule (status moves, who approves wording, locked published posts). This file only shows the options and the saved data.
   Client review of posts waits for the client door (plan phase 5): until then a founder logs the client's answer by hand. */
(function () {
  var U = window.U, S = U.S, esc = U.esc, pill = U.pill, ME = window.UNS_ME || {};
  var live0 = U.isLive; U.isLive = function (k) { return /^(posts|inbox|templates|audits|testimonials)$/.test(k) || live0(k); };
  var PEOPLE = U.OWNERS || ['Tabish', 'Ali', 'Mehak'];
  var ST = [['draft', 'Draft'], ['review', 'Sent for approval'], ['feedback', 'Changes asked'], ['approved', 'Approved'], ['scheduled', 'Scheduled'], ['published', 'Published']];
  var TKINDS = ['First reply', 'Welcome', 'Follow-up', 'Audit', 'Other'];
  var IKINDS = [['reply', 'Reply'], ['feedback', 'Feedback'], ['approved', 'Approved'], ['note', 'Note']];
  var D = { data: null, at: 0, busy: false, err: null, post: null, tform: null, iform: false, aintakes: null, aiopen: null, aiat: 0, aibusy: false, aiconfirm: false, adocs: null, adform: null, adat: 0, adbusy: false, adconfirm: false, audit: null, saving: false, out: null };

  var css = document.createElement('style');
  css.textContent = '.dv-fc{display:inline-block;min-width:18px;padding:0 5px;margin-left:2px;border-radius:9px;background:var(--surface-2);color:var(--muted);font-size:11px;line-height:18px;text-align:center}.tabs button[aria-pressed="true"] .dv-fc{background:rgba(255,255,255,.25);color:inherit}'
    + '.dv-grp{padding:0;overflow:hidden}.dv-gh{display:flex;gap:12px;align-items:center;padding:14px 16px;background:var(--surface-2);border-bottom:1px solid var(--line)}.dv-gh h3{font-size:16px}'
    + '.dv-av{width:36px;height:36px;border-radius:50%;flex:0 0 36px;display:grid;place-items:center;background:var(--brand);color:var(--brand-fg);font:800 15px/1 var(--fd)}'
    + '.dv-row{display:flex;gap:14px;align-items:center;width:100%;text-align:left;background:var(--surface);border:0;border-top:1px solid var(--line);color:inherit;font:inherit;cursor:pointer;padding:12px 16px}.dv-row:first-of-type{border-top:0}.dv-row:hover{background:var(--surface-2)}'
    + '.dv-row .mn{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}.dv-row .t{font-weight:700;font-size:15px;line-height:1.3;overflow-wrap:anywhere}.dv-row .d{font-size:12px;color:var(--muted);display:block;line-height:1.45}'
    + '.dv-row.work{box-shadow:inset 4px 0 0 var(--brand)}.dv-row.live .t{font-weight:600}'
    + '.dv-chip{flex:0 0 44px;height:48px;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--surface-2);line-height:1}.dv-chip b{font:800 18px/1 var(--fd)}.dv-chip small{font-size:11px;color:var(--muted);margin-top:3px}'
    + '.dv-row.work .dv-chip{background:var(--tint);color:var(--brand-text)}.dv-row.work .dv-chip small{color:inherit}'
    + '.dv-livedot{width:8px;height:8px;border-radius:50%;background:var(--success-fg);display:inline-block;margin-right:6px;vertical-align:1px}.dv-row.live .d{color:var(--muted)}.dv-row.live .d b{color:var(--success-fg);font-weight:700}.dv-ref{opacity:.7;white-space:nowrap}'
    + '.dv-pills{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}'
    + '.dv-sep{padding:8px 16px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);background:var(--surface-2);border-top:1px solid var(--line)}'
    + '@media(max-width:520px){.dv-row{gap:10px;padding:12px}.dv-chip{flex-basis:40px;height:44px}.dv-pills .pill{font-size:12px;padding:3px 9px}}'
    + '.dv-card{display:flex;flex-direction:column;gap:14px}'
    + '.dv-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.dv-title{font-size:24px;line-height:1.2;margin-top:8px}'
    + '.pill.lg{font-size:13px;padding:4px 12px;font-weight:700}'
    + '.dv-live{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;background:var(--success-bg);color:var(--success-fg);border-radius:var(--radius-control);padding:10px 14px;font-size:13px}.dv-live .mut{color:inherit;opacity:.9}.dv-live a{color:inherit;font-weight:700}.dv-live .dot{width:9px;height:9px;border-radius:50%;background:currentColor;flex:0 0 9px}'
    + '.dv-sec{background:var(--surface-2);border:1px solid var(--line);border-radius:var(--radius-card);padding:16px}.dv-sec.lead{border-left:4px solid var(--brand)}'
    + '.dv-sh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px}.dv-sh h3{font-size:16px}.dv-sub{margin:-6px 0 12px}'
    + '.dv-sec label.f{font-size:13px;font-weight:600;color:var(--fg)}.dv-sec input,.dv-sec select,.dv-sec textarea{background:var(--surface)}.dv-sec .card{background:var(--surface)}.dv-gap{height:12px}'
    + '#p_body{font-size:15px;line-height:1.6;min-height:240px}'
    + '.dv-tbrow{margin-bottom:8px}.dv-tb{display:inline-flex;flex-wrap:nowrap;max-width:100%;overflow-x:auto;border:1px solid var(--line);border-radius:var(--radius-control);overflow:hidden;background:var(--surface)}.dv-tb button{border:0;border-right:1px solid var(--line);background:none;min-width:40px;height:36px;padding:0 10px;font-size:14px;color:var(--fg)}.dv-tb button:last-child{border-right:0}.dv-tb button:hover{background:var(--tint)}.dv-tb button:disabled{opacity:.5}.dv-tb .sep{flex:0 0 6px;background:var(--surface-2);border-right:1px solid var(--line)}.dv-tb button{flex:0 0 auto;white-space:nowrap}@media(max-width:420px){.dv-tb button{min-width:36px;padding:0 8px;font-size:13px}}'
    + '.dv-savebar{position:sticky;bottom:0;z-index:3;background:var(--surface);border-top:1px solid var(--line);margin:0 -20px -20px;padding:12px 20px;border-radius:0 0 var(--radius-card) var(--radius-card);box-shadow:0 -6px 12px -10px rgba(15,17,21,.35);display:flex;gap:8px;align-items:center}@media(max-width:820px){.dv-savebar{bottom:72px}}'
    + '.dv-prev{position:sticky;top:12px;align-self:start}@media(max-width:820px){.dv-prev{position:static}}'
    + '.dv-del{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}.dv-sum{font-weight:600;font-size:14px;margin-bottom:12px}.dv-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px;align-items:start}'
    + '.dv-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.dv-form .w{grid-column:1/-1}@media(max-width:620px){.dv-form{grid-template-columns:minmax(0,1fr)}}'
    + '.dv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}.dv-ver{font-size:12px;color:var(--muted);padding:3px 0}'
    + '.dv-in{display:flex;gap:10px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line)}.dv-in:first-child{border-top:0}.dv-in .mn{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}.dv-dot{width:9px;height:9px;border-radius:50%;background:var(--brand);margin-top:6px;flex:0 0 9px}.dv-dot.r{background:transparent}'
    + '.dv-split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px}@media(max-width:820px){.dv-split{grid-template-columns:minmax(0,1fr)}}.dv-files{display:grid;gap:6px;margin-top:6px}.dv-file{display:flex;gap:8px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:6px}.dv-file img{width:48px;height:48px;object-fit:cover;border-radius:6px;flex:0 0 48px}.dv-pdf{width:48px;height:48px;border-radius:6px;background:var(--tint);display:grid;place-items:center;font-weight:700;font-size:12px;flex:0 0 48px}.dv-file .mn{flex:1 1 auto;min-width:0}#p_prev{background:#f3f2ef;border-radius:12px;padding:12px}.dv-pc{width:100%;text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:10px;color:inherit;font:inherit;cursor:pointer}';
  document.head.appendChild(css);

  function api(method, path, body) { return U.api(method, path, body); }
  document.addEventListener('uns-fresh', function (e) { if (e.detail.path === '/delivery') { D.data = e.detail.data; D.at = Date.now(); D.err = null; badge(); if (!(D.post || D.tform || D.iform || D.adform)) U.render(); } });   /* never redraw under a post being edited */
  function badge() { S.inbox = ((D.data && D.data.inbox) || []).map(function (i) { return { id: i.id, read: !!i.read }; }); }
  S.inbox = [];   /* the old sample inbox must not show an unread count */
  function load(force) {
    if (D.busy || (!force && D.data && Date.now() - D.at < 4000)) return;
    D.busy = true; var st = Date.now();
    api('GET', '/delivery').then(function (d) { D.data = d; D.at = st; D.err = null; D.busy = false; badge(); if (!(D.post || D.tform || D.iform || D.adform) || D.pendingOpen) U.render(); })
      .catch(function (e) { D.busy = false; D.at = Date.now(); D.err = e.message === 'auth' ? null : e.message; U.render(); });
  }
  function refresh() { return api('GET', '/delivery').then(function (d) { D.data = d; D.at = Date.now(); D.err = null; badge(); U.render(); }); }
  function fail(e) { D.saving = false; if (e.message !== 'auth') U.toast('<b>Not saved.</b> ' + esc(e.message)); U.render(); }
  function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function head(t, sub, actions) { return '<div class="head"><div><h1>' + esc(t) + '</h1><div class="sub">' + esc(sub) + '</div></div><div class="row">' + (actions || '') + '</div></div>'; }
  function opts(list, v, none) { return (none ? '<option value="">' + esc(none) + '</option>' : '') + list.map(function (x) { var a = Array.isArray(x) ? x[0] : x, b = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(a) + '"' + (a === v ? ' selected' : '') + '>' + esc(b) + '</option>'; }).join(''); }
  function inp(label, id, v, attrs) { return '<label class="f">' + esc(label) + '<input id="' + id + '" value="' + esc(v || '') + '" ' + (attrs || '') + '></label>'; }
  function lab(l, v) { for (var i = 0; i < l.length; i++) if (l[i][0] === v) return l[i][1]; return v || ''; }
  function clientName(id) { var c = ((D.data && D.data.clients) || []).filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; }
  function leadName(id) { var l = ((U.live && U.live.leads) || []).filter(function (x) { return x.id === id; })[0]; return l ? l.name : ''; }
  function shortDay(d) { return d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : 'No date'; }
  function today() { return (D.data && D.data.today) || (U.live && U.live.today) || ''; }
  function gate(h) { // shared loading and error states
    if (D.err) h += '<div class="banner warn">Could not load. ' + esc(D.err) + ' <button type="button" class="btn sm" data-act="dvretry">Try again</button></div>';
    if (!D.data && !D.err) h += '<div class="sk" style="height:300px"></div>';
    return D.data ? h : h + '</div>';
  }
  U.acts.dvretry = function () { D.err = null; D.at = 0; load(true); };

  /* ---------- POSTS (1.8.3: client first) ---------- */
  var ZONES = [['', 'App time (Karachi)'], ['Europe/Copenhagen', 'Copenhagen'], ['Europe/London', 'London'], ['America/New_York', 'New York'], ['America/Los_Angeles', 'Los Angeles'], ['Asia/Dubai', 'Dubai'], ['Asia/Karachi', 'Karachi'], ['Asia/Kolkata', 'India'], ['Australia/Sydney', 'Sydney'], ['UTC', 'UTC']];
  /* 1.9.8: the seven post types we compare in Analytics. A video post keeps a cover screenshot, not the video. */
  /* 1.9.21: funnel stage, for us only. The client never sees it. */
  var STAGE_OPTS = [['', 'No stage'], ['attract', 'Attract'], ['nurture', 'Nurture'], ['close', 'Close']];
  var PTYPES = [['text', 'Single text post'], ['link', 'Single text post with link'], ['static', 'Static visual'], ['motion', 'Motion infographic'], ['gif', 'GIF'], ['video', 'Video (add a cover screenshot)'], ['carousel', 'Carousel']];
  var FILTERS = [['all', 'All'], ['us', 'Needs us'], ['client', 'Waiting on client'], ['ready', 'Approved'], ['live', 'Published']];
  /* preview size: phone first (most people read LinkedIn on a phone), remembered on this device (1.9.1.2) */
  var VIEWKEY = 'uns_postview';
  function store() { try { return window.localStorage; } catch (e) { return null; } }
  D.filter = 'all'; D.who = 'all'; D.view = window.UNSFeed ? window.UNSFeed.loadSize(store(), VIEWKEY, 'phone') : 'phone'; D.approving = false; D.cmp = null;
  function refOf(p) { return p.ref || 'PO-????'; }
  function ownerName(p) { return p.client_id ? (clientName(p.client_id) || 'Client') : (p.for_founder || ''); }
  function ownerVal(p) { return p.client_id ? 'c:' + p.client_id : p.for_founder ? 'f:' + p.for_founder : ''; }
  /* 1.9.30: the pillars of whoever the post belongs to. For us only, the client never sees them. */
  function pillarOpts(key, cur) {
    var list = ((D.data && D.data.pillars) || []).filter(function (x) { return x.owner_key === key; });
    return opts([['', list.length ? 'No pillar' : 'No pillars yet']].concat(list.map(function (x) { return [x.id, x.name]; })), cur || '');
  }
  function pillarBox(key, cur) { return '<label class="f">Pillar<select id="p_pillar" data-owner="' + esc(key) + '">' + pillarOpts(key, cur) + '</select></label>'; }
  function ownerOpts(sel) {
    var cl = D.data.clients.map(function (c) { return [('c:' + c.id), c.name]; });
    return '<option value="">Choose whose post it is</option>' + (cl.length ? '<optgroup label="Clients">' + opts(cl, sel) + '</optgroup>' : '') + '<optgroup label="Our own posts">' + opts(PEOPLE.map(function (n) { return ['f:' + n, n]; }), sel) + '</optgroup>';
  }
  /* 1.9.31: one AIOS colour per status (E.tone). The pill says the status, the colour says whose move it is. */
  function stPill(p, big) { var E = window.UNSEditor; return pill(lab(ST, p.status), 'st st-' + (E ? E.tone(p) : 'draft') + (big ? ' lg' : '')); }
  function niceDay(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function fbBox(n, open) {
    if (!n) return '';
    var by = n.via === 'logged' ? 'Changes asked, logged by ' + n.who : n.who + ' asked for changes';
    return '<div class="dv-fb' + (open ? ' open' : '') + '"' + (open ? ' role="note"' : '') + '><div class="dv-fbh"><b class="priv">' + esc(by) + '</b><span>' + esc('draft ' + n.draft + ' · ' + niceDay(n.at) + (n.via === 'logged' ? '' : ' · on the ' + n.via)) + '</span></div>'
      + (n.note ? '<blockquote class="priv">' + esc(n.note) + '</blockquote>' : '<div class="sm mut">No note was written down.</div>') + '</div>';
  }
  function inFilter(p) {
    var f = D.filter; if (f === 'all') return true;
    if (f === 'us') return p.status === 'draft' || p.status === 'feedback';
    if (f === 'client') return p.status === 'review';
    if (f === 'ready') return p.status === 'approved' || p.status === 'scheduled';
    return p.status === 'published';
  }
  /* 1.9.18: one header that leads with what needs us, filter tiles that hold the counts, the list, and a side panel (Coming up, Live) on a computer */
  var TILES = [['us', 'Needs us', 'Needs us'], ['client', 'Waiting on client', 'Waiting'], ['ready', 'Approved', 'Approved'], ['live', 'Published', 'Live'], ['all', 'All', 'All']];
  D.liveOpen = {};
  U.screens.posts = function () {
    load(false);
    var h = '<div class="stack pb">' + (D.post ? head('Posts', '', '<button type="button" class="btn pri" data-act="dvpnew">New post</button>') : '');
    h = gate(h); if (!D.data) return h;
    if (D.pendingOpen) {   /* wait for a list that is newer than the request, so a post made a moment ago is found */
      var po0 = D.data.posts.filter(function (x) { return x.id === D.pendingOpen; })[0];
      if (po0) { D.pendingOpen = null; openPost(po0); loadVersions(po0.id); } else if (D.at >= D.pendingAt) D.pendingOpen = null;
    }
    if (D.post) { h += postCard(); setTimeout(mountPreview, 0); }
    /* 1.9.44: one tab per person (the client, then each of us). The counts, the focus line, Coming up and the list all follow the chosen tab. */
    var all = D.data.posts, t = today(), E = window.UNSEditor;
    var tabs = E.peopleTabs(all, D.data.clients, PEOPLE); D.who = E.whoOk(tabs, D.who);
    var tabBy = {}; tabs.forEach(function (x) { tabBy[x.k] = x; });
    var tab = tabBy[D.who], mine = E.postsOf(all, D.who), S0 = E.postsSummary(mine, t);
    var focus = esc(E.focusLine(S0)).replace(/^([^.]*\.)/, '<b>$1</b>'), lastKind = '';
    var upIc = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="M7.5 8.5 12 4l4.5 4.5"/><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/></svg>';
    var people = '<div class="pb-people" role="group" aria-label="Whose posts">' + tabs.map(function (x) {
      var av = E.avatar(x), gl = '';
      if ((x.kind === 'client' || x.kind === 'founder') && x.kind !== lastKind) { gl = '<span class="pb-gl" aria-hidden="true">' + (x.kind === 'client' ? 'Clients' : 'Founders') + '</span>'; }
      lastKind = x.kind;
      var role = x.kind === 'client' ? 'client' : x.kind === 'founder' ? 'founder' : 'everyone';
      return gl + '<button type="button" class="pb-tab" data-act="dvpwho" data-k="' + esc(x.k) + '" aria-pressed="' + (D.who === x.k) + '" aria-label="' + esc(x.short + ', ' + role + ', ' + x.all + (x.all === 1 ? ' post' : ' posts') + (x.badge ? ', ' + x.badge + ' needs us' : '')) + '">'
        + '<span class="avw"><span class="' + av.cls + '" aria-hidden="true">' + esc(av.ini) + phOf(E.photoOf(x, D.data.people)) + '</span>' + (x.badge ? '<b class="bdg" aria-hidden="true">' + x.badge + '</b>' : '') + '</span>'
        + '<span class="tx"><span class="nm priv">' + esc(x.short) + '</span><span class="sb">' + role + '</span><span class="ct">' + x.all + (x.all === 1 ? ' post' : ' posts') + '</span></span></button>';
    }).join('') + '</div>';
    var chips = '<div class="pb-chips" role="group" aria-label="Show">' + TILES.map(function (f) {
      return '<button type="button" class="pb-chip t-' + f[0] + (S0[f[0]] ? '' : ' zero') + '" data-act="dvpfilter" data-v="' + f[0] + '" aria-pressed="' + (D.filter === f[0]) + '"><span class="lg">' + esc(f[1]) + '</span><span class="shrt">' + esc(f[2]) + '</span><b class="tn">' + S0[f[0]] + '</b></button>';
    }).join('') + '</div>';
    h += '<section class="pb-hero' + (D.post ? ' slim' : '') + '">'
      + (D.post ? '' : '<div class="pb-top"><div class="pb-tt"><h1>Posts</h1><p class="pb-focus">' + focus + '</p></div><div class="row pb-act">' + (ME.role === 'contractor' ? '' : '<button type="button" class="btn pb-bulk" data-act="dvbulkpick" aria-label="' + esc(D.bulk || 'Add numbers from LinkedIn files') + '" title="Pick one or more Post analytics files you exported from LinkedIn. Each one fills the numbers of its post." ' + (D.bulk ? 'disabled' : '') + '>' + upIc + '<span class="lbl">' + (D.bulk ? esc(D.bulk) : 'Add numbers from LinkedIn files') + '</span></button><input id="dv_bulk_files" type="file" multiple accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden>') + '<button type="button" class="btn pri" data-act="dvpnew">New post</button></div></div>')
      + people + chips + (D.who === 'all' ? '' : '<div class="pb-who priv">' + esc(E.personLine(tab)) + '</div>') + '</section>';
    var xs = mine.filter(inFilter), list;
    if (!all.length && !D.post) list = '<div class="card empty">No posts yet. Choose New post, pick whose post it is, and paste their draft.</div>';
    else if (!xs.length) list = '<div class="card empty">' + (D.who === 'all' ? 'Nothing here. Try another filter.' : 'Nothing here for ' + esc(tab.short) + '. Try another filter or tab.') + '</div>';
    else {
      var items = E.listOrder(xs), work = items.filter(function (p) { return p.status !== 'published'; }), live = items.filter(function (p) { return p.status === 'published'; });
      var shown = E.liveShown(live.length, D.filter, !!D.liveOpen[D.who]);
      var row = function (p) {
        var isLive = p.status === 'published', late = !isLive && p.scheduled_date && p.scheduled_date < t, c = E.dateChip(p);
        var ow = D.who === 'all' ? tabBy[E.ownerKey(p)] : null, oav = ow ? E.avatar(ow) : null;
        return '<button type="button" class="dv-row' + (isLive ? ' live' : ' work tn-' + E.tone(p, t) + (late ? ' late' : '')) + (ow ? ' hasav' : '') + '" data-act="dvpopen" data-id="' + esc(p.id) + '"><span class="dv-chip"><b>' + esc(c.d) + '</b><small>' + esc(c.m) + '</small></span>'
          + '<span class="mn"><span class="t priv">' + esc(p.title) + '</span><span class="d">' + (isLive ? '<span class="dv-livedot" aria-hidden="true"></span>' : '') + esc(E.rowLine(p, ownerName(p))).replace(/^Live/, '<b>Live</b>') + '<span class="dv-ref"> · ' + esc(refOf(p)) + '</span></span>' + (p.feedback ? '<span class="dv-rfb"><b class="priv">' + esc(p.feedback.via === 'logged' ? 'Changes asked' : p.feedback.who.split(' ')[0] + ' asked:') + '</b> <span class="priv">' + esc(p.feedback.note || 'No note written down.') + '</span></span>' : '') + '</span>'
          + (isLive ? '' : '<span class="dv-pills">' + (late ? pill('Past its date', 'bad') : '') + stPill(p, true) + '</span>')
          + (ow ? '<span class="' + oav.cls + ' sm oav" role="img" aria-label="' + esc('For ' + ow.name) + '" title="' + esc(ow.name) + '">' + esc(oav.ini) + phOf(E.photoOf(ow, D.data.people)) + '</span>' : '') + '</button>';
      };
      list = '<section class="card pb-lst">'
        + (work.length && live.length ? '<div class="dv-sep">To do</div>' : '') + work.map(row).join('')
        + (live.length ? (work.length ? '<div class="dv-sep">Live</div>' : '') + live.slice(0, shown).map(row).join('')
          + (live.length > shown ? '<button type="button" class="btn sm pb-more" data-act="dvplivemore" data-k="' + esc(D.who) + '">Show ' + (live.length - shown) + ' more live</button>'
            : (D.liveOpen[D.who] && live.length > 3 && D.filter !== 'live' ? '<button type="button" class="btn sm pb-more" data-act="dvplivemore" data-k="' + esc(D.who) + '">Show fewer</button>' : '')) : '')
        + '</section>';
    }
    var up = S0.upcoming.slice(0, 6);
    var side = '<aside class="pb-side" aria-label="At a glance"><section class="card pb-card"><div class="pb-ch"><h3>Coming up</h3><span class="eyebrow">Next 7 days</span></div>'
      + (up.length ? '<div class="pb-ups">' + up.map(function (p) {
        var late = p.scheduled_date < t, c = E.dateChip(p);
        return '<button type="button" class="pb-up' + (late ? ' late' : '') + '" data-act="dvpopen" data-id="' + esc(p.id) + '"><span class="dv-chip sm"><b>' + esc(c.d) + '</b><small>' + esc(c.m) + '</small></span><span class="mn"><span class="t priv">' + esc(p.title) + '</span><span class="d"><span class="priv">' + esc(ownerName(p)) + '</span> · ' + esc(late ? 'Past its date' : lab(ST, p.status)) + '</span></span></button>';
      }).join('') + '</div>' : '<div class="sm mut">Nothing dated in the next 7 days.</div>')
      + (S0.upcoming.length > up.length ? '<div class="sm mut">And ' + (S0.upcoming.length - up.length) + ' more.</div>' : '')
      + (S0.noDate ? '<div class="pb-nodate sm">' + S0.noDate + (S0.noDate === 1 ? ' post has' : ' posts have') + ' no date yet</div>' : '') + '</section>'
      + '<section class="card pb-card"><div class="pb-ch"><h3>Live</h3><span class="eyebrow">Last 30 days</span></div><div class="pb-big"><b class="tn">' + S0.live30 + '</b><span>' + (S0.live30 === 1 ? 'post went live' : 'posts went live') + '</span></div><div class="sm mut">' + S0.live + ' live in all.</div>'
      + '<button type="button" class="btn sm" data-act="tgo" data-id="analytics">All numbers</button></section></aside>';
    return h + '<div class="pb-body"><div class="pb-list stack">' + list + '</div>' + side + '</div></div>';
  };
  U.acts.dvplivemore = function (el) { var k = el.getAttribute('data-k'); D.liveOpen[k] = !D.liveOpen[k]; U.render(); };
  /* 1.9.44: pressing a tab or a status keeps the sideways scroll of its row, and brings the chosen one into view on a phone */
  function keepRow(el, sel, fn) {
    var row = el.closest ? el.closest(sel) : null, sl = row ? row.scrollLeft : 0;
    fn(); U.render();
    setTimeout(function () { var r = document.querySelector(sel); if (!r) return; r.scrollLeft = sl; var s = r.querySelector('[aria-pressed="true"]'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, 0);
  }
  /* 1.9.49: the saved LinkedIn photo sits over the initials. If it does not load, the initials show through. */
  function phOf(u) { return u ? '<i class="ph" style="background-image:url(' + esc(u) + ')"></i>' : ''; }
  U.acts.dvpwho = function (el) { keepRow(el, '.pb-people', function () { D.who = el.getAttribute('data-k') || 'all'; }); };

  function diffHtml(ops) {
    return '<div class="msgbox">' + ops.map(function (o) { return o.t === 'same' ? esc(o.s) : '<span style="background:' + (o.t === 'add' ? 'var(--ok-bg,#d7f2df)' : 'var(--bad-bg,#fbd9d9)') + ';' + (o.t === 'del' ? 'text-decoration:line-through' : '') + '">' + esc(o.s) + '</span>'; }).join('') + '</div><div class="sm mut" style="margin-top:4px">Green was added. Struck through red was removed.</div>';
  }
  /* ---- 1.9.11: the editor in clear sections. Which sections show and their order come from editorview.js (tested). ---- */
  function sec(key, title, body, opt) {
    opt = opt || {};
    return '<section class="dv-sec' + (opt.lead ? ' lead' : '') + '" data-sec="' + key + '"><div class="dv-sh"><h3>' + title + '</h3>' + (opt.right || '') + '</div>' + (opt.sub ? '<div class="sm mut dv-sub">' + opt.sub + '</div>' : '') + body + '</section>';
  }
  /* ---- 1.9.32: the post screen. Tabs, one main button with the rest behind the ... menu, and it saves by itself. ---- */
  var TAB_LABEL = { post: 'Post', preview: 'Preview', details: 'Details', comments: 'Comments', history: 'History', results: 'Results' };
  var SVG = function (d, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 20) + '" height="' + (w || 20) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var IC = {
    x: SVG('<path d="M6 6l12 12M18 6L6 18"/>'),
    dots: SVG('<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'),
    at: SVG('<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>', 18),
    smile: SVG('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8"/><circle cx="9" cy="10" r=".9" fill="currentColor"/><circle cx="15" cy="10" r=".9" fill="currentColor"/>', 18),
    copy: SVG('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', 18),
    phone: SVG('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', 18)
  };
  var EMOJI = ['👉', '👇', '✅', '❌', '🚀', '💡', '🔥', '🎯', '📈', '📌', '⚡', '✨', '🙌', '👏', '💪', '🤝', '❤️', '😊', '😅', '🤔', '👀', '🎉', '🏆', '⭐', '📣', '🧠', '⏳', '💬', '📍', '🌍', '➡️', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
  function pubCan(f) {
    if (!f.id || f.status === 'published' || (f.client_id && f.status !== 'approved' && f.status !== 'scheduled')) return undefined;
    publishBlock(f);   /* asks once per draft whether LinkedIn can take it */
    return D.pub && D.pub.info ? !!D.pub.info.can : undefined;
  }
  function wide() { return !!(window.matchMedia && window.matchMedia('(min-width: 821px)').matches); }
  function approvedLine(f) {
    var by = f.approved_by || '';
    return 'Approved, draft ' + esc(String(f.approved_version)) + (by ? (/\(approval link\)$/.test(by) ? ' on the link by ' + esc(by.replace(/ \(approval link\)$/, '')) : ', logged by ' + esc(by)) : '');
  }
  function postCard() {
    var f = D.post, E = window.UNSEditor, locked = f.status === 'published', isNew = !f.id, name = isNew ? ownerNameFromSel(f) : ownerName(f), dis = locked ? ' disabled' : '';
    var o = { canPublish: pubCan(f) }, tab = E.tabOk(f, D.tab || E.firstTab(f));
    if (tab === 'preview' && wide()) tab = E.firstTab(f);
    D.tab = tab;
    var fbOpen = f.status === 'feedback' ? ((f.notes && f.notes[0]) || f.feedback || null) : null;
    /* compact header: status, number and draft on one line, then the title and whose it is */
    var h = '<div class="card dv-card pe t-' + tab + '"><div class="pe-head"><div class="pe-hl">'
      + (f.id ? stPill(f, true) + '<span class="pe-ref">' + esc(refOf(f)) + (locked ? '' : ' · Draft <span id="p_ver">' + esc(String(f.version)) + '</span>') + '</span>' : '<span class="pe-ref">New post</span>')
      + '<span class="pe-saved" id="p_saved" aria-live="polite"></span><button type="button" class="pe-x" data-act="dvpclose" aria-label="Close" title="Close">' + IC.x + '</button></div>'
      + '<h2 class="priv dv-title">' + esc(f.id ? (f.title || 'Post') : 'New post') + '</h2>'
      + '<div class="pe-who">' + (name ? '<span>' + esc(name) + '</span>' : '') + (f.approved_version && !locked ? '<span class="pe-ok">' + approvedLine(f) + '</span>' : '')
      + (locked && f.url ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">Open the live post</a>' : '') + '</div></div>';
    h += '<div class="pe-tabs" role="tablist" aria-label="Post sections">' + E.tabs(f).map(function (t) {
      return '<button type="button" role="tab" class="pe-tab' + (t === 'preview' ? ' pe-only-phone' : '') + '" data-act="dvptab" data-v="' + t + '" aria-selected="' + (t === tab) + '">' + TAB_LABEL[t] + '</button>';
    }).join('') + '</div>';
    h += nextPanel(f);
    var sentWarn = f.client_id && (f.status === 'review' || f.status === 'approved' || f.status === 'scheduled')
      ? '<div class="pe-warn">The client has draft ' + esc(String(f.version)) + '. Changing the text makes a new draft and clears the approval.</div>' : '';
    var panes = {
      post: function () {
        return (isNew ? '<label class="f">Whose post<select id="p_owner">' + ownerOpts(f.sel || '') + '</select></label>' : '') + (fbOpen ? fbBox(fbOpen, true) : '') + sentWarn
          + inp('Title (for us, not shown on LinkedIn)', 'p_title', f.title, 'maxlength="160" autocomplete="off"')
          + '<div class="pe-tools">' + fmtBar('') + '<div class="pe-tools-r"><button type="button" class="pe-ib" data-act="dvpmen" aria-controls="p_men" title="Mention a person or a company" aria-label="Mention someone">' + IC.at + '<span>Mention</span></button><button type="button" class="pe-ib" data-act="dvpemoji" aria-expanded="false" aria-controls="p_emo" title="Add an emoji" aria-label="Add an emoji">' + IC.smile + '</button>'
          + '<button type="button" class="pe-ib" data-act="dvpcopy" title="Copy the post with its formatting" aria-label="Copy post">' + IC.copy + '<span>Copy post</span></button></div></div>'
          + '<div class="pe-men" id="p_men"' + (D.men && D.men.add ? '' : ' hidden') + '>' + (D.men && D.men.add ? menForm() : '') + '</div>'
          + '<div class="pe-emo" id="p_emo" hidden role="group" aria-label="Emoji">' + EMOJI.map(function (e) { return '<button type="button" data-act="dvpemo" data-e="' + e + '" aria-label="Add ' + e + '">' + e + '</button>'; }).join('') + '</div>'
          + '<label class="f">Post text<textarea id="p_body" rows="12" maxlength="3000" data-input="dvcount">' + esc(f.body || '') + '</textarea></label><div class="sm mut" id="p_count" style="margin-top:6px">' + countText(f.body || '') + '</div><div class="sm pe-mnote" id="p_mnote">' + menNote(f.body || '') + '</div>'
          + (f.id ? sec('visual', 'Visual', filesBlock(f)) : '');
      },
      results: function () { return sec('results', 'Results', '<div class="dv-res">' + numbersBlock(f) + takeawayBlock(f) + '</div>', { sub: 'Add the numbers a day after it went live, then say if it hit or missed.' }); },
      details: function () {
        if (locked) return sec('summary', 'Details', '<div class="dv-sum">' + esc(E.summary(f, name)) + '</div><div class="dv-form"><label class="f">Post type<select id="p_type">' + opts(PTYPES, f.post_type || 'text') + '</select></label><label class="f">Who writes it<select id="p_writer">' + opts(PEOPLE, f.owner || ME.name) + '</select></label><label class="f">Funnel stage<select id="p_stage">' + opts(STAGE_OPTS, f.stage || '') + '</select></label>' + pillarBox(ownerVal(f), f.pillar_id) + '</div>');
        return sec('details', 'Details', '<div class="dv-form">' + (isNew ? '' : '<div class="w"><label class="f">Whose post<select id="p_owner"' + dis + '>' + ownerOpts(ownerVal(f)) + '</select></label></div>')
          + '<label class="f">Post type<select id="p_type">' + opts(PTYPES, f.post_type || 'text') + '</select></label><label class="f">Who writes it<select id="p_writer">' + opts(PEOPLE, f.owner || ME.name) + '</select></label><label class="f">Funnel stage<select id="p_stage">' + opts(STAGE_OPTS, f.stage || '') + '</select></label>' + pillarBox(f.id ? ownerVal(f) : (f.sel || ''), f.pillar_id)
          + inp('Publish date', 'p_date', f.scheduled_date, 'type="date"') + inp('Time', 'p_time', f.post_time, 'type="time"')
          + '<label class="f w">Time zone<select id="p_tz">' + opts(ZONES, f.tz || '') + '</select></label>'
          + (isNew ? '<div class="w"><label class="f">First comment (optional: you paste it under the post once it is live)<textarea id="p_fc" rows="2" maxlength="1250">' + esc(f.first_comment || '') + '</textarea></label></div>' : '') + '</div>'
          + (isNew ? '<label class="cl-chk" id="p_srcrow" style="margin-top:10px;' + ((f.sel || '').indexOf('c:') === 0 ? '' : 'display:none') + '"><input type="checkbox" id="p_src" checked> <span>This is the client\'s own draft (kept as Draft 1, never edited)</span></label>' : '')
          + (isNew ? '<div class="sm mut" style="margin-top:10px">Choose whose post it is, then press Add post. After that, everything saves by itself.</div>' : ''));
      },
      comments: function () { return sec('comments', 'Planned comments', planBlock(f) + (locked && !f.logged ? firstCommentBlock(f) : '')); },
      history: function () {
        var old = (f.notes || []).filter(function (n) { return !fbOpen || n.id !== fbOpen.id; }).map(function (n) { return fbBox(n, false); }).join(''), c = commentsBlock(f);
        return (old || c ? sec('history', 'Feedback and notes', old + c) : '') + (f.id ? versionsBlock(f) : '');
      }
    };
    /* every pane is in the page (the forms read their fields), only the open one shows. Preview is the right column. */
    var left = E.tabs(f).filter(function (t) { return t !== 'preview'; }).map(function (t) {
      var show = t === tab || (tab === 'preview' && t === 'post' && wide());
      return '<div class="pe-pane" data-pane="' + t + '"' + (show ? '' : ' hidden') + '>' + panes[t]() + '</div>';
    }).join('');
    h += '<div class="dv-split"><div class="pe-left">' + left + '</div>'
      + '<div class="dv-prev stack" style="gap:10px"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h3>Preview</h3><div class="seg" role="group" aria-label="Preview size"><button type="button" data-act="dvpview" data-v="phone" aria-pressed="' + (D.view === 'phone') + '">Phone</button><button type="button" data-act="dvpview" data-v="desktop" aria-pressed="' + (D.view === 'desktop') + '">Desktop</button><button type="button" data-act="dvpview" data-v="both" aria-pressed="' + (D.view === 'both') + '">Both</button></div></div><div id="p_prev"></div>'
      + '<button type="button" class="btn pe-feed" data-act="dvpfeed">' + IC.phone + '<span>See it in the feed</span></button></div></div>';
    /* one main button, the rest behind ... */
    var main = E.primary(f, o), items = E.menu(f, o); D.menuItems = items;
    h += '<div class="dv-savebar pe-bar">' + (main ? '<button type="button" class="btn pri pe-main" data-act="dvpmain"' + (D.saving ? ' disabled' : '') + '>' + esc(main.label) + '</button>' : '<span class="sm mut">Live on LinkedIn. Changes save by themselves.</span>')
      + (items.length ? '<div class="pe-more"><button type="button" class="btn pe-dots" data-act="dvpmenu" aria-haspopup="menu" aria-expanded="' + !!D.menu + '" aria-label="More actions" title="More actions">' + IC.dots + '</button>'
        + (D.menu ? '<div class="pe-menu" role="menu">' + items.map(function (x, i) { return '<button type="button" role="menuitem" data-act="dvpm" data-i="' + i + '"' + (x.act === 'delete' || x.act === 'remove' ? ' class="danger"' : '') + '>' + esc(x.label) + '</button>'; }).join('') + '</div>' : '') + '</div>' : '')
      + '</div></div>';
    return h;
  }
  /* what you are in the middle of (approve, mark published, publish, approval link, delete), shown above the tabs only when asked */
  function nextPanel(f) {
    var h = '', cancel = '<button type="button" class="btn" data-act="dvpanel" data-v="">Cancel</button>';
    if (D.approving && f.status === 'review' && f.client_id)
      h += '<div class="stack" style="gap:8px"><label class="f">How did the client approve? (call, message)<input id="p_note" maxlength="300" placeholder="Said yes on the Thursday call" autocomplete="off"></label><div class="row"><button type="button" class="btn pri" data-act="dvpapprove"' + (D.saving ? ' disabled' : '') + '>Log approval of draft ' + esc(String(f.version)) + '</button><button type="button" class="btn" data-act="dvpapprcancel">Cancel</button></div></div>';
    if (D.panel === 'manual' && f.id && f.status !== 'published')
      h += '<div class="stack" style="gap:8px"><div class="sm mut">Posted it on LinkedIn yourself? Paste the link of the live post.</div><label class="f">Live LinkedIn link<input id="p_url" type="url" value="' + esc(f.url || '') + '" placeholder="https://www.linkedin.com/posts/..."></label><div class="row"><button type="button" class="btn pri" data-act="dvpmove" data-to="published"' + (D.saving ? ' disabled' : '') + '>Mark published</button>' + cancel + '</div></div>';
    var pub = D.pub && D.pub.key === pubKey(f) && D.pub.info;
    if (f.id && (D.panel === 'publish' || (pub && pub.unsure))) h += publishBlock(f) + (D.panel === 'publish' && !(D.pub && D.pub.sure) ? '<div class="row" style="margin-top:8px">' + cancel + '</div>' : '');
    if (D.panel === 'link') h += linkBlock(f) + '<div class="row" style="margin-top:8px">' + cancel + '</div>';
    if (f.confirmDel) h += '<div class="row" style="flex-wrap:wrap;gap:8px"><span class="sm">Delete this draft for good?</span><button type="button" class="btn danger" data-act="dvpdel">Yes, delete it</button><button type="button" class="btn" data-act="dvpdelkeep">Keep it</button></div>';
    if (f.confirmLiveDel) h += '<div class="row" style="flex-wrap:wrap;gap:8px"><span class="sm">Remove this post from UNS, with its numbers and notes? It stays on LinkedIn.</span><button type="button" class="btn" data-act="dvplivedel"' + (D.saving ? ' disabled' : '') + '>Yes, remove it from UNS</button><button type="button" class="btn" data-act="dvplivekeep">Keep it</button></div>';
    return h ? '<div class="pe-next">' + h + '</div>' : '';
  }
  function ownerNameFromSel(f) { var v = f.sel || ''; if (v.indexOf('c:') === 0) return clientName(v.slice(2)); if (v.indexOf('f:') === 0) return v.slice(2); return ''; }

  /* ---- Comments with set times (1.9.5) ---- */
  var CP_STATE = { waiting: ['Waiting', 'mut'], due: ['Due now', 'warn'], pin: ['Done, pin it', 'warn'], done: ['Done', 'good'] };
  function cpRead() {
    if (!D.cp) return;
    var au = document.getElementById('cp_auto'); if (au) D.cp.auto = au.checked;
    D.cp.rows = D.cp.rows.map(function (r, i) {
      var t = document.getElementById('cp_t_' + i), m = document.getElementById('cp_m_' + i), pn = document.getElementById('cp_p_' + i);
      return { text: t ? t.value : r.text, after_min: m ? m.value : r.after_min, pin: pn ? pn.checked : r.pin };
    });
  }
  function minutesText(m) { m = Number(m) || 0; return m === 0 ? 'as it goes live' : m < 60 ? m + ' min after live' : (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : (m / 60) + ' h') + ' after live'; }
  function planBlock(f) {
    if (!f.comment_plan) return '<div class="sm mut">Loading comments</div>';
    var editable = f.status === 'draft' || f.status === 'feedback';
    var h = '<div><div class="sm mut" style="margin-bottom:8px">Plan the comments here. When each is due, the app reminds ' + (f.client_id ? 'the client in their space, and you in the Inbox and on Discord.' : 'you in the Inbox and on Discord.') + ' If you switch on posting by themselves below, the app tries to post each one itself first, when LinkedIn allows it. Pinning is always done by hand.</div>';
    if (editable) {
      if (!D.cp || D.cp.id !== f.id) D.cp = { id: f.id, auto: !!f.auto_comments, rows: f.comment_plan.map(function (c) { return { text: c.text, after_min: c.after_min, pin: c.pin }; }) };
      h += D.cp.rows.map(function (r, i) {
        return '<div class="card tight" style="margin-bottom:8px"><div class="row" style="justify-content:space-between"><b>Comment ' + (i + 1) + '</b><button type="button" class="btn sm" data-act="dvcpdel" data-i="' + i + '">Remove</button></div>'
          + '<textarea id="cp_t_' + i + '" rows="2" maxlength="1250" style="margin-top:6px">' + esc(r.text || '') + '</textarea>'
          + '<div class="row" style="gap:12px;margin-top:6px;flex-wrap:wrap"><label class="row sm" style="gap:6px">Minutes after live <input id="cp_m_' + i + '" type="number" min="0" max="1440" step="1" inputmode="numeric" value="' + esc(String(r.after_min)) + '" style="width:90px"></label>'
          + '<label class="row sm" style="gap:6px"><input type="radio" name="cp_pin" id="cp_p_' + i + '"' + (r.pin ? ' checked' : '') + ' style="width:18px;height:18px;min-height:0;padding:0"> Pin this one</label></div></div>';
      }).join('');
      h += '<label class="row sm" style="gap:8px;margin:4px 0 10px;align-items:flex-start"><input type="checkbox" id="cp_auto"' + (D.cp.auto ? ' checked' : '') + ' style="width:18px;height:18px;min-height:0;padding:0;margin-top:2px"> <span>Post these comments by themselves when each is due' + (f.client_id ? ' (only after the client approves the draft; they see this on their approval link)' : '') + '</span></label>';
      h += '<div class="row" style="flex-wrap:wrap">' + (D.cp.rows.length < 5 ? '<button type="button" class="btn" data-act="dvcpadd">Add a comment</button>' : '')
        + (D.cp.rows.some(function (r) { return r.pin; }) ? '<button type="button" class="btn" data-act="dvcpnopin">No pin</button>' : '')
        + '<button type="button" class="btn pri" data-act="dvcpsave"' + (D.saving ? ' disabled' : '') + '>Save comments</button></div>';
      return h + '</div>';
    }
    if (!f.comment_plan.length) return h + '<div class="sm mut">No comments planned for this post.</div></div>';
    h += '<div class="sm mut" style="margin-bottom:8px">' + (f.auto_comments ? 'Posting by themselves: on.' + (f.client_id ? ' Only after the client has approved the draft.' : '') : 'Posting by themselves: off, you get reminders.') + '</div>';
    h += f.comment_plan.map(function (c, i) {
      var st = CP_STATE[c.state] || [c.state, ''], act = c.state === 'due' || c.state === 'pin';
      return '<div class="card tight" style="margin-bottom:8px"><div class="row" style="justify-content:space-between;gap:8px"><b>Comment ' + c.n + '</b>' + pill(st[0], st[1]) + '</div>'
        + '<div style="white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0">' + esc(c.text) + '</div>'
        + '<div class="sm mut">' + esc(minutesText(c.after_min)) + (c.pin ? ' · pin this one' : '') + (c.done_by ? ' · done by ' + esc(c.done_by) : '') + '</div>'
        + (act ? '<div class="row" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-act="dvcpcopy" data-i="' + i + '">Copy</button>'
          + (c.state === 'due' ? '<button type="button" class="btn sm pri" data-act="dvcpdone" data-id="' + esc(c.id) + '">Done</button>' : '')
          + (c.pin ? '<button type="button" class="btn sm' + (c.state === 'pin' ? ' pri' : '') + '" data-act="dvcpdone" data-id="' + esc(c.id) + '" data-pin="1">Done and pinned</button>' : '') + '</div>' : '')
        + '</div>';
    }).join('');
    if (f.status !== 'published') h += '<div class="sm mut">Frozen while the draft waits for approval or after it is approved. Move it back to draft to change them.</div>';
    return h + '</div>';
  }
  U.acts.dvcpadd = function () { cpRead(); if (D.cp && D.cp.rows.length < 5) { D.cp.rows.push({ text: '', after_min: D.cp.rows.length ? 60 : 2, pin: false }); U.render(); } };
  U.acts.dvcpdel = function (el) { cpRead(); if (D.cp) { D.cp.rows.splice(Number(el.getAttribute('data-i')), 1); U.render(); } };
  U.acts.dvcpnopin = function () { cpRead(); if (D.cp) { D.cp.rows.forEach(function (r) { r.pin = false; }); U.render(); } };
  U.acts.dvcpsave = function () {
    if (D.saving || !D.post || !D.post.id || !D.cp) return; cpRead();
    var id = D.post.id, rows = D.cp.rows.map(function (r) { return { text: String(r.text || '').trim(), after_min: Math.round(Number(r.after_min)), pin: !!r.pin }; });
    D.saving = true;
    api('PUT', '/posts/' + id + '/comment-plan', { comments: rows, auto: !!D.cp.auto }).then(function () { D.saving = false; return refresh(); }).then(function () { U.toast('Comments saved.'); return reopen(id); }).catch(fail);
  };
  U.acts.dvcpcopy = function (el) {
    var c = D.post && D.post.comment_plan && D.post.comment_plan[Number(el.getAttribute('data-i'))]; if (!c) return;
    try { navigator.clipboard.writeText(c.text).then(function () { U.toast('Comment copied.'); }, function () { U.toast('Could not copy. Select the text and copy it.'); }); } catch (e) { U.toast('Could not copy. Select the text and copy it.'); }
  };
  U.acts.dvcpdone = function (el) {
    if (D.saving || !D.post || !D.post.id) return; var id = D.post.id;
    D.saving = true;
    api('POST', '/posts/' + id + '/comment-plan/' + encodeURIComponent(el.getAttribute('data-id')) + '/done', el.getAttribute('data-pin') ? { pinned: true } : {})
      .then(function () { D.saving = false; U.toast('Ticked.'); return loadVersions(id); }).catch(fail);
  };

  /* ---- Publish now (1.9.4): one press puts an approved post on the right LinkedIn ---- */
  function pubKey(f) { return f.id + ':' + f.status + ':' + f.version; }
  function publishBlock(f) {
    if (f.client_id ? (f.status !== 'approved' && f.status !== 'scheduled') : f.status === 'published') return '';
    var P = D.pub;
    if (!P || P.key !== pubKey(f)) {
      var key = pubKey(f); D.pub = { key: key, info: null };
      api('GET', '/posts/' + f.id + '/publish').then(function (r) { if (D.pub && D.pub.key === key) { D.pub.info = r; U.render(); } })
        .catch(function (e) { if (D.pub && D.pub.key === key) { D.pub.info = { can: false, problem: e.message, target: {} }; U.render(); } });
      P = D.pub;
    }
    var h = '<div class="card tight" style="border-color:var(--brand)"><div class="eyebrow" style="margin-bottom:6px">Publish on LinkedIn</div>';
    if (!P.info) return h + '<div class="sm mut">Checking the LinkedIn connection</div></div>';
    var i = P.info, t = i.target || {}, who = t.name ? esc(t.name) + (t.kind === 'client' ? '' : '') : 'this person';
    var where = t.linkedin_name ? who + ' (LinkedIn: <span class="priv">' + esc(t.linkedin_name) + '</span>)' : who;
    var what = i.pdf ? ' with the PDF' : i.images ? ' with ' + (i.images === 1 ? 'the image' : i.images + ' images') : '';
    if (i.unsure) {
      h += '<div class="banner warn">We could not tell if the last try went out. Open LinkedIn and look before you do anything.</div>'
        + '<div class="sm" style="margin:8px 0">If it is there: paste its link below and press Mark published. If it is not there: try again.</div>'
        + (P.sure === 'retry' ? '<div class="row"><button type="button" class="btn pri" data-act="dvpubgo" data-retry="1"' + (P.sending ? ' disabled' : '') + '>' + (P.sending ? 'Sending' : 'Yes, it is not there. Post it now') + '</button><button type="button" class="btn" data-act="dvpubcancel">Cancel</button></div>'
          : '<button type="button" class="btn" data-act="dvpubask" data-v="retry">It is not on LinkedIn: try again</button>');
      return h + '</div>';
    }
    if (!i.can) {
      var hint = /not connected|ran out|Connect again|sign-in only/.test(i.problem || '') ? (t.kind === 'client' ? ' Connect it under Clients, on the client\'s LinkedIn card, or from their client door.' : ' Connect it in My account.') : '';
      h += '<div class="sm">' + esc(i.problem || 'This post cannot go out yet.') + esc(hint) + '</div>';
      if (i.last_error) h += '<div class="sm mut" style="margin-top:4px">Last try: ' + esc(i.last_error) + '</div>';
      return h + '</div>';
    }
    h += '<div class="sm" style="margin-bottom:8px">Goes to ' + where + what + ', public, right away. The first comment is not posted by the app: you get it ready to copy after.</div>';
    if (i.last_error) h += '<div class="sm mut" style="margin-bottom:8px">Last try: ' + esc(i.last_error) + '</div>';
    h += menPublishLine(i.mentions);
    h += P.sure === 'go'
      ? '<div class="row"><button type="button" class="btn pri" data-act="dvpubgo"' + (P.sending ? ' disabled' : '') + '>' + (P.sending ? 'Sending to LinkedIn' : 'Yes, post it now') + '</button><button type="button" class="btn" data-act="dvpubcancel"' + (P.sending ? ' disabled' : '') + '>Cancel</button></div>'
      : '<button type="button" class="btn pri" data-act="dvpubask" data-v="go">Publish now</button>';
    return h + '</div>';
  }
  function firstCommentBlock(f) {
    var j = D.justPublished;
    if (!j || j.id !== f.id || !f.first_comment) return '';
    return '<div class="card tight"><b>Now add the first comment</b><div class="sm mut" style="margin:4px 0 8px">LinkedIn does not let the app post it. Copy it, open the live post and paste it as a comment.</div>'
      + '<textarea id="p_fcopy" rows="3" readonly>' + esc(f.first_comment) + '</textarea><div class="row" style="margin-top:8px"><button type="button" class="btn pri" data-act="dvpfccopy">Copy first comment</button>'
      + (f.url ? '<a class="btn" href="' + esc(f.url) + '" target="_blank" rel="noopener noreferrer">Open the live post</a>' : '') + '</div></div>';
  }
  U.acts.dvpubask = function (el) { if (D.pub) { D.pub.sure = el.getAttribute('data-v'); U.render(); } };
  U.acts.dvpubcancel = function () { if (D.pub && !D.pub.sending) { D.pub.sure = null; D.panel = null; U.render(); } };
  U.acts.dvpubgo = function (el) {
    if (!D.post || !D.post.id || !D.pub || D.pub.sending) return;
    var id = D.post.id, retry = el.getAttribute('data-retry') === '1';
    D.pub.sending = true; U.render();
    api('POST', '/posts/' + id + '/publish', retry ? { retry_unsure: true } : {})
      .then(function (r) { D.pub = null; D.panel = null; D.justPublished = { id: id, url: r.url }; if (D.post && D.post.first_comment) D.tab = 'comments'; return refresh().then(function () { (U.done ? U.done('Posted to LinkedIn', { link: r.url, label: 'Open on LinkedIn' }) : U.toast('Live on LinkedIn.')); return reopen(id); }); })
      .catch(function (e) { D.pub = null; if (e.message !== 'auth') (U.oops ? U.oops('Not posted. ' + e.message) : U.toast('<b>Not posted.</b> ' + esc(e.message))); U.render(); });
  };
  U.acts.dvpfccopy = function () {
    var t = document.getElementById('p_fcopy'); if (!t) return;
    var done = function () { U.toast('First comment copied.'); };
    try { navigator.clipboard.writeText(t.value).then(done, function () { t.focus(); t.select(); U.toast('Press Ctrl+C to copy.'); }); } catch (e) { t.focus(); t.select(); U.toast('Press Ctrl+C to copy.'); }
  };

  /* ---- approval link and comments (1.8.4) ---- */
  function untilText(iso) { try { return new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  /* 1.9.13: the approval message, for WhatsApp or email (the same words the server sends) */
  function approvalText(f, url) { var first = (clientName(f.client_id) || 'there').split(' ')[0]; return 'Hi ' + first + ', a post is ready for your yes: "' + String(f.title || 'your post').slice(0, 120) + '".\nRead it, comment on any line, or approve it here (the link works for 24 hours): ' + url; }
  function waShare(f, url) { return 'https://wa.me/?text=' + encodeURIComponent(approvalText(f, url)); }
  U.acts.dvpmaillink = function () {
    if (D.saving || !D.post || !D.newLink) return; D.saving = true;
    api('POST', '/posts/' + D.post.id + '/link/email', { url: D.newLink.url }).then(function () { D.saving = false; U.toast('Emailed to the client.'); U.render(); }).catch(fail);
  };
  function linkBlock(f) {
    if (!f.id || f.status !== 'review' || !f.client_id) return '';
    var h = '<div><div class="eyebrow" style="margin-bottom:6px">Approval link</div>';
    if (D.newLink && D.newLink.id === f.id) {
      h += '<label class="f">Send this to the client. It works for 24 hours, until ' + esc(untilText(D.newLink.expires_at)) + '<input id="p_link" readonly value="' + esc(D.newLink.url) + '"></label><div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap"><button type="button" class="btn pri" data-act="dvpcopylink">Copy link</button><a class="btn" href="' + esc(waShare(f, D.newLink.url)) + '" target="_blank" rel="noopener noreferrer">Send by WhatsApp</a><button type="button" class="btn" data-act="dvpmaillink"' + (D.saving ? ' disabled' : '') + '>Send by email</button><button type="button" class="btn" data-act="dvpunlink">Stop sharing</button></div>'
        + '<div class="sm mut" style="margin-top:6px">If the client has the UNS app and is signed in, the link opens the post in their space.</div>'
        + '<div class="sm mut" style="margin-top:6px">This link is shown only now. If you lose it, make a new one: the old one stops working.</div>';
    } else {
      var active = (f.links || []).some(function (l) { return l.state === 'open'; });
      h += '<div class="sm mut" style="margin-bottom:8px">Makes a private link for draft ' + esc(String(f.version)) + '. The client opens it with no sign-in, reads the post, comments and approves. It lasts 24 hours. A new link switches the old one off.</div><div class="row"><button type="button" class="btn pri" data-act="dvplink"' + (D.saving ? ' disabled' : '') + '>' + (active ? 'Make a new link' : 'Make approval link') + '</button>' + (active ? '<button type="button" class="btn" data-act="dvpunlink">Stop sharing</button>' : '') + '</div>';
    }
    var ls = f.links || [];
    if (ls.length) h += '<div style="margin-top:8px">' + ls.slice(0, 4).map(function (l) { return '<div class="dv-ver">Draft ' + esc(String(l.version)) + ' · ' + esc({ open: 'open', approved: 'approved', changes: 'changes asked', expired: 'expired', revoked: 'switched off', stale: 'out of date' }[l.state] || l.state) + ' · opened ' + esc(String(l.opened)) + ' time' + (l.opened === 1 ? '' : 's') + '</div>'; }).join('') + '</div>';
    return h + '</div>';
  }
  function commentsBlock(f) {
    var cs = f.comments || []; if (!cs.length) return '';
    var tops = cs.filter(function (c) { return !c.parent_id; });
    return '<div>' + tops.map(function (c) {
      var reps = cs.filter(function (r) { return r.parent_id === c.id; });
      return '<div class="dv-ver" style="padding:8px 0;border-top:1px solid var(--line)"><div><b>' + esc(c.by_name) + '</b> · draft ' + esc(String(c.version)) + (c.resolved ? ' ' + pill('Resolved', 'good') : '') + '</div>' + (c.quote ? '<div style="border-left:3px solid var(--line);padding-left:8px;margin:4px 0">' + esc(c.quote) + '</div>' : '') + '<div style="color:var(--text,inherit)">' + esc(c.text) + '</div>'
        + reps.map(function (r) { return '<div style="margin:6px 0 0 12px;padding-left:8px;border-left:2px solid var(--line)"><b>' + esc(r.side === 'us' ? r.by_name + ' (us)' : r.by_name) + '</b>: ' + esc(r.text) + '</div>'; }).join('')
        + '<div class="row" style="margin-top:6px"><input id="rp_' + esc(c.id) + '" placeholder="Reply" maxlength="500" style="flex:1 1 160px"><button type="button" class="btn sm" data-act="dvpreply" data-id="' + esc(c.id) + '">Reply</button><button type="button" class="btn sm" data-act="dvpresolve" data-id="' + esc(c.id) + '" data-v="' + (c.resolved ? 0 : 1) + '">' + (c.resolved ? 'Reopen' : 'Resolve') + '</button></div></div>';
    }).join('') + '</div>';
  }
  U.acts.dvplink = function () {
    if (D.saving || !D.post || !D.post.id) return; var id = D.post.id; D.saving = true;
    api('POST', '/posts/' + id + '/link', {}).then(function (r) { D.saving = false; D.newLink = { id: id, url: r.url, expires_at: r.expires_at }; U.render(); return loadVersions(id); }).catch(fail);
  };
  U.acts.dvpcopylink = function (el) { var i = document.getElementById('p_link'); if (i) { i.select(); U.copy(i.value, el); } };
  U.acts.dvpunlink = function () {
    if (!D.post || !D.post.id) return; var id = D.post.id;
    api('POST', '/posts/' + id + '/link/revoke', {}).then(function () { D.newLink = null; U.toast('Link switched off.'); U.render(); return loadVersions(id); }).catch(fail);
  };
  U.acts.dvpreply = function (el) {
    var cid = el.getAttribute('data-id'), box = document.getElementById('rp_' + cid), t = box ? box.value.trim() : ''; if (!t || !D.post) return; var id = D.post.id;
    api('POST', '/posts/' + id + '/comments', { text: t, parent_id: cid }).then(function () { return loadVersions(id); }).then(function () { U.toast('Reply sent.'); }).catch(fail);
  };
  U.acts.dvpresolve = function (el) {
    if (!D.post) return; var id = D.post.id;
    api('PATCH', '/posts/' + id + '/comments/' + el.getAttribute('data-id'), { resolved: el.getAttribute('data-v') === '1' }).then(function () { return loadVersions(id); }).catch(fail);
  };
  function versionsBlock(f) {
    var vs = f.versions;
    if (!vs) return '<div class="sm mut">Loading drafts...</div>';
    var h = '<div><div class="eyebrow" style="margin-bottom:6px">Drafts</div>' + vs.map(function (v, i) {
      return '<div class="dv-ver"><b>Draft ' + esc(String(v.n)) + '</b> · ' + esc(v.source === 'client' ? 'from the client' : 'our edit') + ' · ' + esc(String(v.at).slice(0, 10)) + ' · ' + esc(v.by || '')
        + (vs[i + 1] ? ' <button type="button" class="btn sm" data-act="dvpcmp" data-from="' + vs[i + 1].n + '" data-to="' + v.n + '">Compare with draft ' + vs[i + 1].n + '</button>' : '') + '</div>';
    }).join('') + '</div>';
    if (D.cmp && D.cmp.id === f.id) h += '<div><div class="eyebrow" style="margin:6px 0">Draft ' + D.cmp.from + ' to draft ' + D.cmp.to + '</div>' + (D.cmp.ops ? diffHtml(D.cmp.ops) : '<div class="sm mut">Loading...</div>') + '</div>';
    return h;
  }

  /* ---- the feed preview and files (1.8.5) ---- */
  function fileUrl(f) { return '/app/api/posts/' + D.post.id + '/files/' + f.id; }
  function openQuotes(f) { return (f.comments || []).filter(function (c) { return !c.parent_id && c.quote && !c.resolved; }).map(function (c) { return c.quote; }); }
  /* ---- 1.9.9: formatting toolbar and counts. LinkedIn has no bold or italic, so fmt.js swaps in Unicode look-alike letters. ---- */
  var FMT = [['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['underline', '<u>U</u>', 'Underline'], ['strike', '<s>S</s>', 'Strikethrough'], ['bullet', '&bull; List', 'Bullet list'], ['number', '1. List', 'Numbered list']];
  function fmtBar(dis) {
    if (!window.UNSFmt) return '';
    return '<div class="dv-tbrow"><div class="dv-tb" role="toolbar" aria-label="Format the post text">' + FMT.map(function (x, i) { return (i === 4 ? '<span class="sep" aria-hidden="true"></span>' : '') + '<button type="button" data-act="dvfmt" data-k="' + x[0] + '" title="' + x[2] + ' (select words first, press again to undo)" aria-label="' + x[2] + '"' + dis + '>' + x[1] + '</button>'; }).join('') + '</div></div>';
  }
  function countText(body) {
    var s = body || '', u = window.UNSFmt ? window.UNSFmt.counts(s) : { chars: s.length, words: 0 };
    return s.length.toLocaleString('en-US') + ' of 3,000 characters · ' + u.words + (u.words === 1 ? ' word' : ' words') + (u.chars < s.length ? ' · styled letters and emoji count as two' : '');
  }
  U.acts.dvfmt = function (el) {
    var ta = document.getElementById('p_body'), F = window.UNSFmt; if (!ta || ta.disabled || !F) return;
    var k = el.getAttribute('data-k'), a = ta.selectionStart, b = ta.selectionEnd, isList = k === 'bullet' || k === 'number';
    if (!isList && a === b) { U.toast('Select the words to style first.'); ta.focus(); return; }
    var r = isList ? F.list(ta.value, a, b, k) : F.style(ta.value, a, b, k);
    if (r.text.length > 3000) { U.toast('That would go over 3,000 characters.'); return; }
    ta.value = r.text; ta.focus(); ta.setSelectionRange(r.start, r.end);
    ta.dispatchEvent(new Event('input', { bubbles: true }));   /* updates the preview, the count and, on a live post, saves */
  };
  /* 1.9.32: the owner's LinkedIn photo and headline, for the preview */
  function faceOf(f) {
    var P = (D.data && D.data.people) || {}, sel = f.id ? ownerVal(f) : (f.sel || ''), x = null;
    if (sel.indexOf('c:') === 0) x = (P.clients || {})[sel.slice(2)]; else if (sel.indexOf('f:') === 0) x = (P.founders || {})[sel.slice(2)];
    var own = sel.indexOf('f:') === 0 && /^(Tabish|Ali|Mehak)$/.test(sel.slice(2)) ? '/app/people/' + sel.slice(2).toLowerCase() + '.png' : null;   /* the app photo when none was uploaded */
    return { photo: (x && x.photo) || own, headline: x && x.headline || null };
  }
  function previewOpts() {
    var f = D.post, nm = f.id ? ownerName(f) : ownerNameFromSel(f), face = faceOf(f);
    return { name: nm, photo: face.photo, headline: face.headline, sub: 'Now', body: f.body || '', marks: openQuotes(f), files: f.id ? (f.files || []) : [], urlOf: fileUrl, comments: window.UNSFeed.commentList(f.first_comment, f.comment_plan), counts: f.numbers || null };
  }
  U.acts.dvpfeed = function () { if (!D.post || !window.UNSFeed || !window.UNSFeed.openFeed) return; window.UNSFeed.openFeed(previewOpts(), D.view === 'desktop' ? 'desktop' : 'phone'); };
  function mountPreview() {
    var box = document.getElementById('p_prev'), f = D.post; if (!box || !f || !window.UNSFeed) return;
    var nm = f.id ? ownerName(f) : ownerNameFromSel(f);
    D.prevKey = nm + '|' + (f.first_comment || '') + '|' + D.view;   /* the photo follows the name */
    box.textContent = '';
    var face = faceOf(f), o = { name: nm, photo: face.photo, headline: face.headline, sub: 'Now', body: f.body || '', marks: openQuotes(f), files: f.id ? (f.files || []) : [], urlOf: fileUrl, comments: window.UNSFeed.commentList(f.first_comment, f.comment_plan), size: D.view, counts: f.numbers || null };
    box.appendChild(D.view === 'both' ? window.UNSFeed.pair(o) : window.UNSFeed.card(o));
  }
  function filesBlock(f) {
    if (!f.id) return '<div class="sm mut">Save the post first, then add images or a PDF.</div>';
    var fs = f.files || [], can = f.status === 'draft' || f.status === 'feedback' || f.status === 'published';
    var h = '<div><div class="row" style="justify-content:flex-end;gap:6px;flex-wrap:wrap">' + (can ? '<div class="row" style="gap:6px"><button type="button" class="btn sm" data-act="dvfpaste"' + (D.uploading ? ' disabled' : '') + '>Paste image</button><button type="button" class="btn sm" data-act="dvfpick"' + (D.uploading ? ' disabled' : '') + '>Add images or PDF</button></div>' : '') + '</div>'
      + '<input type="file" id="p_files" accept="image/jpeg,image/png,image/gif,image/webp,application/pdf" multiple style="display:none">';
    if (D.uploading) h += '<div class="sm mut" style="margin:6px 0">' + esc(D.uploading) + '</div>';
    if (!fs.length) h += '<div class="sm mut" style="margin-top:6px">' + (can ? (f.status === 'published' ? 'Add the visual that went out: images, a GIF, a carousel PDF, or a cover screenshot for a video. Copied an image on LinkedIn? Press Paste image, or Ctrl+V.' : 'Up to 20 images, or one PDF for a carousel. 15 MB each.') : 'No images or PDF on this draft.') + '</div>';
    else h += '<div class="dv-files">' + fs.map(function (x, i) {
      var thumb = x.kind === 'image' ? '<img src="' + esc(fileUrl(x)) + '" alt="" loading="lazy">' : '<span class="dv-pdf">PDF</span>';
      return '<div class="dv-file">' + thumb + '<div class="mn"><div class="t" style="overflow-wrap:anywhere">' + esc(x.name) + '</div><div class="sm mut">' + esc(Math.max(1, Math.round(x.size / 1024)) + ' KB') + '</div></div>'
        + '<a class="btn sm" href="' + esc(fileUrl(x) + '?download=1') + '" download aria-label="' + esc('Download ' + x.name) + '">Download</a>'   // 1.9.20: save the creative
        + (can ? (i > 0 ? '<button type="button" class="btn sm" data-act="dvfmove" data-id="' + esc(x.id) + '" data-to="' + (i - 1) + '" aria-label="Move earlier">&larr;</button>' : '') + (i < fs.length - 1 ? '<button type="button" class="btn sm" data-act="dvfmove" data-id="' + esc(x.id) + '" data-to="' + (i + 1) + '" aria-label="Move later">&rarr;</button>' : '') + '<button type="button" class="btn sm" data-act="dvfdel" data-id="' + esc(x.id) + '">Remove</button>' : '') + '</div>';
    }).join('') + '</div>';
    if (!can && f.status !== 'published') h += '<div class="sm mut" style="margin-top:6px">Files are frozen while the draft waits for approval or after it is approved. Move it back to draft to change them.</div>';
    return h + '</div>';
  }
  function dims(file) {
    return new Promise(function (res) {
      if (!/^image\//.test(file.type)) return res(null);
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { res({ w: im.naturalWidth, h: im.naturalHeight }); URL.revokeObjectURL(u); };
      im.onerror = function () { res(null); URL.revokeObjectURL(u); };
      im.src = u;
    });
  }
  function upload(id, file) {
    return dims(file).then(function (d) {
      var h = { 'x-uns': '1', 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name || 'file') };
      if (d) { h['x-image-w'] = String(d.w); h['x-image-h'] = String(d.h); }
      return fetch('/app/api/posts/' + id + '/files', { method: 'POST', credentials: 'same-origin', headers: h, body: file })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((file.name || 'File') + ': ' + (j.error || 'not saved')); return j; }); });
    });
  }
  function canFiles() { var f = D.post; return !!(f && f.id && (f.status === 'draft' || f.status === 'feedback' || f.status === 'published')); }
  /* 1.9.9.1: paste a copied image (LinkedIn gives WebP or PNG) anywhere in the open post, or press Paste image */
  function addPasted(picked) {
    if (!picked.length) return false;
    uploadList(picked.map(function (x) { try { return new File([x.blob], x.name, { type: x.type }); } catch (e) { x.blob.name = x.name; return x.blob; } }));
    return true;
  }
  document.addEventListener('paste', function (e) {
    if (!canFiles() || !window.UNSClip || !e.clipboardData) return;
    var picked = window.UNSClip.images(e.clipboardData.files, Date.now());
    if (!picked.length) return;   /* plain text pastes as usual */
    e.preventDefault(); addPasted(picked);
  });
  U.acts.dvfpaste = function () {
    if (!canFiles() || !window.UNSClip) return;
    var how = 'Copy the image first. Then press Ctrl+V here, or long-press in the post text and choose Paste.';
    if (!navigator.clipboard || !navigator.clipboard.read) { U.toast(how); return; }
    navigator.clipboard.read().then(function (items) {
      var blobs = [];
      return Promise.all(items.map(function (it) {
        var t = (it.types || []).filter(function (x) { return /^image\/(png|jpeg|gif|webp)$/.test(x); })[0];
        return t ? it.getType(t).then(function (b) { blobs.push(b); }) : null;
      })).then(function () { if (!addPasted(window.UNSClip.images(blobs, Date.now()))) U.toast('No image on the clipboard. ' + how); });
    }).catch(function () { U.toast('The browser did not let the app read the clipboard. ' + how); });
  };
  function uploadList(list) {
    var id = D.post.id, i = 0, errs = [];
    if (!list.length) return;
    (function next() {
      if (i >= list.length) { D.uploading = ''; if (errs.length) U.toast('<b>Some files were not added.</b> ' + esc(errs.join(' '))); else U.toast(list.length === 1 ? 'File added.' : list.length + ' files added.'); return loadVersions(id).then(refresh); }
      D.uploading = 'Uploading ' + (i + 1) + ' of ' + list.length + '...'; U.render();
      upload(id, list[i]).catch(function (er) { errs.push(er.message); }).then(function () { i++; next(); });
    })();
  }
  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'p_files' || !D.post || !D.post.id) return;
    uploadList([].slice.call(e.target.files || []));
  });
  U.acts.dvfpick = function () { var i = document.getElementById('p_files'); if (i) i.click(); };
  U.acts.dvfdel = function (el) { if (!D.post) return; var id = D.post.id; api('DELETE', '/posts/' + id + '/files/' + el.getAttribute('data-id')).then(function () { return loadVersions(id); }).then(function () { U.toast('Removed.'); }).catch(fail); };
  U.acts.dvfmove = function (el) { if (!D.post) return; var id = D.post.id; api('PATCH', '/posts/' + id + '/files/' + el.getAttribute('data-id'), { position: +el.getAttribute('data-to') }).then(function () { return loadVersions(id); }).catch(fail); };
  U.acts.dvpfilter = function (el) { keepRow(el, '.pb-chips', function () { D.filter = el.getAttribute('data-v'); }); };
  U.acts.dvpview = function (el) { if (!window.UNSFeed) return; D.view = window.UNSFeed.pickSize(el.getAttribute('data-v'), D.view); window.UNSFeed.saveSize(store(), VIEWKEY, D.view); U.render(); };
  U.acts.dvpnew = function () { D.post = { id: null, title: '', body: '', sel: '', owner: ME.name || 'Tabish', scheduled_date: '', post_time: '', tz: '', first_comment: '', post_type: 'text', status: 'draft', version: 1, src: 'client' }; D.cmp = null; D.approving = false; U.render(); window.scrollTo(0, 0); };
  /* 1.9.7: other screens (Calendar, Analytics) open a post here: U.openPost(id) */
  U.postOpen = function () { return !!D.post; };   /* 1.9.11: the team strip hides while a post is open */
  U.openPost = function (id) { D.pendingOpen = id; D.pendingAt = Date.now(); D.post = null; D.at = 0; U.go('posts'); load(true); window.scrollTo(0, 0); };

  /* ---- Numbers (1.9.7): one gate. Type them, or upload LinkedIn's export file and every number is read from it. ---- */
  var NB_TYPED = [['impressions', 'Impressions'], ['reactions', 'Reactions'], ['comments', 'Comments'], ['reposts', 'Reposts'], ['saves', 'Saves']];
  var NB_FILE = [['members_reached', 'Members reached'], ['video_views', 'Video views'], ['watch_seconds', 'Watch time'], ['profile_views', 'Profile viewers'], ['followers_gained', 'Followers gained'], ['link_clicks', 'Link clicks'], ['sends', 'Sends']];
  function fmtNum(n) { return n == null ? '' : Number(n).toLocaleString('en-US'); }
  function watchText(s) { if (s == null) return ''; var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + 'h ' : '') + (h || m ? m + 'm ' : '') + x + 's'; }
  function numbersBlock(f) {
    var n = f.numbers || null, due = !n && f.published_at && Date.now() - Date.parse(f.published_at) > 864e5;
    var h = '<div class="card tight stack" style="gap:10px' + (due ? ';border-color:var(--warn,#d97706)' : '') + '"><div class="row" style="justify-content:space-between"><div class="eyebrow">Numbers</div>'
      + (n ? pill(n.source === 'file' ? 'From the LinkedIn file' : n.source === 'page' ? 'From the analytics page' : 'Typed in', 'good') : pill(due ? 'Add numbers' : 'No numbers yet', due ? 'warn' : 'mut')) + '</div>';
    var two = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px';
    h += '<div style="' + two + '">' + NB_TYPED.map(function (k) { return '<label class="f">' + k[1] + '<input id="nb_' + k[0] + '" type="number" min="0" step="1" inputmode="numeric" value="' + esc(n && n[k[0]] != null ? String(n[k[0]]) : '') + '"></label>'; }).join('') + '</div>'
      + '<div class="row" style="flex-wrap:wrap;gap:8px"><span class="sm mut">Typed numbers save on their own. Or</span><button type="button" class="btn sm" data-act="dvnbpick"' + (D.saving ? ' disabled' : '') + '>Upload LinkedIn file</button><input id="nb_file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden data-change="dvnbfile"></div>'
      + '<div class="sm mut">The file fills in everything. On LinkedIn open the post, press View analytics, then Export.</div>';
    if (n && NB_FILE.some(function (k) { return n[k[0]] != null; })) {
      h += '<div style="' + two + '">' + NB_FILE.filter(function (k) { return n[k[0]] != null; }).map(function (k) { return '<div class="card tight" style="padding:8px 10px"><div class="sm mut">' + esc(k[1]) + '</div><b>' + esc(k[0] === 'watch_seconds' ? watchText(n[k[0]]) : fmtNum(n[k[0]])) + '</b></div>'; }).join('') + '</div>';
    }
    if (n && n.viewers && n.viewers.length) {
      h += '<div><div class="sm mut" style="margin-bottom:4px">Who saw it</div><div class="stack" style="gap:2px">' + n.viewers.slice(0, 12).map(function (v) { return '<div class="row sm" style="justify-content:space-between"><span><span class="mut">' + esc(v.cat) + ':</span> ' + esc(v.value) + '</span><b>' + esc(String(v.pct)) + '%</b></div>'; }).join('') + '</div></div>';
    }
    h += readingsBlock(f.readings || []);
    return h + '</div>';
  }
  /* 1.9.27: every saving of numbers, newest first, so you see the post grow */
  var RD_SRC = { typed: 'typed', file: 'file', page: 'analytics page' };
  function readingsBlock(list) {
    if (list.length < 2) return '';
    var cols = [['impressions', 'Impr.'], ['reactions', 'React.'], ['comments', 'Comm.'], ['reposts', 'Rep.']];
    return '<div><div class="sm mut" style="margin-bottom:4px">How it grew (' + list.length + ' readings)</div><div style="overflow-x:auto"><table class="sm" style="width:100%;border-collapse:collapse">'
      + '<tr class="mut"><th style="text-align:left;font-weight:500">When</th>' + cols.map(function (c) { return '<th style="text-align:right;font-weight:500">' + c[1] + '</th>'; }).join('') + '</tr>'
      + list.slice(0, 12).map(function (r) {
        var n = r.numbers || {}, d = new Date(r.at);
        return '<tr title="' + esc((RD_SRC[r.source] || r.source) + (r.by ? ', by ' + r.by : '')) + '"><td>' + esc(isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) + '</td>'
          + cols.map(function (c) { return '<td style="text-align:right">' + esc(n[c[0]] == null ? '' : fmtNum(n[c[0]])) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</table></div></div>';
  }
  U.acts.dvnbsave = function () {
    if (D.saving || !D.post) return; var id = D.post.id, n = D.post.numbers || {}, b = { profile_views: n.profile_views, dms: n.dms };
    NB_TYPED.forEach(function (k) { b[k[0]] = val('nb_' + k[0]).trim(); });
    D.saving = true;
    api('PUT', '/posts/' + id + '/stats', b).then(function () { D.saving = false; U.toast('Numbers saved.'); return loadVersions(id); }).catch(fail);
  };
  /* ---- 1.9.8: the takeaway, and saving live posts on their own ---- */
  var VERD = [['hit', 'Hit'], ['ok', 'OK'], ['miss', 'Miss']];
  function takeawayBlock(f) {
    var v = f.verdict || '';
    return '<div class="card tight stack" style="gap:8px"><div class="row" style="justify-content:space-between"><div class="eyebrow">Takeaway</div>' + (f.takeaway_by ? '<span class="sm mut">by ' + esc(f.takeaway_by) + '</span>' : '') + '</div>'
      + '<div class="sm mut">After the numbers are in: did it hit or miss, and what do we do next? For us only, the client never sees it.</div>'
      + '<div class="seg" role="group" aria-label="Hit or miss">' + VERD.map(function (x) { return '<button type="button" data-act="dvverd" data-v="' + x[0] + '" aria-pressed="' + (v === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>'
      + '<label class="f">What to do next<textarea id="tk_note" rows="3" maxlength="500" placeholder="The hook worked. Do a part two next week.">' + esc(f.takeaway || '') + '</textarea></label></div>';
  }
  var timers = {};
  function later(key, ms, fn) { clearTimeout(timers[key]); timers[key] = setTimeout(fn, ms); }
  function savedNote(txt) { var s = document.getElementById('p_saved'); if (s) s.textContent = txt; }
  function saveTakeaway(id) {
    var f = D.post; if (!f || f.id !== id) return;
    savedNote('Saving...');
    api('PUT', '/posts/' + id + '/takeaway', { verdict: f.verdict || null, note: f.takeaway || '' })
      .then(function (r) { if (D.post && D.post.id === id) { D.post.takeaway_by = (r.verdict || r.takeaway) ? (ME.name || D.post.takeaway_by) : null; } savedNote('Saved.'); })
      .catch(function (e) { savedNote(''); U.toast('<b>Not saved.</b> ' + esc(e.message)); });
  }
  U.acts.dvverd = function (el) {
    var f = D.post; if (!f) return; var v = el.getAttribute('data-v'); f.verdict = f.verdict === v ? null : v;
    var n = document.getElementById('tk_note'); if (n) f.takeaway = n.value;
    [].forEach.call(document.querySelectorAll('[data-act=dvverd]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === f.verdict)); });
    saveTakeaway(f.id);
  };
  function saveLive(id) {
    var f = D.post; if (!f || f.id !== id || f.status !== 'published') return;
    var b = {}, now = { title: val('p_title').trim(), body: val('p_body'), post_type: val('p_type'), owner: val('p_writer'), stage: val('p_stage'), pillar_id: val('p_pillar') }, last = f.liveSaved || {};
    Object.keys(now).forEach(function (k) { if (now[k] !== (k in last ? last[k] : f['_' + k + '0'])) b[k] = now[k]; });
    if (!b.title && 'title' in b) { savedNote('A title is needed.'); return; }
    if (!Object.keys(b).length) return;
    savedNote('Saving...');
    api('PATCH', '/posts/' + id, b).then(function () { f.liveSaved = Object.assign({}, last, b); Object.keys(b).forEach(function (k) { f[k] = b[k]; }); savedNote('Saved.'); })
      .catch(function (e) { savedNote(''); U.toast('<b>Not saved.</b> ' + esc(e.message)); });
  }
  function saveNumbers(id) {
    var f = D.post; if (!f || f.id !== id) return; var n = f.numbers || {}, b = { profile_views: n.profile_views, dms: n.dms }, any = false;
    NB_TYPED.forEach(function (k) { b[k[0]] = val('nb_' + k[0]).trim(); if (b[k[0]] !== '') any = true; });
    if (!any) return;
    savedNote('Saving...');
    api('PUT', '/posts/' + id + '/stats', b).then(function () { f.numbers = Object.assign({}, n, { source: 'typed' }); NB_TYPED.forEach(function (k) { f.numbers[k[0]] = b[k[0]] === '' ? null : +b[k[0]]; }); savedNote('Saved.'); })
      .catch(function (e) { savedNote(''); U.toast('<b>Not saved.</b> ' + esc(e.message)); });
  }
  document.addEventListener('input', function (e) {
    var el = e.target, f = D.post; if (!el || !el.id || !f || !f.id || f.status !== 'published') return;
    if (/^p_(title|body|type|writer|stage|pillar)$/.test(el.id)) later('live', 900, function () { saveLive(f.id); });
    else if (el.id === 'tk_note') { f.takeaway = el.value; later('tk', 900, function () { saveTakeaway(f.id); }); }
    else if (/^nb_(impressions|reactions|comments|reposts|saves)$/.test(el.id)) later('nb', 900, function () { saveNumbers(f.id); });
  });
  document.addEventListener('change', function (e) {   /* selects fire change, not always input */
    var el = e.target, f = D.post; if (!el || !f || !f.id || f.status !== 'published') return;
    if (el.id === 'p_type' || el.id === 'p_writer' || el.id === 'p_stage' || el.id === 'p_pillar') later('live', 50, function () { saveLive(f.id); });
  });

  U.acts.dvnbpick = function () { var i = document.getElementById('nb_file'); if (i) i.click(); };
  function fileBase64(file) {
    return new Promise(function (ok, no) {
      var r = new FileReader(); r.onerror = function () { no(new Error('Could not read that file.')); };
      r.onload = function () { var b = new Uint8Array(r.result), s = ''; for (var i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); ok(btoa(s)); };
      r.readAsArrayBuffer(file);
    });
  }
  U.fileBase64 = fileBase64;
  /* 1.9.27: many LinkedIn export files at once. Each file names its post; the ones not in UNS yet are listed. */
  U.acts.dvbulkpick = function () { var i = document.getElementById('dv_bulk_files'); if (i) i.click(); };
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || t.id !== 'dv_bulk_files' || !t.files || !t.files.length || D.bulk) return;
    var files = Array.prototype.slice.call(t.files, 0, 50); t.value = '';
    var c = { ok: 0, missing: 0, bad: 0 }, names = [];
    function one(i) {
      if (i >= files.length) {
        D.bulk = null;
        var msg = '<b>' + c.ok + ' of ' + files.length + ' files read.</b>';
        if (c.missing) msg += ' ' + c.missing + ' ' + (c.missing === 1 ? 'post is' : 'posts are') + ' not in UNS yet (save ' + (c.missing === 1 ? 'it' : 'them') + ' with the Save to UNS button first): ' + names.slice(0, 5).map(esc).join(', ') + (names.length > 5 ? ', ...' : '') + '.';
        if (c.bad) msg += ' ' + c.bad + ' could not be read.';
        U.toast(msg); load(true); U.render(); return;
      }
      D.bulk = 'Reading ' + (i + 1) + ' of ' + files.length + '...'; U.render();
      var file = files[i];
      if (file.size > 60000) { c.bad++; one(i + 1); return; }
      fileBase64(file).then(function (b64) { return api('POST', '/posts/stats-file', { file: b64 }); })
        .then(function () { c.ok++; }, function (err) { if (err.message === 'auth') throw err; if (/not in UNS/i.test(err.message)) { c.missing++; names.push(file.name); } else c.bad++; })
        .then(function () { one(i + 1); }, function () { D.bulk = null; });
    }
    one(0);
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || t.id !== 'nb_file' || !D.post || !t.files || !t.files[0]) return;
    var id = D.post.id, file = t.files[0]; t.value = '';
    if (file.size > 60000) { U.toast('<b>Not read.</b> This file is too big for a post analytics export.'); return; }
    D.saving = true; U.render();
    fileBase64(file).then(function (b64) { return api('POST', '/posts/' + id + '/stats/file', { file: b64 }); })
      .then(function () { D.saving = false; U.toast('Numbers read from the LinkedIn file.'); return loadVersions(id); }).catch(fail);
  });

  function openPost(p) { if (!D.post || D.post.id !== p.id) D.tab = null; D.panel = null; D.menu = false; D.reopenAfter = false; D.post = Object.assign({}, p, { _saved: snap(p), versions: null, _title0: p.title, _body0: p.body, _post_type0: p.post_type || 'text', _owner0: p.owner, _stage0: p.stage || '', _pillar_id0: p.pillar_id || '', liveSaved: null }); D.cmp = null; D.approving = false; }
  function loadVersions(id) { return api('GET', '/posts/' + id).then(function (r) { if (D.post && D.post.id === id) { D.post.versions = r.versions; D.post.notes = r.feedback || []; D.post.links = r.links || []; D.post.comments = r.comments || []; D.post.files = r.files || []; D.post.comment_plan = r.comment_plan || []; D.post.numbers = r.numbers || null; D.post.readings = r.readings || []; D.cp = null; U.render(); } }).catch(function () {}); }
  U.acts.dvpopen = function (el) { var id = el.getAttribute('data-id'), p = D.data.posts.filter(function (x) { return x.id === id; })[0]; if (!p) return; openPost(p); U.render(); window.scrollTo(0, 0); loadVersions(id); };
  U.acts.dvpclose = function () { var go = function () { D.post = null; D.cmp = null; D.approving = false; D.panel = null; D.menu = false; U.render(); if (D.listStale) { D.listStale = false; refresh().catch(function () {}); } }; autoSave().then(go, go); };
  /* keep the live preview and the counter in step with what is typed, without redrawing the form */
  U.inputs = U.inputs || {};
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t || !D.post || !t.id || t.id.indexOf('p_') !== 0) return;
    var f = D.post, has = function (id) { return !!document.getElementById(id); };
    f.body = val('p_body'); if (has('p_fc')) f.first_comment = val('p_fc'); if (has('p_type')) f.post_type = val('p_type'); if (has('p_stage')) f.stage = val('p_stage'); f.title = val('p_title');
    var pb = document.getElementById('p_pillar');
    if (pb && has('p_owner') && pb.getAttribute('data-owner') !== val('p_owner')) { pb.setAttribute('data-owner', val('p_owner')); pb.innerHTML = pillarOpts(val('p_owner'), ''); }
    if (pb) f.pillar_id = pb.value;
    if (has('p_date')) f.scheduled_date = val('p_date'); if (has('p_time')) f.post_time = val('p_time'); if (has('p_tz')) f.tz = val('p_tz'); f.owner = val('p_writer') || f.owner;
    var sel0 = has('p_owner') ? val('p_owner') : (f.sel || ''); f.sel = sel0;
    var sr = document.getElementById('p_srcrow'); if (sr) sr.style.display = sel0.indexOf('c:') === 0 ? '' : 'none';
    if (f.id) { if (sel0.indexOf('c:') === 0) { f.client_id = sel0.slice(2); f.for_founder = null; } else if (sel0.indexOf('f:') === 0) { f.for_founder = sel0.slice(2); f.client_id = null; } }
    var c = document.getElementById('p_count'); if (c) c.textContent = countText(f.body);
    if (t.id === 'p_body') menCheck();   /* 1.9.48: mentions: the note under the text and the @ picker */
    var s = val('p_owner'); var nm = f.id ? ownerName(f) : (s.indexOf('c:') === 0 ? clientName(s.slice(2)) : s.indexOf('f:') === 0 ? s.slice(2) : '');
    var key = nm + '|' + (f.first_comment || '') + '|' + D.view;
    if (key !== D.prevKey) mountPreview(); else if (window.UNSFeed) [].forEach.call(document.querySelectorAll('#p_prev .uf-card'), function (c) { window.UNSFeed.setText(c, f.body, openQuotes(f)); });
  });
  function pform() {
    var sel = val('p_owner'), b = { title: val('p_title').trim(), body: val('p_body'), post_type: val('p_type'), owner: val('p_writer'), stage: val('p_stage') || null, pillar_id: val('p_pillar') || null, scheduled_date: val('p_date') || null, post_time: val('p_time') || null, tz: val('p_tz') || null, };
    if (document.getElementById('p_fc')) b.first_comment = val('p_fc') || null;
    if (sel.indexOf('c:') === 0) { b.client_id = sel.slice(2); b.for_founder = null; } else if (sel.indexOf('f:') === 0) { b.for_founder = sel.slice(2); b.client_id = null; } else { b.client_id = null; b.for_founder = null; }
    return b;
  }
  function reopen(id) { var p = D.data.posts.filter(function (x) { return x.id === id; })[0]; if (p) { openPost(p); U.render(); return loadVersions(id); } D.post = null; U.render(); }
  U.acts.dvpsave = function () {
    if (D.saving || !D.post) return; var f = D.post, b = pform();
    if (!b.client_id && !b.for_founder) { U.toast('Choose whose post it is first.'); return; }
    if (f.id && (b.pillar_id || '') === (f._pillar_id0 || '')) delete b.pillar_id;   // untouched: leave the tag as it is
    if (!f.id) { var src = document.getElementById('p_src'); b.source = b.client_id && src && src.checked ? 'client' : 'us'; }
    D.saving = true;
    var cpRows = null;   // 1.9.5: the main Save also saves the comment plan, so edits there are never lost
    if (f.id && D.cp && D.cp.id === f.id && (f.status === 'draft' || f.status === 'feedback')) { cpRead(); cpRows = D.cp.rows.map(function (r) { return { text: String(r.text || '').trim(), after_min: Math.round(Number(r.after_min)), pin: !!r.pin }; }); }
    (f.id ? (cpRows ? api('PUT', '/posts/' + f.id + '/comment-plan', { comments: cpRows }) : Promise.resolve(null))
        .then(function () { return api('PATCH', '/posts/' + f.id, b).catch(function (e) { if (cpRows && e.message === 'Nothing to change.') return null; throw e; }); }).then(function () { return f.id; })
      : api('POST', '/posts', b).then(function (r) { return r.id; }))
      .then(function (id) { D.saving = false; return refresh().then(function () { (U.done ? U.done(f.id ? 'Saved' : 'Post added') : U.toast(f.id ? 'Saved.' : 'Post added.')); return reopen(id); }); }).catch(fail);
  };
  U.acts.dvpmove = function (el) {
    if (D.saving || !D.post || !D.post.id) return; var to = el.getAttribute('data-to'), id = D.post.id, b = { status: to };
    if (to === 'published') b.url = val('p_url').trim();
    D.saving = true;
    var saved = autoSave(); D.saving = true;   /* 1.9.32: the text is saved first, then the status moves */
    saved.then(function () { return api('PATCH', '/posts/' + id, b); }).then(function () { D.saving = false; return refresh(); }).then(function () { (U.done ? U.done('Moved to ' + lab(ST, to)) : U.toast('Moved to ' + esc(lab(ST, to)) + '.')); return reopen(id); }).catch(fail);
  };
  U.acts.dvpapprask = function () { D.approving = true; U.render(); var n = document.getElementById('p_note'); if (n) n.focus(); };
  U.acts.dvpapprcancel = function () { D.approving = false; U.render(); };
  U.acts.dvpapprove = function () {
    if (D.saving || !D.post || !D.post.id) return; var id = D.post.id, note = val('p_note').trim();
    if (note.length < 3) { U.toast('Say how the client approved, for example "said yes on the call".'); return; }
    D.saving = true; api('POST', '/posts/' + id + '/approve', { note: note }).then(function () { D.saving = false; D.approving = false; return refresh(); }).then(function () { (U.done ? U.done('Approval logged') : U.toast('Approval logged.')); return reopen(id); }).catch(fail);
  };
  U.acts.dvpcmp = function (el) {
    var id = D.post && D.post.id; if (!id) return; var from = el.getAttribute('data-from'), to = el.getAttribute('data-to');
    D.cmp = { id: id, from: from, to: to, ops: null }; U.render();
    api('GET', '/posts/' + id + '/compare?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)).then(function (r) { if (D.cmp && D.cmp.id === id) { D.cmp.ops = r.ops; U.render(); } }).catch(function (e) { D.cmp = null; fail(e); });
  };
  U.acts.dvplivedelask = function () { if (D.post) { D.post.confirmLiveDel = true; U.render(); } };
  U.acts.dvplivekeep = function () { if (D.post) { D.post.confirmLiveDel = false; U.render(); } };
  U.acts.dvplivedel = function () {
    if (D.saving || !D.post || !D.post.id) return; D.saving = true;
    api('DELETE', '/posts/' + D.post.id + '?confirm=live').then(function () { D.saving = false; D.post = null; return refresh(); }).then(function () { U.toast('Removed from UNS. It is still on LinkedIn.'); }).catch(fail);
  };
  U.acts.dvpdelask = function () { if (D.post) { D.post.confirmDel = true; U.render(); } };
  U.acts.dvpdel = function () { if (D.saving || !D.post || !D.post.id) return; D.saving = true; api('DELETE', '/posts/' + D.post.id).then(function () { D.saving = false; D.post = null; return refresh(); }).then(function () { U.toast('Deleted.'); }).catch(fail); };
  /* ---- 1.9.32: tabs, the main button, the ... menu, copy, emoji ---- */
  U.acts.dvptab = function (el) {
    var t = el.getAttribute('data-v'), card = document.querySelector('.pe'); if (!D.post || !card) return;
    autoSave();   /* switching tabs saves what was typed */
    D.tab = t;
    card.className = card.className.replace(/\bt-\w+/, 't-' + t);
    [].forEach.call(card.querySelectorAll('.pe-tab'), function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-v') === t)); });
    [].forEach.call(card.querySelectorAll('.pe-pane'), function (p) { var k = p.getAttribute('data-pane'); p.hidden = !(k === t || (t === 'preview' && k === 'post' && wide())); });
    if (t === 'preview') mountPreview();
  };
  U.acts.dvpanel = function (el) { D.panel = el.getAttribute('data-v') || null; D.approving = false; if (D.pub) D.pub.sure = null; if (D.post) { D.post.confirmDel = false; D.post.confirmLiveDel = false; } U.render(); };
  U.acts.dvpmenu = function () { D.menu = !D.menu; U.render(); };
  document.addEventListener('click', function (e) { if (D.menu && !(e.target.closest && e.target.closest('.pe-more'))) { D.menu = false; U.render(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && D.menu) { D.menu = false; U.render(); } });
  function doMain(x) {
    var f = D.post; if (!f || !x) return;
    D.menu = false;
    if (x.act === 'add') return U.acts.dvpsave();
    if (x.act === 'move') return U.acts.dvpmove({ getAttribute: function (k) { return k === 'data-to' ? x.to : null; } });
    if (x.act === 'approve') { D.panel = null; return U.acts.dvpapprask(); }
    if (x.act === 'publish') { D.panel = 'publish'; pubCan(f); if (D.pub) D.pub.sure = 'go'; U.render(); window.scrollTo(0, 0); return; }
    if (x.act === 'manual') { D.panel = 'manual'; U.render(); window.scrollTo(0, 0); var u = document.getElementById('p_url'); if (u) u.focus(); return; }
    if (x.act === 'link') { D.panel = 'link'; U.render(); window.scrollTo(0, 0); return; }
    if (x.act === 'copy') { U.render(); return U.acts.dvpcopy(); }
    if (x.act === 'delete') return U.acts.dvpdelask();
    if (x.act === 'remove') return U.acts.dvplivedelask();
  }
  U.acts.dvpmain = function () { var f = D.post; if (!f) return; doMain(window.UNSEditor.primary(f, { canPublish: pubCan(f) })); };
  U.acts.dvpm = function (el) { doMain((D.menuItems || [])[Number(el.getAttribute('data-i'))]); };
  U.acts.dvpdelkeep = function () { if (D.post) { D.post.confirmDel = false; U.render(); } };
  /* the post text is plain text with LinkedIn-style letters, so copying it keeps bold, italic, lists and emoji */
  U.acts.dvpcopy = function () {
    var t = val('p_body') || (D.post && D.post.body) || '';
    if (!t) { U.toast('Nothing to copy yet.'); return; }
    var ok = function () { var u = menUsed(t); if (u.length) U.toast('<b>Post copied.</b> Pasting does not tag anyone: on LinkedIn, delete the last letter of ' + (u.length > 1 ? 'each name' : esc(u[0].name)) + ' and pick the person from the list.'); else U.done ? U.done('Post copied') : U.toast('Post copied.'); };
    try { navigator.clipboard.writeText(t).then(ok, function () { var ta = document.getElementById('p_body'); if (ta) { ta.focus(); ta.select(); } U.toast('Press Ctrl+C to copy.'); }); } catch (e) { U.toast('Press Ctrl+C to copy.'); }
  };
  /* ---- 1.9.48: mentions. The text keeps a plain @Name; the team list says which names become a real LinkedIn tag when "Publish now" sends it. ---- */
  D.men = D.men || { list: null, loading: false, add: false, manage: false, q: null, shown: [], done: -1 };
  function menNames() { return ((D.men && D.men.list) || []).map(function (x) { return x.name; }); }
  function menUsed(text) { return window.UNSMention && D.men && D.men.list ? window.UNSMention.used(text || '', D.men.list) : []; }
  function menNote(body) {
    var u = menUsed(body);
    if (!u.length) { if (!D.men.list && !D.men.loading) setTimeout(menLoad, 0); return ''; }
    var tag = u.filter(function (x) { return x.tag; }).map(function (x) { return esc(x.name); }), plain = u.filter(function (x) { return !x.tag; }).map(function (x) { return esc(x.name); });
    return '<b>Mentions.</b> ' + (tag.length ? 'Tagged for real when you press Publish now: ' + tag.join(', ') + '. ' : '')
      + (plain.length ? 'Plain text, tag by hand on LinkedIn: ' + plain.join(', ') + '. ' : '')
      + '<span class="mut">Copying and pasting never tags anyone: on LinkedIn, delete the last letter of the name and pick the person from the list.</span>';
  }
  function menPublishLine(m) {
    if (!m || !m.length) return '';
    var tag = m.filter(function (x) { return x.tag; }).map(function (x) { return esc(x.name); }), plain = m.filter(function (x) { return !x.tag; }).map(function (x) { return esc(x.name); });
    return '<div class="sm" style="margin-bottom:8px">' + (tag.length ? 'Tagged for real: <b>' + tag.join(', ') + '</b>. ' : '') + (plain.length ? 'Plain text, tag by hand after: <b>' + plain.join(', ') + '</b>.' : '') + '</div>';
  }
  function menLoad(force) {
    var M = D.men; if (M.loading || (M.list && !force)) return Promise.resolve();
    M.loading = true;
    return api('GET', '/mentions').then(function (r) { M.list = r.mentions || []; }, function () { M.list = M.list || []; }).then(function () { M.loading = false; menApply(); });
  }
  /* the list changed or arrived: the blue words in the preview, the note under the text, the picker */
  function menApply() {
    if (window.UNSFeed && window.UNSFeed.setMentions) window.UNSFeed.setMentions(menNames());
    if (!D.post) return;
    var n = document.getElementById('p_mnote'); if (n) n.innerHTML = menNote(val('p_body') || D.post.body || '');
    if (document.getElementById('p_prev')) mountPreview();
    menCheck();
  }
  function menRow(x, i) {
    return '<button type="button" class="pe-men-i" data-act="dvpmpick" data-i="' + i + '"><span class="pe-men-n">' + esc(x.name) + '</span><span class="pe-men-k">' + (x.kind === 'organization' ? 'Company' : 'Person') + ' · ' + (x.tag ? 'real tag' : 'plain text') + '</span></button>';
  }
  function menForm() {
    var q = D.men.q ? D.men.q.query.trim() : '';
    return '<div class="pe-men-h">Add a person or company</div>'
      + '<label class="f">Name, written as LinkedIn shows it<input id="pm_name" type="text" maxlength="100" autocomplete="off" value="' + esc(D.men.nameDraft != null ? D.men.nameDraft : q) + '"></label>'
      + '<label class="f">LinkedIn link or id<input id="pm_link" type="text" maxlength="500" autocomplete="off" placeholder="https://www.linkedin.com/company/12345678/" value="' + esc(D.men.linkDraft || '') + '"></label>'
      + '<div class="sm mut">A company gets a real tag when the link holds its number: open the company on LinkedIn, press See all employees, and paste that address. A person stays plain text unless they connected LinkedIn here; paste their profile link and tag them by hand on LinkedIn. LinkedIn only turns a tag into a link when the name matches.</div>'
      + '<div class="row"><button type="button" class="btn pri" data-act="dvpmsave"' + (D.men.busy ? ' disabled' : '') + '>' + (D.men.busy ? 'Saving' : 'Save and add') + '</button><button type="button" class="btn" data-act="dvpmcancel">Cancel</button></div>';
  }
  function menManage() {
    var rows = (D.men.list || []).filter(function (x) { return x.id; });
    return '<div class="pe-men-h">Your list</div>' + (rows.length ? rows.map(function (x) {
      return '<div class="pe-men-i pe-men-m"><span class="pe-men-n">' + esc(x.name) + '</span><span class="pe-men-k">' + (x.tag ? 'real tag' : 'plain text') + '</span><button type="button" class="btn sm" data-act="dvpmdel" data-id="' + esc(x.id) + '" aria-label="Remove ' + esc(x.name) + '">Remove</button></div>';
    }).join('') : '<div class="sm mut">Nothing saved yet. People who connected LinkedIn here are always in the picker.</div>') + '<button type="button" class="pe-men-add" data-act="dvpmback">Back</button>';
  }
  function menHide() { var p = document.getElementById('p_men'); if (p && !D.men.add) { p.hidden = true; p.innerHTML = ''; } }
  /* look at the caret: after "@" and a few letters, show the names that fit */
  function menCheck() {
    var p = document.getElementById('p_men'), ta = document.getElementById('p_body'), M = D.men, MN = window.UNSMention;
    if (!p || !ta || !MN || M.add) return;
    if (M.done >= 0 && ta.value.charAt(M.done) !== '@') M.done = -1;
    var q = ta.disabled || document.activeElement !== ta ? null : MN.atQuery(ta.value, ta.selectionStart);
    if (!q || q.start === M.done) { if (!M.manage) menHide(); return; }
    if (!M.list) menLoad();
    M.q = q;
    if (M.manage) { p.hidden = false; p.innerHTML = menManage(); return; }
    var shown = MN.filter(M.list || [], q.query); M.shown = shown;
    p.hidden = false;
    p.innerHTML = '<div class="pe-men-h">Mention someone</div>' + (shown.length ? shown.map(menRow).join('') : '<div class="sm mut">' + (M.list ? 'No one on the list with that name yet.' : 'Loading the list') + '</div>')
      + '<div class="row pe-men-f"><button type="button" class="pe-men-add" data-act="dvpmnew">+ Add a person or company</button><button type="button" class="pe-men-add" data-act="dvpmmanage">Your list</button></div>';
  }
  ['keyup', 'click'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (e.target && e.target.id === 'p_body') menCheck(); }); });
  /* a tap on the list keeps the cursor in the text */
  document.addEventListener('mousedown', function (e) { if (e.target && e.target.closest && e.target.closest('#p_men') && !/^(INPUT|TEXTAREA|LABEL)$/.test(e.target.tagName)) e.preventDefault(); });
  function menInsert(name) {
    var ta = document.getElementById('p_body'), M = D.men; if (!ta || ta.disabled || !M.q) return false;
    var end = M.q.start + 1 + M.q.query.length;
    var r = window.UNSMention.insertAt(ta.value, M.q.start, end, name);
    if (!r) { U.toast('That would go over 3,000 characters.'); return false; }
    M.done = M.q.start; M.q = null;
    ta.value = r.text; ta.focus(); ta.setSelectionRange(r.caret, r.caret);
    ta.dispatchEvent(new Event('input', { bubbles: true }));   /* updates the preview, the count and, on a live post, saves */
    menHide();
    return true;
  }
  U.acts.dvpmen = function () {
    var ta = document.getElementById('p_body'); if (!ta || ta.disabled) return;
    var a = ta.selectionStart == null ? ta.value.length : ta.selectionStart, b = ta.selectionEnd == null ? a : ta.selectionEnd, prev = a > 0 ? ta.value.charAt(a - 1) : '';
    var add = prev && !/[\s(]/.test(prev) ? ' @' : '@';
    if (ta.value.length - (b - a) + add.length > 3000) { U.toast('That would go over 3,000 characters.'); return; }
    D.men.manage = false; D.men.done = -1;
    ta.value = ta.value.slice(0, a) + add + ta.value.slice(b); ta.focus(); ta.setSelectionRange(a + add.length, a + add.length);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  };
  U.acts.dvpmpick = function (el) { var x = D.men.shown[Number(el.getAttribute('data-i'))]; if (x) menInsert(x.name); };
  U.acts.dvpmnew = function () {
    var M = D.men; M.add = true; M.manage = false; M.busy = false; M.nameDraft = null; M.linkDraft = '';
    var p = document.getElementById('p_men'); if (p) { p.hidden = false; p.innerHTML = menForm(); var n = document.getElementById('pm_name'); if (n) n.focus(); }
  };
  U.acts.dvpmcancel = function () { D.men.add = false; var p = document.getElementById('p_men'); if (p) { p.hidden = true; p.innerHTML = ''; } var ta = document.getElementById('p_body'); if (ta) ta.focus(); };
  U.acts.dvpmmanage = function () { D.men.manage = true; var p = document.getElementById('p_men'); if (p) { p.hidden = false; p.innerHTML = menManage(); } };
  U.acts.dvpmback = function () { D.men.manage = false; menCheck(); };
  U.acts.dvpmsave = function () {
    var M = D.men; if (M.busy) return;
    var name = val('pm_name').trim(), link = val('pm_link').trim();
    if (!name || !link) { U.toast('Write the name and paste the LinkedIn link or id.'); return; }
    M.busy = true; M.nameDraft = name; M.linkDraft = link;
    var p = document.getElementById('p_men'); if (p) p.innerHTML = menForm();
    api('POST', '/mentions', { name: name, target: link }).then(function (r) {
      M.busy = false; M.add = false;
      M.list = (M.list || []).filter(function (x) { return x.name.toLowerCase() !== r.name.toLowerCase(); }).concat([{ id: r.id, name: r.name, kind: r.kind, tag: !!r.tag, url: r.url, source: 'saved' }]);
      if (window.UNSFeed && window.UNSFeed.setMentions) window.UNSFeed.setMentions(menNames());
      if (M.q) menInsert(r.name);
      var pp = document.getElementById('p_men'); if (pp) { pp.hidden = true; pp.innerHTML = ''; }
      U.toast(r.tag ? '<b>' + esc(r.name) + ' added.</b> It becomes a real tag when you press Publish now.' : '<b>' + esc(r.name) + ' added as plain text.</b> Tag them by hand on LinkedIn after you paste.');
      menApply();
    }, function (e) { M.busy = false; var pp = document.getElementById('p_men'); if (pp) pp.innerHTML = menForm(); if (e.message !== 'auth') U.toast('<b>Not added.</b> ' + esc(e.message)); });
  };
  U.acts.dvpmdel = function (el) {
    var mid = el.getAttribute('data-id'); if (!mid) return;
    api('DELETE', '/mentions/' + encodeURIComponent(mid)).then(function () {
      D.men.list = (D.men.list || []).filter(function (x) { return x.id !== mid; }); menApply();
      var p = document.getElementById('p_men'); if (p && D.men.manage) { p.hidden = false; p.innerHTML = menManage(); }
      U.toast('Removed. Posts keep the plain @name.');
    }, function (e) { if (e.message !== 'auth') U.toast('<b>Not removed.</b> ' + esc(e.message)); });
  };
  U.acts.dvpemoji = function (el) { var p = document.getElementById('p_emo'); if (!p) return; p.hidden = !p.hidden; el.setAttribute('aria-expanded', String(!p.hidden)); };
  U.acts.dvpemo = function (el) {
    var ta = document.getElementById('p_body'), e = el.getAttribute('data-e'); if (!ta || ta.disabled || !e) return;
    var a = ta.selectionStart == null ? ta.value.length : ta.selectionStart, b = ta.selectionEnd == null ? a : ta.selectionEnd;
    if (ta.value.length - (b - a) + e.length > 3000) { U.toast('That would go over 3,000 characters.'); return; }
    ta.value = ta.value.slice(0, a) + e + ta.value.slice(b); ta.focus(); ta.setSelectionRange(a + e.length, a + e.length);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  };

  /* ---- 1.9.32: the post saves by itself. A pause in typing, a tab switch, closing or leaving the app saves it. ---- */
  var AS = { busy: null, again: false, tries: 0 };
  function note(k, txt) {
    var s = document.getElementById('p_saved'); if (!s) return;
    s.textContent = txt || (window.UNSEditor ? window.UNSEditor.saveNote(k) : '');
    s.className = 'pe-saved' + (k ? ' ' + k : '');
  }
  function snap(p) {
    return { title: String(p.title || '').trim(), body: p.body || '', post_type: p.post_type || 'text', owner: p.owner || ME.name || '', stage: p.stage || null, pillar_id: p.pillar_id || null,
      scheduled_date: p.scheduled_date || null, post_time: p.post_time || null, tz: p.tz || null, client_id: p.client_id || null, for_founder: p.client_id ? null : (p.for_founder || null) };
  }
  function changes(f) {
    if (!document.getElementById('p_body')) return null;
    var b = pform(), base = f._saved || {}, out = {}, same = function (x, y) { return (x == null ? '' : x) === (y == null ? '' : y); };
    delete b.first_comment;
    Object.keys(b).forEach(function (k) { if (!same(b[k], base[k])) out[k] = b[k]; });
    if ('client_id' in out || 'for_founder' in out) { out.client_id = b.client_id; out.for_founder = b.for_founder; }
    if (!b.client_id && !b.for_founder) return null;
    return out;
  }
  function typing() { var a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest && a.closest('.pe')); }
  function autoSave() {
    clearTimeout(timers.auto);
    var f = D.post; if (!f || !f.id || f.status === 'published') return Promise.resolve();
    if (AS.busy) { AS.again = true; return AS.busy; }
    var b = changes(f); if (!b || !Object.keys(b).length) return Promise.resolve();
    if ('title' in b && !b.title) { note('err', 'Add a title to save'); return Promise.resolve(); }
    if (navigator.onLine === false && !window.UNS_OUTBOX) { note('offline'); return Promise.resolve(); }
    var id = f.id, sent = Object.assign({}, b), was = f.status;
    b.autosave = true; note('saving');
    AS.busy = api('PATCH', '/posts/' + id, b).then(function (r) {
      AS.busy = null; AS.tries = 0;
      if (!D.post || D.post.id !== id) return;
      Object.assign(f._saved, sent); D.listStale = true;
      if (r && r.version) { f.version = r.version; var v = document.getElementById('p_ver'); if (v) v.textContent = String(r.version); }
      if ('body' in sent && f.client_id && (was === 'review' || was === 'approved' || was === 'scheduled')) D.reopenAfter = true;   /* it went back to Draft */
      note(r && r.queued ? 'waiting' : 'saved');
      if (AS.again) { AS.again = false; return autoSave(); }
      if (D.reopenAfter && !typing()) { D.reopenAfter = false; return refresh().then(function () { reopen(id); }); }
    }, function (e) {
      AS.busy = null;
      if (e.message === 'auth' || !D.post || D.post.id !== id) return;
      if (e.message === 'Nothing to change.') { Object.assign(f._saved, sent); note('saved'); return; }
      if (/^No connection/.test(e.message)) { AS.tries++; note(navigator.onLine === false ? 'offline' : 'retry'); later('auto', Math.min(30000, 2000 * AS.tries), autoSave); return; }
      note('err', 'Not saved: ' + e.message);
      if (U.oops) U.oops('Not saved. ' + e.message);
    });
    return AS.busy;
  }
  document.addEventListener('input', function (e) {
    var el = e.target, f = D.post; if (!el || !el.id || !f || !f.id || f.status === 'published') return;
    if (/^p_(title|body|type|writer|stage|pillar|owner|date|time|tz)$/.test(el.id)) { if (AS.tries === 0 && !AS.busy) note('', ''); later('auto', 1000, autoSave); }
  });
  document.addEventListener('focusout', function (e) { if (D.reopenAfter && D.post && e.target && e.target.closest && e.target.closest('.pe')) setTimeout(function () { if (D.reopenAfter && !typing()) autoSave().then(function () { if (D.reopenAfter && D.post) { var id = D.post.id; D.reopenAfter = false; refresh().then(function () { reopen(id); }); } }); }, 0); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') autoSave(); });
  window.addEventListener('online', function () { if (D.post) autoSave(); });

  /* ---------- INBOX ---------- */
  U.screens.inbox = function () {
    load(false);
    var h = '<div class="stack">' + head('Inbox', 'Replies, client feedback and approvals, logged by hand or by a post changing status.', '<button type="button" class="btn" data-act="dviread">Mark all read</button><button type="button" class="btn pri" data-act="dvinew">Log something</button>');
    h = gate(h); if (!D.data) return h;
    if (D.iform) h += '<div class="card"><h3 style="margin-bottom:10px">Log something</h3><div class="dv-form"><label class="f">What is it<select id="in_kind">' + opts(IKINDS, 'reply') + '</select></label>'
      + '<label class="f">Lead<select id="in_lead">' + opts(((U.live && U.live.leads) || []).map(function (l) { return [l.id, l.name + (l.company ? ', ' + l.company : '')]; }), '', 'None') + '</select></label>'
      + '<label class="f">Client<select id="in_client">' + opts(D.data.clients.map(function (c) { return [c.id, c.name]; }), '', 'None') + '</select></label>'
      + '<label class="f">Post<select id="in_post">' + opts(D.data.posts.map(function (p) { return [p.id, p.title]; }), '', 'None') + '</select></label>'
      + '<div class="w"><label class="f">What came in<textarea id="in_text" rows="3" maxlength="1000"></textarea></label></div></div><div class="row" style="margin-top:10px"><button type="button" class="btn pri sm" data-act="dvisave">Add</button><button type="button" class="btn sm" data-act="dvicancel">Cancel</button></div></div>';
    var xs = D.data.inbox;
    if (!xs.length) return h + '<div class="card empty">Nothing in the inbox yet. When a post is marked approved or feedback it lands here, and you can log a reply with Log something.</div></div>';
    /* 1.9.31: one card per item, coloured by kind, the client's note pulled out, and the post one tap away. Built for the phone first. */
    var unread = xs.filter(function (i) { return !i.read; }).length, fbN = xs.filter(function (i) { return i.kind === 'feedback'; }).length, fil = D.ifilter || 'all';
    var shown = xs.filter(function (i) { return fil === 'unread' ? !i.read : fil === 'feedback' ? i.kind === 'feedback' : true; });
    h += '<div class="ib-fil seg" role="group" aria-label="Show">' + [['all', 'All', xs.length], ['unread', 'Unread', unread], ['feedback', 'Client feedback', fbN]].map(function (x) {
      return '<button type="button" data-act="dvifil" data-v="' + x[0] + '" aria-pressed="' + (fil === x[0]) + '">' + esc(x[1]) + ' <b class="tn">' + x[2] + '</b></button>'; }).join('') + '</div>';
    if (!shown.length) return h + '<div class="card empty">Nothing here. Try All.</div></div>';
    var KT = { feedback: 'changes', approved: 'ready', reply: 'waiting', comment: 'waiting', note: 'draft' };
    h += '<div class="ib-list">' + shown.map(function (i) {
      var po = i.post_id ? D.data.posts.filter(function (p) { return p.id === i.post_id; })[0] : null, fb = i.fb;
      var who = [i.lead_id ? 'Lead: ' + leadName(i.lead_id) : '', i.client_id ? clientName(i.client_id) : ''].filter(Boolean).join(' · ');
      var top = '<div class="ib-top"><span class="pill st st-' + (KT[i.kind] || 'draft') + '">' + esc(i.kind === 'comment' ? 'Comment' : lab(IKINDS, i.kind)) + '</span><span class="sm mut">' + esc(niceDay(i.created_at)) + '</span>' + (i.read ? '' : '<span class="ib-new">New</span>') + '</div>';
      var body = fb
        ? '<div class="ib-h priv">' + esc(fb.via === 'logged' ? 'Changes asked, logged by ' + fb.who : fb.who + ' asked for changes') + '</div>' + (po ? '<div class="ib-p priv">' + esc(refOf(po) + ' · ' + po.title + ' · draft ' + fb.draft) + '</div>' : '') + (fb.note ? '<blockquote class="priv">' + esc(fb.note) + '</blockquote>' : '')
        : '<div class="ib-t priv">' + esc(i.text) + '</div>' + (po || who ? '<div class="ib-p priv">' + esc([po ? refOf(po) + ' · ' + po.title : '', who].filter(Boolean).join(' · ')) + '</div>' : '');
      return '<article class="ib-item k-' + esc(KT[i.kind] || 'draft') + (i.read ? ' read' : '') + '">' + top + body + '<div class="ib-act">'
        + (po ? '<button type="button" class="btn sm pri" data-act="dvigo" data-id="' + esc(po.id) + '" data-iid="' + esc(i.id) + '">Open post</button>' : '')
        + '<button type="button" class="btn sm" data-act="dvitoggle" data-id="' + esc(i.id) + '" data-read="' + (i.read ? 0 : 1) + '">' + (i.read ? 'Mark unread' : 'Mark read') + '</button>'
        + '<button type="button" class="btn sm ib-del" data-act="dvidel" data-id="' + esc(i.id) + '">Delete</button></div></article>';
    }).join('') + '</div>';
    return h + '</div>';
  };
  U.acts.dvifil = function (el) { D.ifilter = el.getAttribute('data-v'); U.render(); };
  /* open the post, and mark the item read on the way */
  U.acts.dvigo = function (el) { var iid = el.getAttribute('data-iid'), it = (D.data.inbox || []).filter(function (x) { return x.id === iid; })[0]; if (it && !it.read) api('PATCH', '/inbox/' + iid, { read: true }).catch(function () {}); U.openPost(el.getAttribute('data-id')); };
  U.acts.dvinew = function () { D.iform = true; U.render(); };
  U.acts.dvicancel = function () { D.iform = false; U.render(); };
  U.acts.dvisave = function () {
    if (D.saving) return; var b = { kind: val('in_kind'), text: val('in_text').trim(), lead_id: val('in_lead') || null, client_id: val('in_client') || null, post_id: val('in_post') || null };
    D.saving = true; api('POST', '/inbox', b).then(function () { D.saving = false; D.iform = false; return refresh(); }).then(function () { U.toast('Logged.'); }).catch(fail);
  };
  U.acts.dvitoggle = function (el) { api('PATCH', '/inbox/' + el.getAttribute('data-id'), { read: el.getAttribute('data-read') === '1' }).then(refresh).catch(fail); };
  U.acts.dviread = function () { api('POST', '/inbox/read-all', {}).then(refresh).catch(fail); };
  U.acts.dvidel = function (el) { api('DELETE', '/inbox/' + el.getAttribute('data-id')).then(refresh).catch(fail); };

  /* ---------- TEMPLATES ---------- */
  U.screens.templates = function () {
    load(false);
    var h = '<div class="stack">' + head('Templates', 'Outreach and reply wording. Only wording Tabish has approved should go out. Editing approved wording sends it back to draft.', '<button type="button" class="btn pri" data-act="dvtnew">New template</button>');
    h = gate(h); if (!D.data) return h;
    if (D.tform) { var f = D.tform; h += '<div class="card"><h3 style="margin-bottom:10px">' + (f.id ? 'Edit template' : 'New template') + '</h3><div class="dv-form">' + '<div class="w">' + inp('Title', 't_title', f.title, 'maxlength="120" autocomplete="off"') + '</div>'
      + '<label class="f">Type<select id="t_kind">' + opts(TKINDS, f.kind) + '</select></label><label class="f">Whose<select id="t_owner">' + opts(PEOPLE.concat(['Both']), f.owner) + '</select></label>'
      + '<div class="w"><label class="f">Wording (use {first} for the first name)<textarea id="t_body" rows="6" maxlength="3000">' + esc(f.body || '') + '</textarea></label></div></div>'
      + '<div class="row" style="margin-top:10px"><button type="button" class="btn pri sm" data-act="dvtsave">' + (f.id ? 'Save' : 'Add template') + '</button><button type="button" class="btn sm" data-act="dvtcancel">Cancel</button></div></div>'; }
    var xs = D.data.templates;
    if (!xs.length) return h + '<div class="card empty">No templates yet. Add the wording you use, then Tabish approves it. Nothing here is sample text.</div></div>';
    h += '<div class="dv-grid">' + xs.map(function (t) {
      return '<div class="card"><div class="row" style="justify-content:space-between;gap:8px"><h3 class="priv" style="overflow-wrap:anywhere">' + esc(t.title) + '</h3>' + pill(t.status === 'approved' ? 'Approved' : 'Draft', t.status === 'approved' ? 'good' : 'warn') + '</div>'
        + '<div class="sm mut" style="margin:2px 0 8px">' + esc(t.kind + ' · ' + t.owner + (t.approved_by ? ' · approved by ' + t.approved_by : '')) + '</div><div class="msgbox">' + esc(t.body) + '</div>'
        + '<div class="row" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-act="dvtcopy" data-id="' + esc(t.id) + '">Copy</button><button type="button" class="btn sm" data-act="dvtedit" data-id="' + esc(t.id) + '">Edit</button>'
        + (t.status !== 'approved' && ME.name === 'Tabish' ? '<button type="button" class="btn sm pri" data-act="dvtappr" data-id="' + esc(t.id) + '">Approve</button>' : '') + '<button type="button" class="btn sm" data-act="dvtdel" data-id="' + esc(t.id) + '">' + (D.tconfirm === t.id ? 'Yes, delete' : 'Delete') + '</button></div></div>';
    }).join('') + '</div>';
    return h + '</div>';
  };
  function tfind(el) { var id = el.getAttribute('data-id'); return D.data.templates.filter(function (x) { return x.id === id; })[0]; }
  U.acts.dvtnew = function () { D.tform = { id: null, title: '', kind: 'Welcome', owner: ME.name || 'Tabish', body: '' }; U.render(); window.scrollTo(0, 0); };
  U.acts.dvtedit = function (el) { var t = tfind(el); if (t) { D.tform = { id: t.id, title: t.title, kind: t.kind, owner: t.owner, body: t.body }; U.render(); window.scrollTo(0, 0); } };
  U.acts.dvtcancel = function () { D.tform = null; U.render(); };
  U.acts.dvtcopy = function (el) { var t = tfind(el); if (t) U.copy(t.body, el); };
  U.acts.dvtsave = function () {
    if (D.saving || !D.tform) return; var f = D.tform, b = { title: val('t_title'), kind: val('t_kind'), owner: val('t_owner'), body: val('t_body') }; D.saving = true;
    api(f.id ? 'PATCH' : 'POST', f.id ? '/templates/' + f.id : '/templates', b).then(function () { D.saving = false; D.tform = null; return refresh(); }).then(function () { U.toast('Saved.'); }).catch(fail);
  };
  U.acts.dvtappr = function (el) { api('PATCH', '/templates/' + el.getAttribute('data-id'), { status: 'approved' }).then(refresh).catch(fail); };
  U.acts.dvtdel = function (el) { var id = el.getAttribute('data-id'); if (D.tconfirm !== id) { D.tconfirm = id; U.render(); return; } D.tconfirm = null; api('DELETE', '/templates/' + id).then(refresh).catch(fail); };

  /* ---------- AUDITS ---------- */
  /* 1.9.35: the standard audit is a UNS PDF with a link. The sections are the same list the server uses (src/auditdoc.js STD_SECTIONS). */
  var AD_SECTIONS = [['headline', 'Headline'], ['photo', 'Profile photo'], ['banner', 'Banner'], ['about', 'About'], ['featured', 'Featured'], ['services', 'Services'], ['experience', 'Experience'], ['content', 'Posts and content']];
  function loadAD(force) {
    if (D.adbusy || (!force && D.adocs && Date.now() - D.adat < 5000)) return;
    D.adbusy = true;
    api('GET', '/audit-docs').then(function (r) { D.adocs = r.docs || []; D.adat = Date.now(); D.adbusy = false; if (!D.adform) U.render(); }).catch(function () { D.adbusy = false; D.adat = Date.now(); if (!D.adocs) D.adocs = []; });
  }
  function adList() {
    var xs = D.adocs || [];
    return '<div class="card stack"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">Audit PDFs</h3><button type="button" class="btn sm pri" data-act="dvadnew">New audit PDF</button></div>'
      + '<div class="sm mut">The standard audit: a UNS branded PDF with a link, and a short message to send with it. Record the Loom, then paste the link in the DM.</div>'
      + (xs.length ? xs.map(function (a) {
        return '<button type="button" class="dv-in" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--line);color:inherit;font:inherit;cursor:pointer" data-act="dvadopen" data-id="' + esc(a.id) + '"><div class="mn"><div class="t" style="font-weight:600">' + esc(a.name) + '</div><div class="d sm mut">' + esc(String(a.created_at).slice(0, 10)) + ' · ' + (a.opens ? 'opened ' + a.opens + (a.opens === 1 ? ' time' : ' times') : 'not opened yet') + (a.logged ? ' · logged on the lead' : '') + '</div></div></button>';
      }).join('') : '<div class="empty">No audit PDFs yet.</div>') + '</div>';
  }
  /* 1.9.36: the audit intake form. A private link for the lead; the answers wait here. The questions live in src/auditintake.js. */
  function loadAI(force) {
    if (D.aibusy || (!force && D.aintakes && Date.now() - D.aiat < 5000)) return;
    D.aibusy = true;
    api('GET', '/audit-intakes').then(function (r) { D.aintakes = r.intakes || []; D.aiat = Date.now(); D.aibusy = false; if (!D.adform) U.render(); }).catch(function () { D.aibusy = false; D.aiat = Date.now(); if (!D.aintakes) D.aintakes = []; });
  }
  function aiCur() { return D.aiopen && (D.aintakes || []).filter(function (x) { return x.id === D.aiopen; })[0]; }
  function aiList() {
    var xs = D.aintakes || [], cur = aiCur();
    var leads = ((U.live && U.live.leads) || []).filter(function (l) { return l.stage !== 'away' && l.stage !== 'booked'; });
    var h = '<div class="card stack"><h3 style="margin:0">Audit intake form</h3><div class="sm mut">Make a private link, send it in the DM. They answer on their phone and the answers land here.</div>'
      + '<label class="f">Lead (optional)<select id="ai_lead">' + opts(leads.map(function (l) { return [l.id, l.name + (l.company ? ' (' + l.company + ')' : '')]; }), '', 'No lead') + '</select></label>'
      + inp('Their name (optional)', 'ai_name', '', 'maxlength="80" autocomplete="off"')
      + '<div class="row"><button type="button" class="btn sm pri" data-act="dvainew"' + (D.saving ? ' disabled' : '') + '>Make intake link</button></div>';
    if (cur) {
      h += '<div class="card stack" style="background:var(--tint,transparent)"><div class="eyebrow">' + esc(cur.name || 'Intake link') + '</div>';
      if (!cur.submitted_at) h += '<div class="msgbox">' + esc(cur.message) + '</div><div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn sm pri" data-act="dvaicopy">Copy message</button><button type="button" class="btn sm" data-act="dvaicopylink">Copy link</button></div><div class="sm mut">Not answered yet' + (cur.opens ? ' (opened ' + cur.opens + (cur.opens === 1 ? ' time' : ' times') + ')' : '') + '.</div>';
      else {
        var a = cur.answers || {};
        h += (cur.view || []).map(function (v) { return '<div><div class="sm mut">' + esc(v.label) + '</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(v.text) + '</div></div>'; }).join('')
          + (a.profile_url ? '<div><div class="sm mut">Profile</div><a href="' + esc(a.profile_url) + '" target="_blank" rel="noopener noreferrer" style="overflow-wrap:anywhere">' + esc(a.profile_url) + '</a></div>' : '')
          + '<div class="row"><button type="button" class="btn sm pri" data-act="dvaistart">Start the audit from these answers</button></div>';
      }
      h += '<div class="row"><button type="button" class="btn sm" data-act="dvaidel" style="margin-left:auto">' + (D.aiconfirm ? 'Tap again to delete and end the link' : 'Delete') + '</button></div></div>';
    }
    h += (xs.length ? xs.map(function (a) {
      return '<button type="button" class="dv-in" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--line);color:inherit;font:inherit;cursor:pointer" data-act="dvaiopen" data-id="' + esc(a.id) + '"><div class="mn"><div class="t" style="font-weight:600">' + esc(a.name || 'Not named yet') + '</div><div class="d sm mut">' + esc(String(a.created_at).slice(0, 10)) + ' · ' + (a.submitted_at ? 'answered' : 'waiting for answers') + '</div></div></button>';
    }).join('') : '<div class="empty">No intake links yet.</div>') + '</div>';
    return h;
  }
  U.acts.dvainew = function () {
    if (D.saving) return; D.saving = true;
    api('POST', '/audit-intakes', { lead_id: val('ai_lead'), name: val('ai_name') }).then(function (r) { D.saving = false; D.aiopen = r.id; D.aiconfirm = false; D.aiat = 0; return api('GET', '/audit-intakes'); }).then(function (r) { D.aintakes = r.intakes; D.aiat = Date.now(); U.toast('Link made. Copy the message and send it.'); U.render(); }).catch(fail);
  };
  U.acts.dvaiopen = function (el) { D.aiopen = el.getAttribute('data-id'); D.aiconfirm = false; U.render(); };
  U.acts.dvaicopy = function (el) { var c = aiCur(); if (c) U.copy(c.message, el); };
  U.acts.dvaicopylink = function (el) { var c = aiCur(); if (c) U.copy(c.url, el); };
  U.acts.dvaistart = function () {
    var c = aiCur(); if (!c || !c.answers || !c.doc) return;
    D.adform = { id: null, lead_id: c.lead_id || '', doc: c.doc };
    D.adconfirm = false; U.render(); window.scrollTo(0, 0);
  };
  U.acts.dvaidel = function () {
    var c = aiCur(); if (D.saving || !c) return;
    if (!D.aiconfirm) { D.aiconfirm = true; U.render(); return; }
    D.saving = true;
    api('DELETE', '/audit-intakes/' + c.id).then(function () { D.saving = false; D.aiopen = null; D.aiconfirm = false; D.aiat = 0; U.toast('Deleted. The link no longer works.'); loadAI(true); U.render(); }).catch(fail);
  };
  function adTa(id, label, v, rows, ph) { return '<label class="f">' + esc(label) + '<textarea id="' + id + '" rows="' + (rows || 3) + '" placeholder="' + esc(ph || '') + '">' + esc(v || '') + '</textarea></label>'; }
  function adForm() {
    var f = D.adform, d = f.doc || {}, p = d.person || {}, bp = d.big_point || {}, sec = d.sections || {};
    var leads = ((U.live && U.live.leads) || []).filter(function (l) { return l.stage !== 'away' && l.stage !== 'booked' || l.id === f.lead_id; });
    var h = '<div class="card stack"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">' + (f.id ? 'Audit PDF' : 'New audit PDF') + '</h3><button type="button" class="btn sm" data-act="dvadback">Back to audits</button></div>';
    if (f.id) {
      h += '<div class="card stack" style="background:var(--tint,transparent)"><div class="eyebrow">Send this</div><div class="msgbox">' + esc(f.message || '') + '</div>'
        + '<div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn sm pri" data-act="dvadcopy">Copy message</button><a class="btn sm" href="' + esc(f.url) + '" target="_blank" rel="noopener">Open PDF</a><button type="button" class="btn sm" data-act="dvadlink">Copy link</button>'
        + (f.logged ? pill('Logged on the lead', 'good') : (f.lead_id ? '<button type="button" class="btn sm" data-act="dvadlog">Log on lead, set stage to Audit</button>' : '')) + '</div>'
        + '<div class="sm mut">' + (f.opens ? 'Opened ' + f.opens + (f.opens === 1 ? ' time.' : ' times.') : 'Not opened yet.') + ' Anyone with the link can read it, so send it only to them.</div></div>';
    }
    if (f.id) h += adFollow(f);
    h += '<label class="f">Lead (optional)<select id="ad_lead">' + opts(leads.map(function (l) { return [l.id, l.name + (l.company ? ' (' + l.company + ')' : '')]; }), f.lead_id || '', 'No lead') + '</select></label>'
      + inp('Name', 'ad_name', p.name, 'maxlength="80" autocomplete="off"')
      + inp('LinkedIn profile link', 'ad_url', p.url, 'maxlength="200" inputmode="url" autocomplete="off" placeholder="https://www.linkedin.com/in/..."')
      + inp('Headline today', 'ad_head', p.headline, 'maxlength="220" autocomplete="off"')
      + inp('The one big point (short title)', 'ad_bt', bp.title, 'maxlength="120" autocomplete="off"')
      + adTa('ad_bx', 'The one big point (why it matters)', bp.text, 3)
      + adTa('ad_str', 'What is already working (one per line, up to 6)', (d.strengths || []).join('\n'), 4)
      + AD_SECTIONS.map(function (s) { var x = sec[s[0]] || {}; return '<div class="card stack"><div class="eyebrow">' + esc(s[1]) + '</div>' + adTa('ad_' + s[0] + '_n', 'What it says or shows now', x.now, 2) + adTa('ad_' + s[0] + '_f', 'What to change', x.fix, 3) + '</div>'; }).join('')
      + adTa('ad_rem', 'Take these out (one per line)', (d.remove || []).join('\n'), 3)
      + adTa('ad_next', 'Do these in order (one per line, up to 5, the first three go in the message)', (d.next || []).join('\n'), 4)
      + inp('Loom link', 'ad_loom', d.loom, 'maxlength="300" inputmode="url" autocomplete="off" placeholder="https://www.loom.com/share/..."')
      + '<div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn pri" data-act="dvadsave"' + (D.saving ? ' disabled' : '') + '>' + (f.id ? 'Save changes' : 'Build the PDF') + '</button>'
      + (f.id ? '<button type="button" class="btn" data-act="dvaddel" style="margin-left:auto">' + (D.adconfirm ? 'Tap again to delete and end the link' : 'Delete') + '</button>' : '') + '</div></div>';
    return h;
  }
  function adLines(id) { return val(id).split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }
  function adCollect() {
    var sections = {}; AD_SECTIONS.forEach(function (s) { sections[s[0]] = { now: val('ad_' + s[0] + '_n'), fix: val('ad_' + s[0] + '_f') }; });
    return { person: { name: val('ad_name'), url: val('ad_url').trim(), headline: val('ad_head') }, big_point: { title: val('ad_bt'), text: val('ad_bx') }, strengths: adLines('ad_str'), sections: sections, remove: adLines('ad_rem'), next: adLines('ad_next'), loom: val('ad_loom').trim() };
  }
  U.acts.dvadnew = function () { D.adform = { id: null, doc: {}, lead_id: '' }; D.adconfirm = false; U.render(); window.scrollTo(0, 0); };
  U.acts.dvadback = function () { D.adform = null; D.adconfirm = false; loadAD(true); U.render(); };
  U.acts.dvadopen = function (el) { api('GET', '/audit-docs/' + el.getAttribute('data-id')).then(function (r) { D.adform = r; D.adconfirm = false; U.render(); window.scrollTo(0, 0); }).catch(fail); };
  U.acts.dvadsave = function () {
    if (D.saving || !D.adform) return;
    var doc = adCollect(), lead = val('ad_lead'); if (!doc.person.name.trim()) { U.toast('Give the person a name.'); return; }
    D.saving = true; var f = D.adform;
    var req = f.id ? api('PUT', '/audit-docs/' + f.id, { doc: doc }) : api('POST', '/audit-docs', { doc: doc, lead_id: lead });
    req.then(function (r) { D.saving = false; D.adform = r; D.adat = 0; U.toast(f.id ? 'Saved. The same link shows the new version.' : 'PDF built. Copy the message below and send it.'); U.render(); window.scrollTo(0, 0); }).catch(fail);
  };
  U.acts.dvadcopy = function (el) { if (D.adform && D.adform.message) U.copy(D.adform.message, el); };
  U.acts.dvadlink = function (el) { if (D.adform && D.adform.url) U.copy(D.adform.url, el); };
  U.acts.dvadlog = function () {
    if (D.saving || !D.adform || !D.adform.id) return; D.saving = true; var id = D.adform.id;
    api('POST', '/audit-docs/' + id + '/log', {}).then(function () { return api('GET', '/audit-docs/' + id); }).then(function (r) { D.saving = false; D.adform = r; D.adat = 0; U.toast('Logged on the lead. Stage is now Audit.'); return U.reloadLive ? U.reloadLive() : null; }).then(function () { U.render(); }).catch(fail);
  };
  U.acts.dvaddel = function () {
    if (D.saving || !D.adform || !D.adform.id) return;
    if (!D.adconfirm) { D.adconfirm = true; U.render(); return; }
    D.saving = true; var id = D.adform.id;
    api('DELETE', '/audit-docs/' + id).then(function () { D.saving = false; D.adform = null; D.adconfirm = false; D.adat = 0; U.toast('Deleted. The link no longer works.'); loadAD(true); U.render(); }).catch(fail);
  };

  /* 1.9.39: feedback after an audit. A private link, a short form, and the LinkedIn recommendation ask. The answers live on the Testimonials screen. */
  function loadFB(force) {
    if (D.fbbusy || (!force && D.fbs && Date.now() - D.fbat < 5000)) return;
    D.fbbusy = true;
    api('GET', '/feedback').then(function (r) { D.fbs = r.feedback || []; D.fbprof = r.profile_link || ''; D.fbtpl = r.rec_template || ''; D.fbtpldef = r.rec_template_default || ''; D.fbat = Date.now(); D.fbbusy = false; U.render(); }).catch(function () { D.fbbusy = false; D.fbat = Date.now(); if (!D.fbs) D.fbs = []; });
  }
  function fbFor(docId) { return (D.fbs || []).filter(function (x) { return x.doc_id === docId; })[0]; }
  function adFollow(f) {
    loadFB();
    var x = fbFor(f.id);
    var h = '<div class="card stack" style="background:var(--tint,transparent)"><div class="eyebrow">After the audit: feedback and a recommendation</div>';
    if (!x) {
      h += '<div class="sm mut">Make a private feedback link. You get the plain DM, and a short note to paste into LinkedIn\'s recommendation request, so one message asks for both.</div>'
        + (D.fbprof ? '' : '<div class="sm mut">Tip: save your LinkedIn profile link on the Testimonials screen and the DM will include it.</div>')
        + '<div class="row"><button type="button" class="btn sm pri" data-act="dvfbmake"' + (D.saving ? ' disabled' : '') + '>Make feedback link</button></div>';
    } else {
      h += '<div class="msgbox">' + esc(x.message) + '</div><div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn sm pri" data-act="dvfbreq" data-id="' + esc(x.id) + '">Copy LinkedIn request message</button><button type="button" class="btn sm" data-act="dvfbcopy" data-id="' + esc(x.id) + '">Copy DM</button><button type="button" class="btn sm" data-act="dvfblink" data-id="' + esc(x.id) + '">Copy link</button>'
        + (x.reminder ? '<button type="button" class="btn sm" data-act="dvfbremind" data-id="' + esc(x.id) + '">Copy reminder</button>' : '') + '<a class="btn sm" href="#testimonials">Open Testimonials</a></div>'
        + '<div class="sm mut">' + (x.answered ? 'Answered, ' + esc(x.score) + ' out of 5.' : 'Not answered yet' + (x.opens ? ' (opened ' + x.opens + (x.opens === 1 ? ' time' : ' times') + ')' : '') + '.') + '</div>';
    }
    return h + '</div>';
  }
  U.acts.dvfbmake = function () {
    var f = D.adform; if (D.saving || !f || !f.id) return; D.saving = true;
    api('POST', '/feedback', { doc_id: f.id, lead_id: f.lead_id || '', name: (f.doc && f.doc.person && f.doc.person.name) || '' }).then(function () { D.saving = false; D.fbat = 0; U.toast('Link made. Copy the message and send it.'); loadFB(true); U.render(); }).catch(fail);
  };
  function fbById(el) { var i = el.getAttribute('data-id'); return (D.fbs || []).filter(function (x) { return x.id === i; })[0]; }
  U.acts.dvfbcopy = function (el) { var x = fbById(el); if (x) U.copy(x.message, el); };
  U.acts.dvfbreq = function (el) { var x = fbById(el); if (x) U.copy(x.rec_request, el); };
  U.acts.dvfblink = function (el) { var x = fbById(el); if (x) U.copy(x.url, el); };
  U.acts.dvfbremind = function (el) { var x = fbById(el); if (x && x.reminder) U.copy(x.reminder, el); };

  var FB_USE = { new: ['New', 'mut'], approved: ['Approved to use', 'good'], hold: ['On hold', 'warn'] };
  var FB_REC = { none: ['Not asked', 'mut'], asked: ['Recommendation asked', 'warn'], received: ['Recommendation received', 'good'] };
  function fbStars(n) { var s = ''; for (var k = 1; k <= 5; k++) s += k <= n ? '\u2605' : '\u2606'; return s; }
  function fbCard(x) {
    var open = D.fbopen === x.id, use = FB_USE[x.use_state] || FB_USE.new, rec = FB_REC[x.rec_state] || FB_REC.none;
    var h = '<div class="card stack">'
      + '<div class="row" style="justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap"><div><div style="font-weight:600">' + esc(x.name) + '</div><div class="sm mut">' + esc(String(x.created_at).slice(0, 10)) + (x.lead_id && leadName(x.lead_id) ? ' · ' + esc(leadName(x.lead_id)) : '') + '</div></div>'
      + '<div class="row" style="gap:6px;flex-wrap:wrap">' + (x.answered ? pill(fbStars(x.score) + ' ' + x.score + '/5', x.score >= 4 ? 'good' : x.score <= 2 ? 'bad' : '') + pill(use[0], use[1]) : pill('Waiting for an answer', 'mut')) + pill(rec[0], rec[1]) + '</div></div>';
    if (x.answered) {
      h += (x.quote ? '<blockquote style="margin:0;padding-left:12px;border-left:3px solid var(--line);white-space:pre-wrap;overflow-wrap:anywhere">' + esc(x.quote_final || x.quote) + '</blockquote>' : '<div class="sm mut">No line written. They chose to keep it private.</div>')
        + '<div class="sm mut">' + (x.shareable ? 'May be shared as: ' + esc(x.shareable.by) : 'Private. Cannot be shared.') + '</div>';
    } else h += '<div class="sm mut">' + (x.opens ? 'Opened ' + x.opens + (x.opens === 1 ? ' time' : ' times') + ', not answered.' : 'Not opened yet.') + '</div>';
    h += '<div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn sm pri" data-act="dvfbreq" data-id="' + esc(x.id) + '">Copy LinkedIn request message</button><button type="button" class="btn sm" data-act="dvfbopen" data-id="' + esc(x.id) + '">' + (open ? 'Close' : 'Details') + '</button>';
    if (x.shareable) h += (x.use_state === 'approved' ? '<button type="button" class="btn sm" data-act="dvfbuse" data-id="' + esc(x.id) + '" data-v="hold">Put on hold</button>' : '<button type="button" class="btn sm pri" data-act="dvfbuse" data-id="' + esc(x.id) + '" data-v="approved">Approve to use</button>') + '<button type="button" class="btn sm" data-act="dvfbcopyq" data-id="' + esc(x.id) + '">Copy quote</button>';
    h += (x.rec_state === 'none' ? '<button type="button" class="btn sm" data-act="dvfbrec" data-id="' + esc(x.id) + '" data-v="asked">Mark recommendation asked</button>' : '') + (x.rec_state !== 'received' ? '<button type="button" class="btn sm" data-act="dvfbrec" data-id="' + esc(x.id) + '" data-v="received">Mark recommendation received</button>' : '')
      + (x.reminder ? '<button type="button" class="btn sm" data-act="dvfbremind" data-id="' + esc(x.id) + '">Copy reminder</button>' : '') + '</div>';
    if (open) {
      h += '<div class="stack" style="border-top:1px solid var(--line);padding-top:10px">'
        + (x.view || []).map(function (v) { return '<div><div class="sm mut">' + esc(v.label) + '</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(v.text) + '</div></div>'; }).join('')
        + (x.answered && x.shareable ? '<label class="f">Wording to use (your edit; their original stays saved)<textarea id="fb_q" rows="3" maxlength="600">' + esc(x.quote_final || x.quote) + '</textarea></label><div class="row"><button type="button" class="btn sm pri" data-act="dvfbsaveq" data-id="' + esc(x.id) + '">Save wording</button></div>' : '')
        + '<label class="f">The LinkedIn recommendation text (paste it here when it arrives)<textarea id="fb_r" rows="3" maxlength="3000">' + esc(x.rec_text || '') + '</textarea></label><div class="row"><button type="button" class="btn sm" data-act="dvfbsaver" data-id="' + esc(x.id) + '">Save recommendation text</button>'
        + '<button type="button" class="btn sm" data-act="dvfbdel" data-id="' + esc(x.id) + '" style="margin-left:auto">' + (D.fbconfirm === x.id ? 'Tap again to delete and end the link' : 'Delete') + '</button></div></div>';
    }
    return h + '</div>';
  }
  U.screens.testimonials = function () {
    loadFB();
    var xs = D.fbs || [], ready = xs.filter(function (x) { return x.use_state === 'approved' && x.shareable; }).length, got = xs.filter(function (x) { return x.rec_state === 'received'; }).length;
    var h = '<div class="stack">' + head('Testimonials', 'Feedback after an audit, quotes you can use, and LinkedIn recommendations.');
    h += '<div class="card stack"><h3 style="margin:0">Asking for a LinkedIn recommendation</h3><div class="sm mut">1. Open an audit PDF in Audits and press Make feedback link. 2. On LinkedIn open your profile, choose Ask for a recommendation, pick the person, and paste the request message below into the personalized message box. It carries the feedback link, so one message asks for both. 3. Come back and press Mark recommendation asked.</div>'
      + '<label class="f">Your request message (use {name} for their first name and {link} for their feedback link)<textarea id="fb_tpl" rows="6" maxlength="700">' + esc(D.fbtpl || D.fbtpldef || '') + '</textarea></label>'
      + '<div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn sm pri" data-act="dvfbsavetpl"' + (D.saving ? ' disabled' : '') + '>Save message</button><button type="button" class="btn sm" data-act="dvfbresettpl"' + (D.saving ? ' disabled' : '') + '>Back to the standard message</button>' + (D.fbtpl ? pill('Your wording', 'good') : pill('Standard wording', 'mut')) + '</div>'
      + inp('Your LinkedIn profile link (goes in the DM, so people can also recommend from your profile: More, then Recommend)', 'fb_prof', D.fbprof || '', 'maxlength="300" inputmode="url" autocomplete="off" placeholder="https://www.linkedin.com/in/..."')
      + '<div class="row"><button type="button" class="btn sm pri" data-act="dvfbsavelink"' + (D.saving ? ' disabled' : '') + '>Save link</button>' + (D.fbprof ? pill('Saved', 'good') : '') + '</div></div>';
    h += '<div class="card"><div class="row" style="gap:18px;flex-wrap:wrap"><div><div style="font-size:22px;font-weight:700">' + xs.filter(function (x) { return x.answered; }).length + '</div><div class="sm mut">Answers</div></div><div><div style="font-size:22px;font-weight:700">' + ready + '</div><div class="sm mut">Quotes approved</div></div><div><div style="font-size:22px;font-weight:700">' + got + '</div><div class="sm mut">Recommendations</div></div></div></div>';
    h += D.fbs ? (xs.length ? xs.map(fbCard).join('') : '<div class="card"><div class="empty">Nothing yet. Open an audit PDF in Audits and tap Make feedback link.</div></div>') : '<div class="sk" style="height:200px"></div>';
    return h + '</div>';
  };
  function fbPatch(el, body, msg) {
    var x = fbById(el); if (!x || D.saving) return; D.saving = true;
    api('PATCH', '/feedback/' + x.id, body).then(function () { D.saving = false; D.fbat = 0; if (msg) U.toast(msg); loadFB(true); U.render(); }).catch(fail);
  }
  U.acts.dvfbopen = function (el) { var i = el.getAttribute('data-id'); D.fbopen = D.fbopen === i ? null : i; D.fbconfirm = null; U.render(); };
  U.acts.dvfbuse = function (el) { fbPatch(el, { use_state: el.getAttribute('data-v') }, el.getAttribute('data-v') === 'approved' ? 'Approved to use.' : 'On hold.'); };
  U.acts.dvfbrec = function (el) { fbPatch(el, { rec_state: el.getAttribute('data-v') }, 'Saved.'); };
  U.acts.dvfbsaveq = function (el) { fbPatch(el, { quote_final: val('fb_q') }, 'Wording saved.'); };
  U.acts.dvfbsaver = function (el) { fbPatch(el, { rec_text: val('fb_r') }, 'Saved.'); };
  U.acts.dvfbcopyq = function (el) { var x = fbById(el); if (x && x.shareable) U.copy('"' + x.shareable.text + '" ' + x.shareable.by, el); };
  function fbSave(body, msg) {
    if (D.saving) return; D.saving = true;
    api('PUT', '/feedback-settings', body).then(function () { D.saving = false; D.fbat = 0; U.toast(msg); loadFB(true); U.render(); }).catch(fail);
  }
  U.acts.dvfbsavelink = function () { fbSave({ profile_link: val('fb_prof').trim() }, 'Link saved.'); };
  U.acts.dvfbsavetpl = function () { var v = val('fb_tpl').trim(); fbSave({ rec_template: v === (D.fbtpldef || '').trim() ? '' : v }, 'Message saved.'); };
  U.acts.dvfbresettpl = function () { fbSave({ rec_template: '' }, 'Back to the standard message.'); };
  U.acts.dvfbdel = function (el) {
    var x = fbById(el); if (!x || D.saving) return;
    if (D.fbconfirm !== x.id) { D.fbconfirm = x.id; U.render(); return; }
    D.saving = true;
    api('DELETE', '/feedback/' + x.id).then(function () { D.saving = false; D.fbopen = null; D.fbconfirm = null; D.fbat = 0; U.toast('Deleted. The link no longer works.'); loadFB(true); U.render(); }).catch(fail);
  };

  U.screens.audits = function () {
    load(false);
    var h = '<div class="stack">' + head('Audits', 'The pre-call profile audit: three fixes and one outbound angle. One page, ready to send. Logging it moves the lead to Audit.');
    h = gate(h); if (!D.data) return h;
    loadAD(); loadAI();
    if (D.adform) return h + adForm() + '</div>';
    h += adList() + aiList();
    var leads = ((U.live && U.live.leads) || []).filter(function (l) { return l.stage !== 'away' && l.stage !== 'booked'; });
    var cur = D.audit && D.data.audits.filter(function (a) { return a.id === D.audit; })[0];
    h += '<div class="dv-grid"><div class="card stack"><h3>New audit</h3><label class="f">Lead<select id="au_l">' + opts(leads.map(function (l) { return [l.id, l.name + (l.company ? ' (' + l.company + ')' : '')]; }), '', 'Choose a lead') + '</select></label>'
      + [1, 2, 3].map(function (n) { return inp('Fix ' + n, 'au_f' + n, '', 'maxlength="300" placeholder="One change, one reason" autocomplete="off"'); }).join('')
      + '<label class="f">Outbound angle<textarea id="au_a" maxlength="1000" placeholder="The one angle to open the DM with"></textarea></label><div class="row"><button type="button" class="btn pri" data-act="dvabuild"' + (D.saving ? ' disabled' : '') + '>Build one-pager</button></div></div>'
      + '<div class="card"><div class="eyebrow">One-pager</div><div class="msgbox" style="margin-top:8px">' + esc(cur ? cur.out : 'Build one, or pick one from the list below.') + '</div>'
      + (cur ? '<div class="row" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="btn sm" data-act="dvacopy">Copy</button>' + (cur.logged ? pill('Logged on ' + (leadName(cur.lead_id) || 'the lead'), 'good') : '<button type="button" class="btn sm pri" data-act="dvalog">Log on lead and set stage to Audit</button>') + '<button type="button" class="btn sm" data-act="dvadel" style="margin-left:auto">Delete</button></div>' : '') + '</div></div>';
    var xs = D.data.audits;
    h += '<div class="card"><h3 style="margin-bottom:6px">Past audits</h3>' + (xs.length ? xs.map(function (a) {
      return '<button type="button" class="dv-in" style="width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--line);color:inherit;font:inherit;cursor:pointer" data-act="dvaopen" data-id="' + esc(a.id) + '"><div class="mn"><div class="t" style="font-weight:600">' + esc(leadName(a.lead_id) || 'Lead') + '</div><div class="d sm mut">' + esc(String(a.created_at).slice(0, 10) + ' · ' + (a.created_by || '')) + '</div></div>' + pill(a.logged ? 'Logged' : 'Not logged', a.logged ? 'good' : 'mut') + '</button>';
    }).join('') : '<div class="empty">No audits yet.</div>') + '</div>';
    return h + '</div>';
  };
  U.acts.dvaopen = function (el) { D.audit = el.getAttribute('data-id'); U.render(); };
  U.acts.dvabuild = function () {
    if (D.saving) return; var b = { lead_id: val('au_l'), fixes: [val('au_f1'), val('au_f2'), val('au_f3')], angle: val('au_a') };
    if (!b.lead_id) { U.toast('Choose a lead.'); return; }
    D.saving = true; api('POST', '/audits', b).then(function (r) { D.saving = false; D.audit = r.id; return refresh(); }).then(function () { U.toast('One-pager built.'); }).catch(fail);
  };
  U.acts.dvacopy = function (el) { var a = D.audit && D.data.audits.filter(function (x) { return x.id === D.audit; })[0]; if (a) U.copy(a.out, el); };
  U.acts.dvalog = function () {
    if (D.saving || !D.audit) return; D.saving = true;
    api('POST', '/audits/' + D.audit + '/log', {}).then(function () { D.saving = false; return refresh().then(function () { return U.reloadLive ? U.reloadLive() : null; }); }).then(function () { U.toast('Logged on the lead. Stage is now Audit.'); }).catch(fail);
  };
  U.acts.dvadel = function () { if (D.saving || !D.audit) return; var id = D.audit; D.saving = true; api('DELETE', '/audits/' + id).then(function () { D.saving = false; D.audit = null; return refresh(); }).catch(fail); };

  setTimeout(function () { load(true); }, 1500);   /* so the Inbox count in the menu is right from the start */
})();
