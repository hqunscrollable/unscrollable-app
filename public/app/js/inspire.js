/* Inspiration (1.9.12). Posts we liked on LinkedIn, saved with the Save to UNS button. Tag them, say why, and use one to start a draft.
   Kept apart from our posts: never on a client door, never in our numbers. All text is escaped.
   1.9.51: a star on a post, the people we like, and a page for each person with all their saved posts, Copy all and Download all. */
(function () {
  var U = window.U, esc = U.esc, pill = U.pill;
  var live0 = U.isLive; U.isLive = function (k) { return k === 'inspiration' || live0(k); };
  var PEOPLE = U.OWNERS || ['Tabish', 'Ali', 'Mehak'];
  var TAGS = [['hook', 'Hook'], ['format', 'Format'], ['topic', 'Topic'], ['visual', 'Visual']];
  var I = { data: null, clients: null, busy: false, err: null, tag: 'all', who: 'All', use: null, confirm: null, at: 0, view: 'all', person: null, from: null, favPeople: [] };
  function api(method, path, body) { return U.api(method, path, body); }
  document.addEventListener('uns-fresh', function (e) { if (e.detail.path === '/inspiration') { I.data = (e.detail.data && e.detail.data.items) || []; I.favPeople = (e.detail.data && e.detail.data.fav_people) || []; I.err = null; U.render(); } });
  function load(force) {
    if (I.busy || (!force && I.data && Date.now() - I.at < 4000)) return;
    I.busy = true;
    Promise.all([api('GET', '/inspiration'), I.clients ? Promise.resolve(null) : api('GET', '/clients').catch(function () { return { clients: [] }; })])
      .then(function (r) { I.data = r[0].items || []; I.favPeople = r[0].fav_people || []; if (r[1]) I.clients = (r[1].clients || []).filter(function (c) { return c.stage !== 'ended'; }); I.busy = false; I.at = Date.now(); I.err = null; U.render(); })
      .catch(function (e) { I.busy = false; I.at = Date.now(); I.err = e.message === 'auth' ? null : e.message; U.render(); });
  }
  function day(iso) { if (!iso) return ''; try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function chips(list, cur, act) { return '<div class="tabs" role="group">' + list.map(function (x) { return '<button type="button" data-act="' + act + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (cur === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
  function whoseOpts() {
    return '<option value="">Whose post?</option><optgroup label="Us">' + PEOPLE.map(function (p) { return '<option value="f:' + esc(p) + '">' + esc(p) + '</option>'; }).join('') + '</optgroup>'
      + ((I.clients || []).length ? '<optgroup label="Clients">' + I.clients.map(function (c) { return '<option value="c:' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') + '</optgroup>' : '');
  }
  /* 1.9.22: one post per row. Text on the left, the visual small on the right. Tap the visual (or See it as on LinkedIn)
     to open the post big, in the same LinkedIn card the post editor uses, at the size LinkedIn shows it. */
  var css = document.createElement('style');
  css.textContent = '.ins-list{display:flex;flex-direction:column;gap:12px}'
    + '.ins-row{display:grid;grid-template-columns:minmax(0,1fr) 168px;gap:20px;align-items:start;padding:18px 20px}'
    + '.ins-row.noimg{grid-template-columns:minmax(0,1fr)}'
    + '.ins-hd{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}'
    + '.ins-tx{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:8px 0 0}'
    + '.ins-ctl{display:grid;grid-template-columns:140px minmax(0,1fr);gap:10px;margin-top:12px;align-items:end}.ins-ctl textarea{min-height:44px;resize:vertical}'
    + '.ins-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}'
    + '.ins-th{position:relative;display:block;width:100%;padding:0;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--tint);cursor:zoom-in;min-height:0}'
    + '.ins-th img{display:block;width:100%;height:100%;object-fit:cover}'
    + '.ins-th .ins-b{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.65);color:#fff;border-radius:999px;font-size:12px;font-weight:600;padding:3px 9px;display:flex;gap:5px;align-items:center}'
    + '.ins-th:focus-visible{outline:3px solid var(--brand);outline-offset:2px}'
    + '@media(max-width:640px){.ins-row{grid-template-columns:minmax(0,1fr) 92px;gap:12px;padding:14px}.ins-ctl{grid-template-columns:1fr}}'
    + '.ins-ov{position:fixed;inset:0;z-index:80;background:rgba(10,12,20,.78);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:16px 12px 40px}'
    + '.ins-ovb{max-width:600px;margin:0 auto;display:flex;flex-direction:column;gap:12px}'
    + '.ins-ovt{display:flex;justify-content:space-between;align-items:center;gap:8px;position:sticky;top:0;z-index:2}'
    + '.ins-ovt .tabs{background:rgba(255,255,255,.12);border-color:transparent}.ins-ovt .tabs button{color:#fff}.ins-ovt .tabs button[aria-pressed="true"]{background:#fff;color:#111}'
    + '.ins-x{min-height:44px;border-radius:999px;border:0;background:#fff;color:#111;font-weight:600;padding:0 18px}'
    + '.ins-ovn{color:rgba(255,255,255,.75);font-size:13px;text-align:center}'
    + '.ins-star{flex:none;min-width:44px;min-height:44px;margin:-8px -8px 0 0;border:0;background:none;cursor:pointer;color:var(--mut,#8a8f9c);display:flex;align-items:center;justify-content:center;border-radius:999px}'
    + '.ins-star svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8}.ins-star[aria-pressed="true"]{color:#e8a100}.ins-star[aria-pressed="true"] svg{fill:currentColor}'
    + '.ins-who{border:0;background:none;padding:0;margin:0;font:inherit;font-weight:700;color:var(--brand);cursor:pointer;text-align:left;text-decoration:underline;text-underline-offset:3px;min-height:28px}'
    + '.ins-ppl{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}'
    + '.ins-p{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:14px 16px}'
    + '.ins-chips{display:flex;gap:8px;flex-wrap:wrap}';
  document.head.appendChild(css);
  var N = window.UNSInsp;
  function fileUrl(x, f) { return N.fileUrl(x.id, f.id); }
  function thumb(x) {
    var f = x.files && x.files[0]; if (!f) return '';
    var r = N.thumbRatio(f), n = x.files.length;
    return '<button type="button" class="ins-th" data-act="inspview" data-id="' + esc(x.id) + '" aria-label="' + esc('See the post by ' + (x.author || 'someone') + ' big, as on LinkedIn') + '" style="aspect-ratio:1 / ' + r.toFixed(3) + '">'
      + '<img src="' + fileUrl(x, f) + '" alt="" loading="lazy"><span class="ins-b" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>' + esc(N.badge(n)) + '</span></button>';
  }
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" stroke-linejoin="round"/></svg>';
  function star(act, id, on, label) { return '<button type="button" class="ins-star" data-act="' + act + '" data-id="' + esc(id) + '" aria-pressed="' + !!on + '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' + STAR + '</button>'; }
  function nameBtn(a) { var k = N.personKey(a); return k ? '<button type="button" class="ins-who" data-act="insppers" data-v="' + esc(k) + '" title="' + esc('All saved posts by ' + a) + '">' + esc(a) + '</button>' : '<b>Someone on LinkedIn</b>'; }
  function card(x) {
    var th = thumb(x);
    var h = '<div class="card ins-row' + (th ? '' : ' noimg') + '"><div style="min-width:0">'
      + '<div class="ins-hd"><div>' + nameBtn(x.author) + '<div class="sm mut">Posted ' + esc(day(x.posted_at)) + ' · saved by ' + esc(x.saved_by || '') + '</div></div>'
      + '<div style="display:flex;gap:8px;align-items:flex-start;flex:none">' + (x.used ? pill('Used ' + x.used + (x.used === 1 ? ' time' : ' times'), 'good') : '')
      + star('inspfav', x.id, x.fav, x.fav ? 'Remove the star from this post' : 'Star this post') + '</div></div>'
      + (x.text ? '<div class="ins-tx priv">' + esc(x.text) + '</div>' : '<div class="sm mut" style="margin-top:8px">No text was saved for this one.</div>')
      + '<div class="ins-ctl"><label class="f">Tag<select data-insp-tag="' + esc(x.id) + '"><option value="">No tag</option>' + TAGS.map(function (t) { return '<option value="' + t[0] + '"' + (x.tag === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></label>'
      + '<label class="f">Why we liked it<textarea rows="1" maxlength="500" data-insp-note="' + esc(x.id) + '" placeholder="The hook. Copy the first line format.">' + esc(x.note || '') + '</textarea></label></div>';
    if (I.use === x.id) h += '<div class="ins-act"><select id="insp_whose">' + whoseOpts() + '</select><button type="button" class="btn pri sm" data-act="inspgo" data-id="' + esc(x.id) + '">Start the draft</button><button type="button" class="btn sm" data-act="inspuse" data-id="">Cancel</button></div>';
    else h += '<div class="ins-act"><button type="button" class="btn pri sm" data-act="inspuse" data-id="' + esc(x.id) + '">Use this</button><button type="button" class="btn sm" data-act="inspview" data-id="' + esc(x.id) + '">See it as on LinkedIn</button><a class="btn sm" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">Open on LinkedIn</a>'
      + (I.confirm === x.id ? '<button type="button" class="btn sm" data-act="inspdel" data-id="' + esc(x.id) + '" style="margin-left:auto">Yes, remove it</button>' : '<button type="button" class="btn sm" data-act="inspask" data-id="' + esc(x.id) + '" style="margin-left:auto">Remove</button>') + '</div>';
    return h + '</div>' + th + '</div>';
  }
  /* the big view: built with DOM calls (the feed card never turns text into HTML), on top of the page, closed by Close, Escape or a tap outside */
  var OV = { id: null, size: null, back: null };
  function sizeNow() { return OV.size || N.sizeFor(window.innerWidth); }
  function closeBig() { var o = document.getElementById('ins_ov'); if (o) o.remove(); document.body.style.overflow = ''; OV.id = null; if (OV.back && OV.back.focus) OV.back.focus(); }
  function openBig(id) {
    var x = (I.data || []).filter(function (y) { return y.id === id; })[0]; if (!x || !window.UNSFeed) return;
    var old = document.getElementById('ins_ov'); if (old) old.remove();
    OV.id = id; var size = sizeNow();
    var ov = document.createElement('div'); ov.id = 'ins_ov'; ov.className = 'ins-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Post by ' + (x.author || 'someone') + ', as on LinkedIn');
    var box = document.createElement('div'); box.className = 'ins-ovb';
    var top = document.createElement('div'); top.className = 'ins-ovt';
    var seg = document.createElement('div'); seg.className = 'tabs'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Size');
    [['desktop', 'Computer'], ['phone', 'Phone']].forEach(function (v) { var b = document.createElement('button'); b.type = 'button'; b.textContent = v[1]; b.setAttribute('aria-pressed', String(size === v[0])); b.onclick = function () { OV.size = v[0]; openBig(id); }; seg.appendChild(b); });
    var x0 = document.createElement('button'); x0.type = 'button'; x0.className = 'ins-x'; x0.textContent = 'Close'; x0.onclick = closeBig;
    top.appendChild(seg); top.appendChild(x0); box.appendChild(top);
    var files = N.feedFiles(x.files);
    box.appendChild(window.UNSFeed.card({ name: x.author || 'Someone on LinkedIn', sub: 'Posted ' + day(x.posted_at), body: x.text || '', files: files, urlOf: function (f) { return fileUrl(x, f); }, size: size }));
    var n = document.createElement('div'); n.className = 'ins-ovn'; n.textContent = size === 'desktop' ? 'As it shows in the LinkedIn feed on a computer (555 pixels wide).' : 'As it shows in the LinkedIn app on a phone.'; box.appendChild(n);
    ov.appendChild(box);
    ov.addEventListener('click', function (e) { if (e.target === ov) closeBig(); });
    document.body.appendChild(ov); document.body.style.overflow = 'hidden'; x0.focus();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.getElementById('ins_ov')) closeBig(); });
  var VIEWS = [['all', 'All posts'], ['fav', 'Favorites'], ['people', 'People']];
  function filters() { return '<div class="row" style="gap:10px;flex-wrap:wrap">' + chips([['all', 'All']].concat(TAGS).concat([['none', 'No tag']]), I.tag, 'insptag') + chips([['All', 'Everyone']].concat(PEOPLE.map(function (p) { return [p, p]; })), I.who, 'inspwho') + '</div>'; }
  function list(xs, empty) { return xs.length ? '<div class="ins-list">' + xs.map(card).join('') + '</div>' : '<div class="card empty">' + empty + '</div>'; }
  function copyBtn(xs, label) { var n = N.copyText(xs) ? xs.filter(function (x) { return (x.text || '').trim(); }).length : 0; return n ? '<button type="button" class="btn sm" data-act="inspcopy">' + esc(label + ' (' + n + ')') + '</button>' : ''; }
  function shown() { return N.show(I.data, { view: I.view === 'people' && !I.person ? 'all' : I.view, person: I.person, tag: I.tag, who: I.who }); }
  function dlBtn(key, label) { return '<button type="button" class="btn sm" data-act="inspdl" data-v="' + esc(key) + '">' + esc(label) + '</button>'; }
  function download(name, xs) {
    var u = URL.createObjectURL(new Blob([N.downloadText(name, xs)], { type: 'text/plain;charset=utf-8' })), a = document.createElement('a');
    a.href = u; a.download = N.fileName(name); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function personCard(p) {
    return '<div class="card ins-p"><div style="min-width:0"><button type="button" class="ins-who priv" data-act="insppers" data-v="' + esc(p.key) + '">' + esc(p.name) + '</button>'
      + '<div class="sm mut">' + p.count + (p.count === 1 ? ' saved post' : ' saved posts') + (p.last ? ' · last ' + esc(day(p.last)) : '') + '</div>' + (p.fav ? '<div class="ins-act">' + dlBtn(p.key, 'Download all') + '</div>' : '') + '</div>'
      + star('inspfavp', p.key, p.fav, (p.fav ? 'Remove ' : 'Add ') + p.name + (p.fav ? ' from people we like' : ' to people we like')) + '</div>';
  }
  function personPage(people) {
    var p = people.filter(function (y) { return y.key === I.person; })[0];
    var back = '<div><button type="button" class="btn sm" data-act="inspback">All people</button></div>';
    if (!p) return back + '<div class="card empty">No saved posts from this person any more.</div>';
    var xs = shown();
    return back + '<div class="card ins-p"><div style="min-width:0"><h2 class="priv" style="margin:0">' + esc(p.name) + '</h2><div class="sm mut">' + p.count + (p.count === 1 ? ' saved post' : ' saved posts') + '</div>'
      + '<div class="ins-act">' + copyBtn(xs, 'Copy all') + (xs.length ? dlBtn(p.key, 'Download all (' + xs.length + ')') : '') + '<a class="btn sm" href="' + esc(N.profileHref(p)) + '" target="_blank" rel="noopener noreferrer">' + (p.url ? 'Open their LinkedIn' : 'Find on LinkedIn') + '</a></div></div>'
      + star('inspfavp', p.key, p.fav, p.fav ? 'Remove from people we like' : 'Add to people we like') + '</div>'
      + filters() + list(xs, 'Nothing here with these filters.');
  }
  U.screens.inspiration = function () {
    load(false);
    var h = '<div class="stack"><div class="head"><div><h1>Inspiration</h1><div class="sub">Posts we liked on LinkedIn. In Chrome, press Inspiration under any post, or Save all to Inspiration on someone\'s profile page. Star the best ones. Clients never see this.</div></div></div>';
    if (I.err) return h + '<div class="banner warn">Could not load Inspiration. ' + esc(I.err) + '</div></div>';
    if (!I.data) return h + '<div class="sk" style="height:240px"></div></div>';
    if (!I.data.length) return h + '<div class="card empty">Nothing saved yet. In Chrome on LinkedIn, press Inspiration under a post you like. Get the button in My account, Save to UNS button.</div></div>';
    h += '<div class="row">' + chips(VIEWS, I.view, 'inspview_tab') + '</div>';
    var people = N.people(I.data, I.favPeople);
    if (I.view === 'people') {
      if (I.person) return h + personPage(people) + '</div>';
      return h + (people.length ? '<div class="ins-ppl">' + people.map(personCard).join('') + '</div>' : '<div class="card empty">No names on the saved posts yet.</div>') + '</div>';
    }
    var xs = shown();
    if (I.view === 'fav') {
      var fp = people.filter(function (p) { return p.fav; });
      h += '<h2 style="margin:0">People we like</h2>' + (fp.length ? '<div class="ins-ppl">' + fp.map(personCard).join('') + '</div>' : '<div class="card empty">No one yet. Open People and press the star next to a name.</div>')
        + '<div class="ins-hd"><h2 style="margin:0">Starred posts</h2>' + copyBtn(xs, 'Copy all') + '</div>';
      return h + filters() + list(xs, I.data.some(function (x) { return x.fav; }) ? 'Nothing here with these filters.' : 'No starred posts yet. Press the star on any post.') + '</div>';
    }
    return h + filters() + list(xs, 'Nothing here with these filters.') + '</div>';
  };
  var A = U.acts;
  A.inspview_tab = function (el) { I.view = el.getAttribute('data-v'); I.person = null; U.render(); };
  /* a person's page is its own history step, so the phone's back gesture returns to where you were */
  A.insppers = function (el) {
    var k = el.getAttribute('data-v'), from = I.view;
    I.view = 'people'; I.person = k; I.from = from;
    try { history.pushState({ r: 'inspiration', insp: k, from: from }, '', '#inspiration'); } catch (e) { }
    U.render(); window.scrollTo(0, 0);
  };
  A.inspback = function () {
    if (history.state && history.state.insp) { history.back(); return; }
    I.person = null; U.render();
  };
  window.addEventListener('popstate', function (e) {
    var st = e.state || {}, k = st.r === 'inspiration' && st.insp ? st.insp : null;
    if (k === I.person) return;
    if (k) { I.view = 'people'; } else if (I.from) { I.view = I.from; }
    I.from = k ? st.from : null; I.person = k; U.render();
  });
  A.inspcopy = function (el) { U.copy(N.copyText(shown()), el); };
  /* on a person's page it takes what is on screen (the filters count); from a card it takes everything by them */
  A.inspdl = function (el) {
    var k = el.getAttribute('data-v'), p = N.people(I.data, I.favPeople).filter(function (y) { return y.key === k; })[0]; if (!p) return;
    var xs = I.view === 'people' && I.person === k ? shown() : N.show(I.data, { view: 'people', person: k });
    download(p.name, xs); U.toast('Downloaded ' + xs.length + (xs.length === 1 ? ' post.' : ' posts.'));
  };
  A.inspfav = function (el) {
    var id = el.getAttribute('data-id'), x = (I.data || []).filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var on = !x.fav; x.fav = on; U.render();
    api('PATCH', '/inspiration/' + encodeURIComponent(id), { fav: on }).catch(function (e) { x.fav = !on; U.toast('<b>Not saved.</b> ' + esc(e.message)); U.render(); });
  };
  A.inspfavp = function (el) {
    var k = el.getAttribute('data-id'), p = N.people(I.data, I.favPeople).filter(function (y) { return y.key === k; })[0]; if (!p) return;
    var on = !p.fav, before = I.favPeople.slice();
    I.favPeople = before.filter(function (y) { return y !== k; }).concat(on ? [k] : []); U.render();
    api('POST', '/inspiration/people', { name: p.name, fav: on }).catch(function (e) { I.favPeople = before; U.toast('<b>Not saved.</b> ' + esc(e.message)); U.render(); });
  };
  A.insptag = function (el) { I.tag = el.getAttribute('data-v'); U.render(); };
  A.inspwho = function (el) { I.who = el.getAttribute('data-v'); U.render(); };
  A.inspview = function (el) { OV.back = el; OV.size = null; openBig(el.getAttribute('data-id')); };
  A.inspuse = function (el) { I.use = el.getAttribute('data-id') || null; U.render(); };
  A.inspask = function (el) { I.confirm = el.getAttribute('data-id'); U.render(); };
  A.inspdel = function (el) {
    var id = el.getAttribute('data-id');
    api('DELETE', '/inspiration/' + encodeURIComponent(id)).then(function () { I.confirm = null; I.data = I.data.filter(function (x) { return x.id !== id; }); I.at = 0; U.toast('Removed.'); U.render(); })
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
