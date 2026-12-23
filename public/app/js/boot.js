// Loads the session and data first, then the app scripts, then starts.
// 1.9.32: scripts download at once (async off keeps their order), saved data is used on a slow line and
// refreshed in the background, and a start that takes too long shows a message with Try again.
(function () {
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.UNS_INSTALL = e; });
  /* 1.9.34: the first download is only what the first screen needs. These 11 files load first and start the app. */
  var SCRIPTS = ['version.js', 'creator.js', 'core.js', 'feel.js', 'screens_a.js', 'screens_b.js', 'screens_c.js', 'accountview.js', 'live.js', 'mobile.js', 'phone.js'];
  /* The rest load right after the app is on screen, in their old order. Until they arrive these screens show a loading card.
     version.js is a few bytes: the version number, so the app knows its own version without the 22 KB release notes. */
  var LATER = ['api.js', 'outbox.js', 'screens_d.js', 'releases.js', 'build.js', 'intake.js', 'clients.js', 'contracts.js', 'calview.js', 'calendar.js', 'feed.js', 'fmt.js', 'mention.js', 'clip.js', 'editorview.js', 'delivery.js', 'insview.js', 'inspire.js', 'pillars.js', 'anview.js', 'analytics.js', 'busyview.js', 'billing.js'];
  var LAZY_ROUTES = ['clients', 'contracts', 'posts', 'inbox', 'templates', 'audits', 'testimonials', 'stats', 'analytics', 'intake', 'calendar', 'build', 'inspiration', 'pillars', 'whatsnew', 'onboarding', 'ndas', 'billing'];
  var LIVE_LATER = ['clients', 'contracts', 'posts', 'inbox', 'templates', 'audits', 'testimonials', 'stats', 'analytics', 'intake', 'calendar', 'inspiration', 'pillars', 'billing'];   /* these become real screens once their files arrive, so the menu must not say Demo meanwhile */
  var LAZY = window.UNS_LAZY = { pending: true, failed: false, routes: LAZY_ROUTES };
  function fail() { location.replace('/app/login.html'); }
  var started = false, slow = false, WAIT = window.UNS_BOOT_WAIT || 8000;
  var dog = setTimeout(function () {
    if (started) return;
    var m = document.getElementById('main'); if (!m) return;
    m.innerHTML = '<div class="banner warn">Still loading on a slow connection. You are still signed in.</div><p><button type="button" class="btn" id="retry">Try again</button></p>';
    var b = document.getElementById('retry'); if (b) b.onclick = function () { location.reload(); };
  }, WAIT);
  function get(path) {
    var early = window.UNS_EARLY && window.UNS_EARLY[path]; if (early) delete window.UNS_EARLY[path];
    return (early || fetch(path, { credentials: 'same-origin' })).then(function (r) {
      if (r.status === 401) { fail(); throw new Error('auth'); }
      if (r.status === 403) throw new Error('noaccess');
      if (!r.ok) throw new Error(String(r.status));
      if (r.headers && r.headers.get && r.headers.get('x-uns-saved') === '1') slow = true;
      return r.json();
    });
  }
  /* every script of a list is asked for at once; async = false makes the browser still run them in this order */
  function loadList(list) {
    return new Promise(function (resolve, reject) {
      if (!list.length) return resolve();
      var left = list.length, bad = null;
      list.forEach(function (name) {
        var s = document.createElement('script');
        s.async = false; s.src = '/app/js/' + name;
        s.onload = function () { if (--left === 0) bad ? reject(bad) : resolve(); };
        s.onerror = function () { bad = bad || new Error('script ' + name); if (--left === 0) reject(bad); };
        document.body.appendChild(s);
      });
    });
  }
  function loadAll() { return loadList(SCRIPTS); }
  /* the second batch: after the app is on screen. Failure means a screen would stay empty, so say so with Try again. */
  function loadLater() {
    var U = window.U, il = U && U.isLive;
    if (il) U.isLive = function (k) { return (LAZY.pending && LIVE_LATER.indexOf(k) >= 0) ? true : il(k); };
    if (U && U.acts) U.acts.lazyretry = function () { location.reload(); };
    return loadList(LATER).then(function () {
      LAZY.pending = false; LAZY.failed = false;
      if (U && U.render) U.render();
      /* tell the service worker to keep these files too, for offline */
      try { if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(function (reg) { if (reg && reg.active) reg.active.postMessage('warm'); }, function () {}); } catch (x) {}
    }, function () {
      LAZY.failed = true;
      if (U && U.render) U.render();
    });
  }
  /* 1.9.13: who it is first, so a client goes to her own space instead of the founders app */
  get('/app/api/me').then(function (me) {
    window.UNS_ME = me;
    if (me && me.role === 'client') { location.replace('/app/c/'); throw new Error('auth'); }
    return get('/app/api/data');
  }).then(function (data) {
    window.UNS_DATA = data;
    return loadAll();
  }).then(function () {
    started = true; clearTimeout(dog);
    window.U.start();
    loadLater();
    if (slow) {
      /* saved data on screen: say so, then fetch fresh data and redraw when it comes */
      window.UNS_SLOW = 'Slow connection, showing saved data. It updates by itself.';
      var m = document.getElementById('main'), bar = '<div class="banner warn slow-note" role="status">' + window.UNS_SLOW + '</div>';
      if (m && m.insertAdjacentHTML) m.insertAdjacentHTML('afterbegin', bar); else if (m) m.innerHTML = bar + (m.innerHTML || '');
      if (window.U.reloadLive) window.U.reloadLive(true).then(function () { window.UNS_SLOW = ''; var n = document.querySelector && document.querySelector('.slow-note'); if (n && n.parentNode) n.parentNode.removeChild(n); }, function () {});
    }
    if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(function () {}); } catch (x) {} }
  }).catch(function (e) {
    started = true; clearTimeout(dog);
    if (e && e.message === 'auth') return;
    if (e instanceof TypeError || !navigator.onLine) { document.getElementById('main').innerHTML = '<div class="banner warn">No connection right now, so the app cannot load. You are still signed in.</div><p><button type="button" class="btn" id="retry">Try again</button></p>'; document.getElementById('retry').onclick = function () { location.reload(); }; return; }
    if (e && e.message === 'noaccess' && window.UNS_ME && window.UNS_ME.role === 'client') { location.replace('/app/c/'); return; }   /* 1.9.13: a client's home is her space */
    if (e && e.message === 'noaccess') { document.getElementById('main').innerHTML = '<div class="banner">You are signed in, but this account has no screens in the app yet. Tabish will tell you when your access is ready.</div><p><button type="button" class="btn" data-act="signout" id="so">Sign out</button></p>'; document.getElementById('so').onclick = function () { fetch('/app/api/logout', { method: 'POST', credentials: 'same-origin', headers: { 'x-uns': '1' } }).then(function () { location.replace('/app/login.html'); }); }; return; }
    document.getElementById('main').innerHTML = '<div class="banner warn">The app could not start. Reload the page. If it keeps happening, tell Tabish.</div>';
  });
})();
