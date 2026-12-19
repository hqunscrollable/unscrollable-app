/* Mentions in the post editor (1.9.48). Pure functions on plain strings, no page access, so the unit tests run them as they are.
   The post text keeps a plain "@Name". The team's list says which names become a real LinkedIn tag when the post is published.
   Same rules as the server (src/mentions.js): an @ must start a word, the name must be written exactly as saved and end where a word ends. */
(function () {
  if (window.UNSMention) return;
  var WORD = /[A-Za-z0-9_\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u06FF\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF]/;
  var WORD_U = null; try { WORD_U = new RegExp('[\\p{L}\\p{N}_]', 'u'); } catch (e) { WORD_U = WORD; }
  function isWord(c) { return !!c && WORD_U.test(c); }
  function startsWord(t, i) { var p = i > 0 ? t.charAt(i - 1) : ''; return !(p && (isWord(p) || p === '.')); }

  /* "@" and the few letters typed after it, ending at the caret: { start, query } or null */
  function atQuery(text, caret) {
    var t = typeof text === 'string' ? text : '';
    if (typeof caret !== 'number' || caret < 0 || caret > t.length) return null;
    var i = t.lastIndexOf('@', caret - 1);
    if (i < 0) return null;
    var q = t.slice(i + 1, caret);
    if (q.length > 30 || /[\n@]/.test(q) || !startsWord(t, i) || t.charAt(i - 1) === '@') return null;
    return { start: i, query: q };
  }
  /* the saved names that fit the letters: names that start with them first, then names that hold them. At most 8. */
  function filter(list, query) {
    if (!Array.isArray(list)) return [];
    var q = String(query || '').toLowerCase(), a = [], b = [];
    list.forEach(function (x) {
      if (!x || typeof x.name !== 'string') return;
      var n = x.name.toLowerCase(), k = n.indexOf(q);
      if (k === 0) a.push(x); else if (k > 0) b.push(x);
    });
    return a.concat(b).slice(0, 8);
  }
  /* put the name where "@letters" were typed (start to caret). null when the text would pass 3,000 characters. */
  function insertAt(text, start, caret, name) {
    var t = String(text || ''), next = t.charAt(caret), tail = next && !/[\s.,;:!?)\]]/.test(next) ? ' ' : (next ? '' : ' ');
    var out = t.slice(0, start) + '@' + name + tail + t.slice(caret);
    if (out.length > 3000) return null;
    return { text: out, caret: start + 1 + name.length + tail.length };
  }
  /* [start, end] of every "@Name" in the text for the names given (longest name wins) */
  function spans(text, names) {
    var t = String(text || ''), list = (Array.isArray(names) ? names : []).filter(function (n) { return typeof n === 'string' && n; }).sort(function (a, b) { return b.length - a.length; });
    var out = [], i = 0;
    while (list.length && (i = t.indexOf('@', i)) !== -1) {
      var hit = null;
      if (startsWord(t, i)) {
        for (var k = 0; k < list.length; k++) {
          var n = list[k];
          if (t.substr(i + 1, n.length) !== n) continue;
          var nx = t.charAt(i + 1 + n.length);
          if (nx && isWord(nx)) continue;
          hit = n; break;
        }
      }
      if (hit) { out.push([i, i + 1 + hit.length]); i += 1 + hit.length; } else i += 1;
    }
    return out;
  }
  /* the saved names used in the text, each once: [{ name, tag }] */
  function used(text, list) {
    var by = {}, names = [];
    (Array.isArray(list) ? list : []).forEach(function (x) { if (x && typeof x.name === 'string') { by[x.name] = !!x.tag; names.push(x.name); } });
    var seen = {}, out = [];
    spans(text, names).forEach(function (s) { var n = String(text).slice(s[0] + 1, s[1]); if (!seen[n]) { seen[n] = 1; out.push({ name: n, tag: by[n] }); } });
    return out;
  }
  window.UNSMention = { atQuery: atQuery, filter: filter, insertAt: insertAt, spans: spans, used: used };
})();
