/* Save to UNS (1.9.11.1): runs inside the LinkedIn page itself (Chrome's "main world").
   LinkedIn's new feed keeps a post's id only in its own page data, for example "reactionState-urn:li:activity:<id>",
   not in the page's tags. This reads it there and marks each post card with data-uns-urn, so the button can find it.
   It only reads and writes that one mark. It sends nothing anywhere. */
(function () {
  var W = typeof window !== 'undefined' ? window : globalThis;
  if (W.UNSPage) return;
  var OWN = /(?:reactionState|reactionsCount|commentCount)-(urn:li:(?:activity|ugcPost|share):\d{15,22})/, ANY = /urn:li:(?:activity|ugcPost|share):\d{15,22}/;
  /* the post's own id from a list of strings: its reaction or comment counter first, else any post id */
  function pickUrn(strings) {
    var any = null;
    for (var i = 0; strings && i < strings.length; i++) {
      var s = strings[i]; if (typeof s !== 'string') continue;
      var m = OWN.exec(s); if (m) return m[1];
      if (!any) { var a = ANY.exec(s); if (a) any = a[0]; }
    }
    return any;
  }
  /* the strings in one card's page data, a bounded walk so a big card can never slow the page */
  function stringsOf(card) {
    var fk = Object.keys(card).find(function (k) { return k.indexOf('__reactFiber') === 0; });
    if (!fk) return [];
    var out = [], stack = [card[fk].child], n = 0;
    function scan(v, d, seen) {
      if (out.length > 400 || d > 7 || v == null) return;
      if (typeof v === 'string') { if (v.indexOf('urn:li:') >= 0) out.push(v); return; }
      if (typeof v !== 'object' || seen.has(v) || (typeof Node !== 'undefined' && v instanceof Node) || v.$$typeof) return;
      seen.add(v);
      var ks = Object.keys(v).slice(0, 50);
      for (var i = 0; i < ks.length; i++) { try { scan(v[ks[i]], d + 1, seen); } catch (e) { /* a getter that throws: skip it */ } }
    }
    while (stack.length && n < 3000) {
      var f = stack.pop(); if (!f) continue; n++;
      scan(f.memoizedProps, 0, new Set());
      if (OWN.test(out.join(' '))) break;
      if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling);
    }
    return out;
  }
  function tag() {
    var cards = document.querySelectorAll('[role="listitem"]');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (c.hasAttribute('data-uns-urn') || (c.parentElement && c.parentElement.closest('[role="listitem"]'))) continue;
      if (!c.querySelector('[data-testid="expandable-text-box"], img, video')) continue;
      try { var u = pickUrn(stringsOf(c)); if (u) c.setAttribute('data-uns-urn', u); } catch (e) { /* never break LinkedIn */ }
    }
  }
  function start() { tag(); setInterval(tag, 1500); }
  W.UNSPage = { pickUrn: pickUrn };
  start();
})();
