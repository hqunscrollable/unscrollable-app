/* Content pillars (1.9.30). The 3 to 5 things each person or client posts about, this week's and this month's mix,
   and which pillar does best. Founders only: the client door never gets any of it. All text is escaped. */
(function () {
  var U = window.U, esc = U.esc;
  var live0 = U.isLive; U.isLive = function (k) { return k === 'pillars' || live0(k); };
  var NONE = '#9AA0AC';
  var COLOR_NAMES = ['Indigo', 'Teal', 'Amber', 'Pink', 'Violet', 'Green', 'Red', 'Blue'];
  var MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var P = { who: null, data: null, busy: false, err: null, at: 0, seq: 0, form: null, confirm: false, saving: false };

  var css = document.createElement('style');
  css.textContent = '.pl-chips{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.pl-chips em{font-style:normal;color:var(--muted);font-size:11px;letter-spacing:.08em;text-transform:uppercase}'
    + '.pl-chip{border:1px solid var(--line);background:var(--surface);border-radius:999px;padding:0 16px;min-height:40px;font-weight:600;font-size:13px;overflow-wrap:anywhere}.pl-chip[aria-pressed="true"]{background:var(--brand);border-color:var(--brand);color:var(--brand-fg)}'
    + '.pl-h{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}'
    + '.pl-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}'
    + '.pl-p{border:1px solid var(--line);border-top:5px solid var(--c);border-radius:12px;padding:14px;min-width:0;overflow-wrap:anywhere}.pl-p b{display:block;font-family:var(--fd);font-size:16px}.pl-p p{margin:4px 0 10px;color:var(--muted);font-size:13px}'
    + '.pl-add{border:1px dashed var(--line);background:none;border-radius:12px;padding:14px;min-height:96px;color:var(--muted);font-size:13px;font-weight:600}'
    + '.pl-form{margin-top:12px;border:1px solid var(--brand);border-radius:12px;padding:14px;display:grid;gap:10px;grid-template-columns:minmax(0,1fr) minmax(0,2fr)}.pl-form .w{grid-column:1/-1}'
    + '.pl-sw{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px}.pl-sw button{width:36px;height:36px;min-height:36px;padding:0;border-radius:50%;border:0;background:var(--c)}.pl-sw button[aria-pressed="true"]{outline:3px solid var(--fg);outline-offset:2px}.pl-sw button:disabled{opacity:.2;cursor:default}'
    + '.pl-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}'
    + '.pl-bar{display:flex;gap:2px;height:16px;border-radius:8px;overflow:hidden;background:var(--surface-2)}.pl-bar i{display:block;background:var(--c)}'
    + '.pl-key{display:flex;gap:8px 18px;flex-wrap:wrap;margin-top:10px;font-size:13px}.pl-key>span{display:inline-flex;gap:6px;align-items:center;overflow-wrap:anywhere}'
    + '.pl-dot{display:inline-block;flex:none;width:10px;height:10px;border-radius:50%;background:var(--c)}'
    + '.pl-tag{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--line);padding:10px 0}.pl-tag>span{min-width:0;overflow-wrap:anywhere;flex:1 1 220px}.pl-tag select{width:auto;min-width:180px;max-width:100%}'
    + '.pl-r{display:grid;grid-template-columns:minmax(180px,2fr) repeat(4,minmax(0,1fr));gap:10px;align-items:center;border-top:1px solid var(--line);padding:12px 0}.pl-r.h{border:0;padding:0 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}'
    + '.pl-r .n{display:flex;gap:8px;align-items:center;font-weight:600;flex-wrap:wrap;overflow-wrap:anywhere;min-width:0}.pl-r small{display:none}'
    + '.pl-best{background:var(--success-bg);color:var(--success-fg);border-radius:999px;padding:2px 10px;font-size:11px;font-weight:700}.pl-few{background:var(--surface-2);color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:1px 10px;font-size:11px;font-weight:600}'
    + '@media(max-width:760px){.pl-two,.pl-form{grid-template-columns:minmax(0,1fr)}.pl-r{grid-template-columns:repeat(4,minmax(0,1fr))}.pl-r .n{grid-column:1/-1}.pl-r.h{display:none}.pl-r small{display:block;color:var(--muted);font-size:11px}}';
  document.head.appendChild(css);

  function api(method, path, body) {
    return fetch('/app/api' + path, { method: method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw new Error('No connection. Try again when you are back online.'); })
      .then(function (r) { if (r.status === 401) { location.replace('/app/login.html'); throw new Error('auth'); } return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); });
  }
  function load(force) {
    if (!force && (P.busy || P.err && Date.now() - P.at < 4000 || P.data && Date.now() - P.at < 4000)) return;
    var seq = ++P.seq; P.busy = true;
    api('GET', '/pillars' + (P.who ? '?who=' + encodeURIComponent(P.who) : '')).then(function (d) {
      if (seq !== P.seq) return;
      P.data = d; P.who = d.who; P.busy = false; P.at = Date.now(); P.err = null; redraw();
    }).catch(function (e) { if (seq !== P.seq) return; P.busy = false; P.at = Date.now(); P.err = e.message === 'auth' ? null : e.message; redraw(); });
  }
  /* what is being typed survives a redraw */
  function readForm() {
    if (!P.form) return;
    var n = document.getElementById('pl_name'), c = document.getElementById('pl_covers');
    if (n) P.form.name = n.value; if (c) P.form.covers = c.value;
  }
  function redraw() { if (U.S.route !== 'pillars') return; readForm(); U.render(); }
  function fail(e) { P.saving = false; if (e.message !== 'auth') U.toast('<b>Not saved.</b> ' + esc(e.message)); redraw(); }

  function colorOf(c) { return P.data.colors.indexOf(c) >= 0 ? c : NONE; }
  function dot(c) { return '<i class="pl-dot" style="--c:' + colorOf(c) + '"></i>'; }
  function whoName() { var o = P.data.owners.filter(function (x) { return x.who === P.data.who; })[0]; return o ? o.name : ''; }
  function dayText(iso) { if (!iso) return 'No date'; try { return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); } catch (e) { return iso; } }
  function num(n) { return n === null || n === undefined ? '-' : Number(n).toLocaleString('en-GB'); }

  function chips() {
    var d = P.data, group = function (client) {
      return d.owners.filter(function (o) { return o.client === client; }).map(function (o) { return '<button type="button" class="pl-chip" data-act="plwho" data-v="' + esc(o.who) + '" aria-pressed="' + (o.who === P.who) + '">' + esc(o.name) + '</button>'; }).join('');
    };
    var cl = group(true);
    return '<div class="pl-chips" role="group" aria-label="Whose pillars"><em>Us</em>' + group(false) + (cl ? '<em>Clients</em>' + cl : '') + '</div>';
  }
  function form() {
    var f = P.form, d = P.data;
    return '<div class="pl-form"><label class="f">Name<input id="pl_name" maxlength="40" autocomplete="off" value="' + esc(f.name) + '"></label>'
      + '<label class="f">One line: what it covers<input id="pl_covers" maxlength="140" autocomplete="off" value="' + esc(f.covers) + '"></label>'
      + '<div class="w"><div class="sm"><b>Colour</b> <span class="mut">The faded ones are taken.</span></div><div class="pl-sw" role="group" aria-label="Colour">' + d.colors.map(function (c, i) {
        var taken = f.color !== c && d.pillars.some(function (p) { return p.id !== f.id && p.color === c; });   /* one colour each, or the bars say nothing */
        return '<button type="button" data-act="plcolor" data-v="' + esc(c) + '" style="--c:' + colorOf(c) + '" aria-pressed="' + (f.color === c) + '" aria-label="' + (COLOR_NAMES[i] || 'Colour') + (taken ? ', taken' : '') + '"' + (taken ? ' disabled' : '') + '></button>';
      }).join('') + '</div></div>'
      + '<div class="w row"><button type="button" class="btn pri sm" data-act="plsave"' + (P.saving ? ' disabled' : '') + '>Save</button><button type="button" class="btn sm" data-act="plcancel">Cancel</button>'
      + (f.id ? (P.confirm ? '<span class="sm" style="margin-left:auto">Its posts will have no pillar.</span><button type="button" class="btn sm" data-act="pldel"' + (P.saving ? ' disabled' : '') + '>Yes, delete it</button>' : '<button type="button" class="btn sm" data-act="pldelask" style="margin-left:auto">Delete</button>') : '') + '</div></div>';
  }
  function list() {
    var d = P.data, ps = d.pillars;
    var h = '<div class="card"><div class="pl-h"><h3>' + esc(whoName()) + '&#39;s pillars</h3><span class="sm mut">' + ps.length + ' of ' + d.max + '</span></div>';
    if (ps.length < d.min) h += '<div class="banner" style="margin-bottom:12px">Add at least ' + d.min + ' pillars. ' + d.max + ' at most.</div>';
    h += '<div class="pl-list">' + ps.map(function (p) { return '<div class="pl-p" style="--c:' + colorOf(p.color) + '"><b>' + esc(p.name) + '</b><p>' + esc(p.covers) + '</p><button type="button" class="btn sm" data-act="pledit" data-id="' + esc(p.id) + '">Edit</button></div>'; }).join('')
      + (ps.length < d.max ? '<button type="button" class="pl-add" data-act="plnew">+ Add pillar</button>' : '') + '</div>';
    return h + (P.form ? form() : '') + '</div>';
  }
  function mixCard(title, sub, m) {
    var d = P.data;
    var parts = d.pillars.map(function (p) { return [p.name, p.color, m.counts[p.id] || 0, false]; }).concat([['No pillar', NONE, m.none, true]]);
    var h = '<div class="card"><div class="pl-h"><h3>' + title + '</h3><span class="sm mut">' + esc(sub) + ' · ' + m.total + ' post' + (m.total === 1 ? '' : 's') + '</span></div>';
    if (!m.total) return h + '<div class="sm mut">No posts dated here yet.</div></div>';
    return h + '<div class="pl-bar" aria-hidden="true">' + parts.filter(function (x) { return x[2]; }).map(function (x) { return '<i style="--c:' + (x[3] ? NONE : colorOf(x[1])) + ';flex:' + Number(x[2]) + ' 1 0"></i>'; }).join('') + '</div>'
      + '<div class="pl-key">' + parts.map(function (x) { return '<span><i class="pl-dot" style="--c:' + (x[3] ? NONE : colorOf(x[1])) + '"></i>' + esc(x[0]) + ' <b>' + x[2] + '</b>' + (x[3] ? '' : ' <span class="mut">' + Math.round((x[2] / m.total) * 100) + '%</span>') + '</span>'; }).join('') + '</div></div>';
  }
  function mix() {
    var d = P.data, w = d.week, a = new Date(w.from + 'T12:00:00Z'), b = new Date(w.to + 'T12:00:00Z');
    var wl = a.getUTCDate() + (a.getUTCMonth() === b.getUTCMonth() ? '' : ' ' + MN[a.getUTCMonth()].slice(0, 3)) + ' to ' + b.getUTCDate() + ' ' + MN[b.getUTCMonth()].slice(0, 3);
    return '<div class="pl-two">' + mixCard('This week', wl, w) + mixCard('This month', MN[+d.month.from.slice(5, 7) - 1], d.month) + '</div>';
  }
  function untagged() {
    var d = P.data;
    if (!d.pillars.length || !d.untagged.length) return '';
    var o = '<option value="">Choose pillar</option>' + d.pillars.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('');
    var more = d.untagged_total - d.untagged.length;
    return '<div class="card"><div class="pl-h"><h3>Posts with no pillar</h3><span class="sm mut">Tag them right here</span></div>'
      + d.untagged.map(function (p) { return '<div class="pl-tag"><span>' + esc(dayText(p.date)) + ' · ' + esc(p.title) + (p.status === 'published' ? ' <span class="pill mut">Live</span>' : '') + '</span><select data-pltag="' + esc(p.id) + '" aria-label="Pillar for ' + esc(p.title) + '">' + o + '</select></div>'; }).join('')
      + (more > 0 ? '<div class="sm mut" style="margin-top:8px">And ' + more + ' more. They show up as you tag these.</div>' : '') + '</div>';
  }
  function performs() {
    var d = P.data;
    if (!d.pillars.length) return '';
    var by = {}; d.pillars.forEach(function (p) { by[p.id] = p; });
    var any = d.performance.some(function (r) { return r.with_numbers; });
    var h = '<div class="card"><div class="pl-h"><h3>What performs</h3><span class="sm mut">Average per post, all live posts with numbers</span></div>';
    if (!any) return h + '<div class="sm mut">Nothing to compare yet. Tag live posts that have numbers, or add numbers to tagged ones.</div></div>';
    var cell = function (label, v) { return '<div class="tn"><small>' + label + '</small>' + v + '</div>'; };
    h += '<div class="pl-r h"><div>Pillar</div><div>Posts</div><div>Impressions</div><div>Comments</div><div>Engagement</div></div>';
    h += d.performance.map(function (r) {
      var p = by[r.id]; if (!p) return '';
      var posts = r.with_numbers + (r.live > r.with_numbers ? ' <span class="mut sm">of ' + r.live + '</span>' : '');
      return '<div class="pl-r"><div class="n">' + dot(p.color) + esc(p.name) + (r.best ? ' <span class="pl-best">Best so far</span>' : r.few ? ' <span class="pl-few">Too few to say</span>' : '') + '</div>'
        + cell('Posts', posts) + cell('Impressions', num(r.avg_impressions)) + cell('Comments', num(r.avg_comments)) + cell('Engagement', r.engagement_rate === null ? '-' : r.engagement_rate + '%') + '</div>';
    }).join('');
    return h + '<div class="sm mut" style="margin-top:12px">A pillar is called best once it and one other pillar have ' + d.min_for_best + ' posts with numbers each. Engagement is reactions, comments and reposts out of impressions, the same sum Analytics uses.</div></div>';
  }

  U.screens.pillars = function () {
    load(false);
    var head = '<div class="head"><div><h1>Content pillars</h1><div class="sub">The ' + (P.data ? P.data.min + ' to ' + P.data.max : '3 to 5') + ' things each person posts about. Clients never see this.</div></div></div>';
    if (P.err) return '<div class="stack">' + head + '<div class="banner warn">' + esc(P.err) + ' <button type="button" class="btn sm" data-act="plretry">Try again</button></div></div>';
    if (!P.data) return '<div class="stack">' + head + '<div class="empty">Loading...</div></div>';
    if (P.data.who !== P.who) return '<div class="stack">' + head + chips() + '<div class="empty">Loading...</div></div>';
    return '<div class="stack">' + head + chips() + list() + mix() + untagged() + performs() + '</div>';
  };

  var A = U.acts;
  A.plretry = function () { P.err = null; load(true); U.render(); };
  A.plwho = function (el) { var w = el.getAttribute('data-v'); if (w === P.who) return; P.who = w; P.form = null; P.confirm = false; load(true); U.render(); };
  A.plnew = function () {
    var used = P.data.pillars.map(function (p) { return p.color; });
    P.form = { id: null, name: '', covers: '', color: P.data.colors.filter(function (c) { return used.indexOf(c) < 0; })[0] || P.data.colors[0] };
    P.confirm = false; U.render(); var n = document.getElementById('pl_name'); if (n) n.focus();
  };
  A.pledit = function (el) {
    var id = el.getAttribute('data-id'), p = P.data.pillars.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    P.form = { id: p.id, name: p.name, covers: p.covers, color: p.color }; P.confirm = false; U.render(); var n = document.getElementById('pl_name'); if (n) n.focus();
  };
  A.plcancel = function () { P.form = null; P.confirm = false; U.render(); };
  A.plcolor = function (el) {
    if (!P.form) return; P.form.color = el.getAttribute('data-v');
    [].forEach.call(document.querySelectorAll('.pl-sw button'), function (b) { b.setAttribute('aria-pressed', String(b === el)); });
  };
  A.plsave = function () {
    if (P.saving || !P.form) return; readForm(); var f = P.form, b = { name: f.name.trim(), covers: f.covers.trim(), color: f.color };
    if (!b.name) { U.toast('Give the pillar a name.'); return; }
    if (!f.id) b.who = P.who;
    P.saving = true;
    api(f.id ? 'PATCH' : 'POST', '/pillars' + (f.id ? '/' + f.id : ''), b).then(function () { P.saving = false; P.form = null; U.toast('Saved.'); load(true); }).catch(fail);
  };
  A.pldelask = function () { readForm(); P.confirm = true; U.render(); };
  A.pldel = function () {
    if (P.saving || !P.form || !P.form.id) return; P.saving = true;
    api('DELETE', '/pillars/' + P.form.id).then(function () { P.saving = false; P.form = null; P.confirm = false; U.toast('Pillar deleted.'); load(true); }).catch(fail);
  };
  /* the app redraws by itself now and then: keep every keystroke, so a redraw never eats what was typed */
  document.addEventListener('input', function (e) {
    if (e.target && (e.target.id === 'pl_name' || e.target.id === 'pl_covers')) readForm();
  });
  document.addEventListener('change', function (e) {
    var el = e.target; if (!el || !el.getAttribute || !el.getAttribute('data-pltag') || !el.value) return;
    el.disabled = true;
    api('PATCH', '/posts/' + el.getAttribute('data-pltag'), { pillar_id: el.value }).then(function () { U.toast('Tagged.'); load(true); }).catch(function (x) { el.disabled = false; el.value = ''; fail(x); });
  });
})();
