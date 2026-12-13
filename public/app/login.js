(function () {
  // Nobody is signed in on this page, so nothing private may stay on the phone: the saved data goes (a shared phone, a failed sign-out).
  try { if (window.caches) caches.delete('uns-data'); } catch (e) { /* no cache support */ }
  try { localStorage.removeItem('uns-outbox'); localStorage.removeItem('uns-outbox-failed'); } catch (e) { /* no storage */ }   /* edits left by the last person never go to the next */
  var f = document.getElementById('f'), err = document.getElementById('err'), go = document.getElementById('go');
  f.addEventListener('submit', function (e) {
    e.preventDefault(); err.textContent = ''; go.disabled = true;
    fetch('/app/api/login', {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' },
      body: JSON.stringify({ login_id: document.getElementById('id').value, password: document.getElementById('pw').value, code: document.getElementById('code').value, remember: document.getElementById('rem').checked })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) { if (x.ok) { location.replace('/app/'); } else { err.textContent = x.j.error || 'Could not sign in.'; go.disabled = false; } })
      .catch(function () { err.textContent = 'No connection. Try again.'; go.disabled = false; });
  });
  // Back button or swipe can bring this page back from memory while already signed in. Check, then skip it.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    fetch('/app/api/me', { credentials: 'same-origin' }).then(function (r) { if (r.ok) location.replace('/app/'); }).catch(function () {});
  });

  /* Sign in with LinkedIn (1.9.3). An extra door: the password and two-factor stay.
     The server sends LinkedIn's answer back here as #li=<word>. Only these fixed messages are ever shown. */
  var LI_MSG = {
    nolink: 'This LinkedIn is not linked to an account here. Sign in with your password, then link it in My account.',
    expired: 'That LinkedIn sign-in ran out or was already used. Press Sign in with LinkedIn again.',
    cancel: 'LinkedIn sign-in was cancelled.',
    failed: 'LinkedIn did not answer as expected. Try again, or sign in with your password.',
    locked: 'Too many tries. Wait and try again.',
    reset: 'Your password has to be set first. Open the setup link Tabish sent you, or ask him for a new one.'
  };
  var li = document.getElementById('li'), f2 = document.getElementById('f2');
  li.addEventListener('click', function () {
    err.textContent = ''; li.disabled = true;
    fetch('/app/api/linkedin/signin', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: '{}' })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (x.ok && x.j.url && /^https:\/\/www\.linkedin\.com\/|^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(x.j.url)) { location.href = x.j.url; return; }
        err.textContent = (x.j && x.j.error) || 'Could not start LinkedIn sign-in.'; li.disabled = false;
      })
      .catch(function () { err.textContent = 'No connection. Try again.'; li.disabled = false; });
  });
  var m = /^#li=(\w+)$/.exec(location.hash || '');
  if (m) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* old browser */ }
    if (m[1] === 'code') { f.hidden = true; f2.hidden = false; document.getElementById('code2').focus(); }
    else if (LI_MSG[m[1]]) err.textContent = LI_MSG[m[1]];
  }
  var err2 = document.getElementById('err2'), go2 = document.getElementById('go2');
  f2.addEventListener('submit', function (e) {
    e.preventDefault(); err2.textContent = ''; go2.disabled = true;
    fetch('/app/api/linkedin/2fa', {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' },
      body: JSON.stringify({ code: document.getElementById('code2').value, remember: document.getElementById('rem2').checked })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) { if (x.ok) { location.replace('/app/'); } else { err2.textContent = x.j.error || 'Could not sign in.'; go2.disabled = false; } })
      .catch(function () { err2.textContent = 'No connection. Try again.'; go2.disabled = false; });
  });
  /* Sign in with Google (1.9.15). Founders and team. The server sends the answer back here as #g=<word>; only these fixed messages are ever shown. */
  var G_MSG = {
    nolink: 'This Google account is not set up here. Ask Tabish to add your email, or sign in with your password or private link.',
    expired: 'That Google sign-in ran out or was already used. Press Continue with Google again.',
    cancel: 'Google sign-in was cancelled.',
    failed: 'Google did not answer as expected. Try again, or sign in with your password.',
    locked: 'Too many tries. Wait and try again.'
  };
  var gg = document.getElementById('gg');
  gg.addEventListener('click', function () {
    err.textContent = ''; gg.disabled = true;
    fetch('/app/api/google/signin', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: '{}' })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (x.ok && x.j.url && /^https:\/\/accounts\.google\.com\/|^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(x.j.url)) { location.href = x.j.url; return; }
        err.textContent = (x.j && x.j.error) || 'Could not start Google sign-in.'; gg.disabled = false;
      })
      .catch(function () { err.textContent = 'No connection. Try again.'; gg.disabled = false; });
  });
  var gm = /^#g=(\w+)$/.exec(location.hash || '');
  if (gm) {
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* old browser */ }
    if (G_MSG[gm[1]]) err.textContent = G_MSG[gm[1]];
  }
})();
