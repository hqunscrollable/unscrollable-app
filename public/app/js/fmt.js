/* Post text formatting (1.9.9). LinkedIn has no bold or italic, so, like the tools people use, we swap letters for
   Unicode look-alikes: sans-serif bold and italic letters, and a combining line under or through each letter.
   Pure functions on plain strings, no page access, so the unit tests run them as they are. Used by the post editor toolbar.
   Note: screen readers and LinkedIn search read these letters poorly, so they suit a few words, not whole paragraphs. */
(function () {
  if (window.UNSFmt) return;
  var UL = 0x332, ST = 0x336;
  // [first code point, base letter start, bold, italic]; 26 letters each, digits 10
  var RANGES = [[0x1D5D4, 65, 1, 0], [0x1D5EE, 97, 1, 0], [0x1D608, 65, 0, 1], [0x1D622, 97, 0, 1], [0x1D63C, 65, 1, 1], [0x1D656, 97, 1, 1]];
  var DIGIT_BOLD = 0x1D7EC;
  function decode(cp) {
    for (var i = 0; i < RANGES.length; i++) { var r = RANGES[i]; if (cp >= r[0] && cp < r[0] + 26) return { base: r[1] + cp - r[0], b: !!r[2], i: !!r[3] }; }
    if (cp >= DIGIT_BOLD && cp < DIGIT_BOLD + 10) return { base: 48 + cp - DIGIT_BOLD, b: true, i: false };
    return { base: cp, b: false, i: false };
  }
  var isLetter = function (c) { return (c >= 65 && c <= 90) || (c >= 97 && c <= 122); };
  var isDigit = function (c) { return c >= 48 && c <= 57; };
  function encode(t) {
    var c = t.base, out = c;
    if (isLetter(c) && (t.b || t.i)) { var up = c <= 90, off = c - (up ? 65 : 97); out = (t.b && t.i ? (up ? 0x1D63C : 0x1D656) : t.b ? (up ? 0x1D5D4 : 0x1D5EE) : (up ? 0x1D608 : 0x1D622)) + off; }
    else if (isDigit(c) && t.b) out = DIGIT_BOLD + c - 48;
    return String.fromCodePoint(out) + (t.u ? '̲' : '') + (t.s ? '̶' : '');
  }
  /* text into tokens: one per character, with its style and any line under or through it */
  function tokens(s) {
    var out = [];
    Array.from(s).forEach(function (ch) {
      var cp = ch.codePointAt(0), last = out[out.length - 1];
      if ((cp === UL || cp === ST) && last) { if (cp === UL) last.u = true; else last.s = true; return; }
      var d = decode(cp); out.push({ base: d.base, b: d.b, i: d.i, u: false, s: false });
    });
    return out;
  }
  var KIND = { bold: ['b', function (t) { return isLetter(t.base) || isDigit(t.base); }], italic: ['i', function (t) { return isLetter(t.base); }],
    underline: ['u', function (t) { return !/\s/.test(String.fromCodePoint(t.base)); }], strike: ['s', function (t) { return !/\s/.test(String.fromCodePoint(t.base)); }] };
  function span(text, start, end) {
    var s = typeof text === 'string' ? text : '', a = Math.max(0, Math.min(s.length, start | 0)), b = Math.max(0, Math.min(s.length, end | 0));
    if (a > 0 && /[\uDC00-\uDFFF]/.test(s[a]) ) a--;                                  // never split a surrogate pair
    if (b < s.length && /[\uDC00-\uDFFF]/.test(s[b])) b++;
    while (b < s.length && (s.charCodeAt(b) === UL || s.charCodeAt(b) === ST)) b++;  // keep a letter's line with it
    return { s: s, a: a, b: b };
  }
  /* Bold, italic, underline or strike on the selection. If every letter there already has it, it comes off. */
  function style(text, start, end, kind) {
    var x = span(text, start, end), k = KIND[kind];
    if (!k || x.b <= x.a) return { text: x.s, start: x.a, end: x.b };
    var ts = tokens(x.s.slice(x.a, x.b)), on = ts.filter(k[1]);
    if (!on.length) return { text: x.s, start: x.a, end: x.b };
    var off = on.every(function (t) { return t[k[0]]; });
    on.forEach(function (t) { t[k[0]] = !off; });
    var seg = ts.map(encode).join('');
    return { text: x.s.slice(0, x.a) + seg + x.s.slice(x.b), start: x.a, end: x.a + seg.length };
  }
  function plain(text) { return tokens(typeof text === 'string' ? text : '').map(function (t) { return String.fromCodePoint(t.base); }).join(''); }
  var BUL = /^• /, NUM = /^\d{1,3}\. /;
  /* A bullet or numbered list on the lines the selection touches. Pressing it again takes it off. */
  function list(text, start, end, kind) {
    var s = typeof text === 'string' ? text : '';
    var a = Math.max(0, Math.min(s.length, start | 0)), b = Math.max(a, Math.min(s.length, end | 0));
    var ls = s.lastIndexOf('\n', a - 1) + 1, le = s.indexOf('\n', b > a && s[b - 1] === '\n' ? b - 1 : b); if (le < 0) le = s.length;
    var lines = s.slice(ls, le).split('\n'), full = lines.filter(function (l) { return l.trim(); });
    var mark = kind === 'number' ? NUM : BUL, off = full.length && full.every(function (l) { return mark.test(l); }), n = 0;
    var out = lines.map(function (l) {
      if (!l.trim()) return l;
      var bare = l.replace(BUL, '').replace(NUM, '');
      if (off) return bare;
      n++; return (kind === 'number' ? n + '. ' : '• ') + bare;
    }).join('\n');
    return { text: s.slice(0, ls) + out + s.slice(le), start: ls, end: ls + out.length };
  }
  function counts(text) {
    var s = typeof text === 'string' ? text : '';
    return { chars: Array.from(s).length, words: (s.trim().match(/\S+/g) || []).length };   // an emoji or styled letter is one character
  }
  function units(text) { return typeof text === 'string' ? text.length : 0; }
  window.UNSFmt = { style: style, plain: plain, list: list, counts: counts, units: units };
})();
