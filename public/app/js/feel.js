/* 1.9.32: how the app feels. A short buzz on every tap, a double buzz when something worked,
   and a clear pop-up (U.done) when a post is saved, scheduled or posted. Problems (U.oops) stay until closed.
   Vibration works on Android phones; iPhones do not let web apps vibrate, so there it is silent.
   Turned off with localStorage 'uns-haptic' = 'off'. Words are always set as text, never as HTML. */
(function () {
  var KEY = 'uns-haptic', MAX = 3, PATTERNS = { tap: 10, ok: [12, 60, 12], err: [30, 40, 30] };
  function supported() { return typeof navigator !== 'undefined' && !!navigator && typeof navigator.vibrate === 'function'; }
  function enabled() { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } }
  function setEnabled(on) { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* private mode */ } }
  function pattern(kind) { return PATTERNS[kind] || PATTERNS.tap; }
  function buzz(kind) { if (!supported() || !enabled()) return; try { navigator.vibrate(pattern(kind)); } catch (e) { /* ignored */ } }
  function tappable(t) {
    var el = t && t.closest ? t.closest('button, [data-act], a.btn, [role="button"]') : null;
    return !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true';
  }
  /* a link in a pop-up may only go to LinkedIn or stay inside the app */
  function safeLink(u) {
    var s = String(u || '');
    if (/^\/app\/[\w\-./?=&#%]*$/.test(s)) return s;
    if (/^https:\/\/(www\.)?linkedin\.com\/[^\s"'<>]*$/.test(s)) return s;
    return '';
  }
  function holder() {
    var h = document.getElementById('pops');
    if (!h) { h = document.createElement('div'); h.setAttribute('id', 'pops'); h.className = 'pops'; document.body.appendChild(h); }
    return h;
  }
  function close(p) { if (p && p.parentNode) p.parentNode.removeChild(p); }
  function pop(text, o) {
    o = o || {}; var kind = o.kind === 'err' ? 'err' : 'ok', h = holder();
    while (h.children.length >= MAX) close(h.children[0]);
    var p = document.createElement('div'); p.className = 'pop ' + kind; p.setAttribute('role', kind === 'err' ? 'alert' : 'status');
    var mark = document.createElement('span'); mark.className = 'pop-i'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = kind === 'err' ? '!' : '✓';
    var words = document.createElement('span'); words.className = 'pop-t'; words.textContent = String(text == null ? '' : text);
    p.appendChild(mark); p.appendChild(words);
    var href = safeLink(o.link);
    if (href) {
      var a = document.createElement('a'); a.className = 'pop-a'; a.setAttribute('href', href);
      if (href.indexOf('https://') === 0) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
      a.textContent = String(o.label || 'Open'); p.appendChild(a);
    }
    var x = document.createElement('button'); x.className = 'pop-x'; x.setAttribute('type', 'button'); x.setAttribute('aria-label', 'Close'); x.textContent = '×';
    x.addEventListener('click', function () { close(p); }); p.appendChild(x);
    h.appendChild(p);
    buzz(kind);
    if (kind === 'ok') setTimeout(function () { close(p); }, o.ms || 4000);
    return p;
  }
  document.addEventListener('click', function (e) { if (tappable(e.target)) buzz('tap'); }, true);
  /* a Vibration on/off switch under the theme switch, only on phones that can vibrate */
  function addSwitch() {
    var seg = document.getElementById && document.getElementById('seg-theme');
    if (!seg || !supported() || document.getElementById('vibsw') || !seg.parentNode || !seg.parentNode.insertBefore) return;
    var b = document.createElement('button'); b.setAttribute('type', 'button'); b.setAttribute('id', 'vibsw'); b.className = 'btn sm vibsw';
    var draw = function () { b.setAttribute('aria-pressed', String(enabled())); b.textContent = 'Vibration ' + (enabled() ? 'on' : 'off'); };
    b.addEventListener('click', function () { setEnabled(!enabled()); draw(); });
    draw(); seg.parentNode.insertBefore(b, seg.nextSibling);
  }
  addSwitch();
  window.UNSFeel = { supported: supported, enabled: enabled, setEnabled: setEnabled, pattern: pattern, buzz: buzz, tappable: tappable, safeLink: safeLink, pop: pop };
  if (window.U) {
    window.U.done = function (text, o) { return pop(text, Object.assign({}, o || {}, { kind: 'ok' })); };
    window.U.oops = function (text, o) { return pop(text, Object.assign({}, o || {}, { kind: 'err' })); };
  }
})();
