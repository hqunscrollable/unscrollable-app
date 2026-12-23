/* 1.9.49: My account in tabs, and the plain steps for the Save to UNS button from the Chrome Web Store. Pure rules, no page needed. */
(function () {
  var STORE_URL = 'https://chromewebstore.google.com/detail/hkecilapbfgbjpbjdgoaamdjbmjpjnni';
  var TABS = [{ k: 'profile', label: 'Profile' }, { k: 'security', label: 'Security' }, { k: 'linkedin', label: 'LinkedIn' }, { k: 'save', label: 'Save to UNS' }];
  function tabsFor() { return TABS.map(function (t) { return { k: t.k, label: t.label }; }); }
  function tabOk(k) { var ok = 'profile'; if (typeof k === 'string') TABS.forEach(function (t) { if (t.k === k) ok = k; }); return ok; }
  /* the key that lets the button save here is for founders only, so anyone else is told to ask */
  function canMakeKey(me) { return !!me && me.role === 'founder'; }
  /* the three steps of the button, in the order a person does them */
  function saveSteps(me) {
    return [
      { title: 'Add it from the Chrome Web Store', text: 'Press the button below to open the Save to UNS page on the Chrome Web Store, then press Add to Chrome.' },
      { title: 'Make your key', text: (canMakeKey(me) ? 'Press Make a key, copy it, then' : 'Ask a founder for a button key, then') + ' click the puzzle icon in Chrome, Save to UNS, paste the key and press Save.' },
      { title: 'Check it works', text: 'Open any LinkedIn post in Chrome. A Save to UNS button shows on the post. Press it and the post appears in UNS.' }
    ];
  }
  /* what needs a look, shown as a dot on the tab. Founders only. Nothing is guessed before a thing has loaded. */
  function attention(me, st) {
    var out = {};
    if (!me || me.role !== 'founder') return out;
    st = st && typeof st === 'object' ? st : {};
    if (!me.totp_enabled) out.security = 'Two-factor is off';
    if (st.li && typeof st.li === 'object' && !st.li.error && st.li.connected === false) out.linkedin = 'LinkedIn is not connected';
    if (Array.isArray(st.sk) && st.sk.length === 0) out.save = 'No button key yet';
    return out;
  }
  /* what the Fetch latest photos button says when it is done */
  var WHY = { expired: 'connection ran out, connect again', 'no photo': 'LinkedIn gave no photo', 'not connected': 'not connected', later: 'next time', error: 'LinkedIn did not answer' };
  function photoMsg(r) {
    r = r && typeof r === 'object' ? r : {};
    var n = function (x) { return typeof x === 'number' && isFinite(x) ? x : 0; };
    if (!n(r.checked) && !(Array.isArray(r.skipped) && r.skipped.length)) return 'No LinkedIn is connected yet, so there is nothing to fetch.';
    var m = 'Photos checked: ' + n(r.updated) + ' updated, ' + n(r.same) + ' already the latest.';
    var sk = Array.isArray(r.skipped) ? r.skipped : [];
    if (sk.length) m += ' Left out: ' + sk.slice(0, 8).map(function (s) { s = s || {}; return String(s.who || 'Someone') + ' (' + (WHY[s.why] || 'not done') + ')'; }).join(', ') + '.';
    return m;
  }
  window.UNSAccount = { attention: attention, photoMsg: photoMsg, STORE_URL: STORE_URL, tabsFor: tabsFor, tabOk: tabOk, canMakeKey: canMakeKey, saveSteps: saveSteps };
})();
