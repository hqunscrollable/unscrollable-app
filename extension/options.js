/* Save to UNS settings (1.9.10): the button key and the app address, kept in this Chrome only. */
var $ = function (id) { return document.getElementById(id); };
function msg(t, k) { var m = $('msg'); m.textContent = t; m.className = k || ''; }
function okBase(b) { return b === 'https://unscrollable.studio' || /^http:\/\/localhost(:\d{1,5})?$/.test(b); }
chrome.storage.local.get(['base', 'key']).then(function (s) { $('key').value = s.key || ''; $('base').value = s.base || 'https://unscrollable.studio'; });
$('save').addEventListener('click', function () {
  var key = $('key').value.trim(), base = ($('base').value.trim() || 'https://unscrollable.studio').replace(/\/+$/, '');
  if (!/^uk_[0-9a-f]{64}$/.test(key)) { msg('That does not look like a button key. Copy it again from My account.', 'bad'); return; }
  if (!okBase(base)) { msg('The app address must be https://unscrollable.studio.', 'bad'); return; }
  chrome.storage.local.set({ key: key, base: base }).then(function () { msg('Saved. Open LinkedIn and look for Save to UNS on a post.', 'good'); });
});
$('test').addEventListener('click', function () {
  chrome.storage.local.get(['base', 'key']).then(function (s) {
    var base = (s.base || 'https://unscrollable.studio').replace(/\/+$/, '');
    if (!s.key) { msg('Paste your key and press Save first.', 'bad'); return; }
    fetch(base + '/app/api/save/whose', { headers: { authorization: 'Bearer ' + s.key }, credentials: 'omit' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'The app said no.'); return j; }); })
      .then(function (j) { msg('Works. Saving as ' + j.me + '.', 'good'); })
      .catch(function (e) { msg(e.message || 'Could not reach the app.', 'bad'); });
  });
});
