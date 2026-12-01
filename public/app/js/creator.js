/* Creator mode (1.9.1). Blurs private data so the app can be filmed or screenshotted for content.
   Screen titles, menus, buttons, column heads, labels and status pills stay readable; names, written text, links, photos,
   numbers and form values are blurred. Unknown text is blurred by default. Remembered per device (localStorage uns_creator).
   This is a filming aid, not a security control: the data is still in the page. */
(function () {
  var W = window;
  var RECORD = ['item', 'mn', 'pitem', 'drow', 'bc', 'srow', 'uf-card', 'priv', 'cl-say', 'reply-note', 'cm', 'sel', 'q'];
  var KEEP = ['pill', 'tk-chip', 'kind', 'eyebrow', 'seg', 'tabs', 'psteps', 'pchip', 'sub', 'empty', 'hint', 'fl', 'steps', 'cm-badge', 'ft', 'pmorelist', 'pgh', 'pb-focus', 'dv-sep', 'an-kl', 'an-why'];   // 1.9.13.1: the phone More menu is not private
  var KEEP_IN_RECORD = ['pill', 'tk-chip', 'kind'];
  var KEEP_BTN = ['btn', 'pchip', 'nm-t', 'sout', 'lnk', 'back', 'pri', 'pb-tile', 'an-pill'];
  var has = function (n, list) { for (var i = 0; i < list.length; i++) if (n.cls.indexOf(list[i]) >= 0) return true; return false; };
  var isRecord = function (n) { return n.tag === 'td' || has(n, RECORD); };
  function isKeep(n, i) {
    if (/^h[1-4]$/.test(n.tag) || n.tag === 'th') return true;
    if (n.tag === 'label') return i === 0;
    if (n.tag === 'button') return !isRecord(n) && has(n, KEEP_BTN);   // other buttons (calendar entries, record rows) can show data
    return has(n, KEEP);
  }
  /* a bold title at the top of a card, like a board column name: <div class="card"><div class="row"><b>Guide sent</b> */
  var cardTitle = function (chain, i) { var n = chain[i]; return (n.tag === 'b' || n.tag === 'strong') && chain[i + 1] && chain[i + 1].cls.indexOf('row') >= 0 && chain[i + 2] && chain[i + 2].cls.indexOf('card') >= 0; };
  /* chain: the text's parent first, then outward. Returns 'keep' (readable, numbers still blurred) or 'blur'. */
  function decide(chain) {
    for (var i = 0; i < chain.length; i++) {
      var n = chain[i];
      if (isRecord(n)) return 'blur';
      if (isKeep(n, i) || cardTitle(chain, i)) {
        for (var j = i + 1; j < chain.length; j++) if (isRecord(chain[j])) return n.tag === 'button' || n.tag === 'label' || has(n, KEEP_IN_RECORD) ? 'keep' : 'blur';
        return 'keep';
      }
    }
    return 'blur';
  }
  function splitDigits(s) {
    var out = [], re = /\d(?:[\d,.:]*\d)?%?/g, at = 0, m;
    while ((m = re.exec(s))) { if (m.index > at) out.push(['t', s.slice(at, m.index)]); out.push(['d', m[0]]); at = m.index + m[0].length; }
    if (at < s.length || !out.length) out.push(['t', s.slice(at)]);
    return out;
  }
  W.UNSCreatorRules = { decide: decide, splitDigits: splitDigits };
  if (!W.document || !W.document.documentElement) return;

  var D = document, html = D.documentElement, KEY = 'uns_creator';
  var ROOTS = ['#main', '#sheet', '#toasts', '#nav'];
  function on() { return html.classList.contains('creator'); }
  function chainOf(el, root) {
    var c = [];
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) { c.push({ tag: n.tagName.toLowerCase(), cls: Array.prototype.slice.call(n.classList) }); if (n === root) break; }
    return c;
  }
  function span(cls, text) { var s = D.createElement('span'); s.className = cls; s.textContent = text; return s; }
  function doText(t, root, numbersOnly) {
    var p = t.parentElement;
    if (!p || !t.nodeValue || !t.nodeValue.trim()) return;
    if (p.closest('.cm-b,.cm-d,script,style,textarea,option')) return;
    var how = numbersOnly ? 'keep' : decide(chainOf(p, root));
    if (how === 'blur') { p.replaceChild(span('cm-b', t.nodeValue), t); return; }
    var parts = splitDigits(t.nodeValue);
    if (parts.length === 1 && parts[0][0] === 't') return;
    var f = D.createDocumentFragment();
    parts.forEach(function (x) { f.appendChild(x[0] === 'd' ? span('cm-d', x[1]) : D.createTextNode(x[1])); });
    p.replaceChild(f, t);
  }
  function hideTitles(el) {
    var list = el.querySelectorAll ? el.querySelectorAll('[title]') : [];
    if (el.hasAttribute && el.hasAttribute('title')) list = [el].concat(Array.prototype.slice.call(list));
    Array.prototype.forEach.call(list, function (x) { x.setAttribute('data-cm-title', x.getAttribute('title')); x.removeAttribute('title'); });
  }
  function doNode(n, root, numbersOnly) {
    if (n.nodeType === 3) return doText(n, root, numbersOnly);
    if (n.nodeType !== 1) return;
    hideTitles(n);
    var w = D.createTreeWalker(n, NodeFilter.SHOW_TEXT), list = [], t;
    while ((t = w.nextNode())) list.push(t);
    list.forEach(function (x) { doText(x, root, numbersOnly); });
  }
  var obs = new MutationObserver(function (recs) {
    if (!on()) return;
    recs.forEach(function (r) {
      var root = r.target.nodeType === 1 ? r.target.closest(ROOTS.join(',')) : r.target.parentElement && r.target.parentElement.closest(ROOTS.join(','));
      if (!root) return;
      var nums = root.id === 'nav';
      if (r.type === 'characterData') doText(r.target, root, nums);
      else Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.isConnected) doNode(n, root, nums); });
    });
    obs.takeRecords();   // our own changes need no second pass
  });
  function roots() { return ROOTS.map(function (s) { return D.querySelector(s); }).filter(Boolean); }
  function watch() { roots().forEach(function (r) { obs.observe(r, { childList: true, subtree: true, characterData: true }); }); }
  function all() { roots().forEach(function (r) { doNode(r, r, r.id === 'nav'); }); obs.takeRecords(); }
  function set(v) {
    try { if (v) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) { /* private mode: this visit only */ }
    html.classList.toggle('creator', !!v);
    if (v) all();
    else Array.prototype.forEach.call(D.querySelectorAll('[data-cm-title]'), function (x) { x.setAttribute('title', x.getAttribute('data-cm-title')); x.removeAttribute('data-cm-title'); });
    paint();
  }
  /* the switch, under Appearance, and a badge in the top bar */
  var seg;
  function paint() { if (seg) Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-v') === '1') === on())); }); }
  function ui() {
    var foot = D.querySelector('.sfoot');
    if (foot && !D.getElementById('seg-creator')) {
      var box = D.createElement('div'), fl = D.createElement('div');
      fl.className = 'fl'; fl.textContent = 'Creator mode';
      seg = D.createElement('div'); seg.className = 'seg'; seg.id = 'seg-creator'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Creator mode: blur private data for filming');
      [['0', 'Off'], ['1', 'Blur data']].forEach(function (x) { var b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-v', x[0]); b.textContent = x[1]; b.addEventListener('click', function () { set(x[0] === '1'); }); seg.appendChild(b); });
      box.appendChild(fl); box.appendChild(seg);
      var out = foot.querySelector('.sout'); foot.insertBefore(box, out || null);
    }
    var grp = D.querySelector('.proto .grp');
    if (grp && !D.querySelector('.cm-badge')) { var bd = span('cm-badge', 'Creator mode'); bd.setAttribute('role', 'status'); grp.appendChild(bd); }
    paint();
  }
  W.UNSCreator = { on: on, set: set };   /* 1.9.13.1: the phone's More list switches it too */
  watch();
  if (on()) all();
  ui();
  html.classList.add('cm-ready');
})();
