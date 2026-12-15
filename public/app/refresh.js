/* The Refresh button (1.9.40). Loads before the app on purpose: if the app ever fails to start, this still works.
   It reloads the page with fresh files: it forgets the saved copy of the app (the service worker and its caches) and reloads.
   It never signs anyone out and never touches saved logins. If a form on the page is half filled, it asks first. */
(function () {
  if (window.UNSRefresh) return;
  var busy = false;
  function hasDraft() {
    var fields = document.querySelectorAll('main textarea, main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])');
    for (var i = 0; i < fields.length; i++) {
      var v = String(fields[i].value || '').trim();
      if (v && fields[i].value !== fields[i].defaultValue) return true;
    }
    return false;
  }
  function clean() {
    var sw = (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }) : Promise.resolve();
    var ch = (typeof caches !== 'undefined' && caches.keys) ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : Promise.resolve();
    return Promise.all([sw.catch(function () {}), ch.catch(function () {})]);
  }
  /* ask: a function that returns true to go on. Resolves true if it reloaded. */
  function run(ask) {
    if (busy) return Promise.resolve(false);
    if (hasDraft() && !ask('You have typed something on this page that is not saved. Refresh anyway?')) return Promise.resolve(false);
    busy = true;
    return clean().then(function () { window.location.reload(); return true; });
  }
  window.UNSRefresh = { hasDraft: hasDraft, run: run };
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-act="refreshapp"]') : null;
    if (!el) return;
    e.preventDefault();
    el.classList.add('spin');
    run(function (m) { return window.confirm(m); }).then(function (went) { if (!went) el.classList.remove('spin'); });
  });
})();
