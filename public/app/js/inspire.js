/* Inspiration (1.9.12). Posts we liked on LinkedIn, saved with the Save to UNS button. Tag them, say why, and use one to start a draft.
   Kept apart from our posts: never on a client door, never in our numbers. All text is escaped. */
(function () {
  var U = window.U, esc = U.esc, pill = U.pill;
  var live0 = U.isLive; U.isLive = function (k) { return k === 'inspiration' || live0(k); };
  var PEOPLE = U.OWNERS || ['Tabish', 'Ali', 'Mehak'];
  var TAGS = [['hook', 'Hook'], ['format', 'Format'], ['topic', 'Topic'], ['visual', 'Visual']];
  var I = { data: null, clients: null, busy: false, err: null, tag: 'all', who: 'All', use: null, confirm: null, at: 0 };
  function api(method, path, body) {
    return fetch('/app/api' + path, { method: method, credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw new Error('No connection. Try again when you are back online.'); })
      .then(function (r) { if (r.status === 401) { location.replace('/app/login.html'); throw new Error('auth'); } return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); });
  }
  function load(force) {
    if (I.busy || (!force && I.data && Date.now() - I.at < 4000)) return;
    I.busy = true;
    Promise.all([api('GET', '/inspiration'), I.clients ? Promise.resolve(null) : api('GET', '/clients').catch(function () { return { clients: [] }; })])
      .then(function (r) { I.data = r[0].items || []; if (r[1]) I.clients = (r[1].clients || []).filter(function (c) { return c.stage !== 'ended'; }); I.busy = false; I.at = Date.now(); I.err = null; U.render(); })
      .catch(function (e) { I.busy = false; I.at = Date.now(); I.err = e.message === 'auth' ? null : e.message; U.render(); });
  }
  function day(iso) { if (!iso) return ''; try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function chips(list, cur, act) { return '<div class="tabs" role="group">' + list.map(function (x) { return '<button type="button" data-act="' + act + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (cur === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
  function whoseOpts() {
    return '<option value="">Whose post?</option><optgroup label="Us">' + PEOPLE.map(function (p) { return '<option value="f:' + esc(p) + '">' + esc(p) + '</option>'; }).join('') + '</optgroup>'
      + ((I.clients || []).length ? '<optgroup label="Clients">' + I.clients.map(function (c) { return '<option value="c:' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') + '</optgroup>' : '');
  }
  function card(x) {
    var img = x.files && x.files[0] ? '<img src="/app/api/inspiration/' + encodeURIComponent(x.id) + '/files/' + encodeURIComponent(x.files[0].id) + '" alt="" loading="lazy" style="width:100%;max-height:260px;object-fit:cover;border-radius:10px;display:block;background:var(--tint)">' : '';
    var h = '<div class="card stack" style="gap:10px">' + img
      + '<div class="row" style="justify-content:space-between;gap:8px;align-items:flex-start"><div><b>' + esc(x.author || 'Someone on LinkedIn') + '</b><div class="sm mut">Posted ' + esc(day(x.posted_at)) + ' · saved by ' + esc(x.saved_by || '') + '</div></div>'
      + (x.used ? pill('Used ' + x.used + (x.used === 1 ? ' time' : ' times'), 'good') : '') + '</div>'
      + (x.text ? '<div class="priv" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:9.5em;overflow:hidden;font-size:14px;line-height:1.45">' + esc(x.text) + '</div>' : '<div class="sm mut">No text was saved for this one.</div>')
      + '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><label class="f" style="flex:0 0 140px">Tag<select data-insp-tag="' + esc(x.id) + '"><option value="">No tag</option>' + TAGS.map(function (t) { return '<option value="' + t[0] + '"' + (x.tag === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></label>'
      + '<label class="f" style="flex:1 1 200px">Why we liked it<textarea rows="2" maxlength="500" data-insp-note="' + esc(x.id) + '" placeholder="The hook. Copy the first line format.">' + esc(x.note || '') + '</textarea></label></div>';
    if (I.use === x.id) h += '<div class="row" style="gap:8px;flex-wrap:wrap"><select id="insp_whose">' + whoseOpts() + '</select><button type="button" class="btn pri sm" data-act="inspgo" data-id="' + esc(x.id) + '">Start the draft</button><button type="button" class="btn sm" data-act="inspuse" data-id="">Cancel</button></div>';
    else h += '<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn pri sm" data-act="inspuse" data-id="' + esc(x.id) + '">Use this</button><a class="btn sm" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">Open on LinkedIn</a>'
      + (I.confirm === x.id ? '<button type="button" class="btn sm" data-act="inspdel" data-id="' + esc(x.id) + '" style="margin-left:auto">Yes, remove it</button>' : '<button type="button" class="btn sm" data-act="inspask" data-id="' + esc(x.id) + '" style="margin-left:auto">Remove</button>') + '</div>';
    return h + '</div>';
  }
  U.screens.inspiration = function () {
    load(false);
    var h = '<div class="stack"><div class="head"><div><h1>Inspiration</h1><div class="sub">Posts we liked on LinkedIn. In Chrome, press Inspiration under any post. Tag it, say why, and press Use this to start a draft from it. Clients never see this.</div></div></div>';
    if (I.err) return h + '<div class="banner warn">Could not load Inspiration. ' + esc(I.err) + '</div></div>';
    if (!I.data) return h + '<div class="sk" style="height:240px"></div></div>';
    h += '<div class="row" style="gap:10px;flex-wrap:wrap">' + chips([['all', 'All']].concat(TAGS).concat([['none', 'No tag']]), I.tag, 'insptag') + chips([['All', 'Everyone']].concat(PEOPLE.map(function (p) { return [p, p]; })), I.who, 'inspwho') + '</div>';
    var xs = I.data.filter(function (x) { return (I.tag === 'all' || (I.tag === 'none' ? !x.tag : x.tag === I.tag)) && (I.who === 'All' || x.saved_by === I.who); });
    if (!I.data.length) return h + '<div class="card empty">Nothing saved yet. In Chrome on LinkedIn, press Inspiration under a post you like. Get the button in My account, Save to UNS button.</div></div>';
    if (!xs.length) return h + '<div class="card empty">Nothing here with these filters.</div></div>';
    return h + '<div class="grid g2" style="align-items:start">' + xs.map(card).join('') + '</div></div>';
  };
  var A = U.acts;
  A.insptag = function (el) { I.tag = el.getAttribute('data-v'); U.render(); };
  A.inspwho = function (el) { I.who = el.getAttribute('data-v'); U.render(); };
  A.inspuse = function (el) { I.use = el.getAttribute('data-id') || null; U.render(); };
  A.inspask = function (el) { I.confirm = el.getAttribute('data-id'); U.render(); };
  A.inspdel = function (el) {
    var id = el.getAttribute('data-id');
    api('DELETE', '/inspiration/' + encodeURIComponent(id)).then(function () { I.confirm = null; I.data = I.data.filter(function (x) { return x.id !== id; }); U.toast('Removed.'); U.render(); })
      .catch(function (e) { U.toast('<b>Not removed.</b> ' + esc(e.message)); });
  };
  A.inspgo = function (el) {
    var id = el.getAttribute('data-id'), s = document.getElementById('insp_whose'), v = s ? s.value : '';
    if (!v) { U.toast('Choose whose post it is first.'); return; }
    var b = v.indexOf('c:') === 0 ? { client_id: v.slice(2) } : { for_founder: v.slice(2) };
    api('POST', '/inspiration/' + encodeURIComponent(id) + '/use', b).then(function (r) { I.use = null; I.at = 0; U.toast('Draft started from this idea.'); if (U.openPost) U.openPost(r.id); else U.go('posts'); })
      .catch(function (e) { U.toast('<b>Not started.</b> ' + esc(e.message)); });
  };
  /* tag and note save on their own */
  var timers = {};
  function patch(id, b) { api('PATCH', '/inspiration/' + encodeURIComponent(id), b).then(function () { var x = (I.data || []).filter(function (y) { return y.id === id; })[0]; if (x) Object.assign(x, b); }).catch(function (e) { U.toast('<b>Not saved.</b> ' + esc(e.message)); }); }
  document.addEventListener('change', function (e) { var t = e.target, id = t && t.getAttribute && t.getAttribute('data-insp-tag'); if (id) patch(id, { tag: t.value || null }); });
  document.addEventListener('input', function (e) { var t = e.target, id = t && t.getAttribute && t.getAttribute('data-insp-note'); if (!id) return; clearTimeout(timers[id]); timers[id] = setTimeout(function () { patch(id, { note: t.value }); }, 900); });
})();
