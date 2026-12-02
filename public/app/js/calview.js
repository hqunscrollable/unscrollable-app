/* Calendar views (1.9.14): the rules behind Month, Week and Agenda. Pure functions, no page access, unit tested.
   Used by the founders Calendar screen (calendar.js) and the client page (door.js). Plain text only: it never builds HTML. */
(function (W) {
  var K = {};
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function utc(iso) { return new Date(iso + 'T12:00:00Z'); }
  function out(d) { return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function realDate(s) { if (typeof s !== 'string' || !ISO.test(s)) return false; var d = utc(s); return !isNaN(d) && out(d) === s; }

  K.isDate = realDate;
  K.addDays = function (iso, n) { var d = utc(iso); d.setUTCDate(d.getUTCDate() + n); return out(d); };
  K.addMonths = function (y, m, n) { var t = y * 12 + m + n; return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; };
  K.weekStart = function (iso) { var dow = (utc(iso).getUTCDay() + 6) % 7; return K.addDays(iso, -dow); };
  K.weekDays = function (iso) { var s = K.weekStart(iso), a = []; for (var i = 0; i < 7; i++) a.push(K.addDays(s, i)); return a; };
  K.monthLabel = function (y, m) { return MON[m] + ' ' + y; };
  K.weekLabel = function (iso) {
    var a = utc(K.weekStart(iso)), b = utc(K.addDays(K.weekStart(iso), 6));
    var from = a.getUTCDate() + (a.getUTCMonth() === b.getUTCMonth() ? '' : ' ' + MON[a.getUTCMonth()]);
    return from + ' to ' + b.getUTCDate() + ' ' + MON[b.getUTCMonth()];
  };
  /* the month as rows of seven: blank cells (iso null) before the 1st and after the last day */
  K.monthCells = function (y, m) {
    var dow = (new Date(Date.UTC(y, m, 1, 12)).getUTCDay() + 6) % 7, dim = new Date(Date.UTC(y, m + 1, 0, 12)).getUTCDate(), n = Math.ceil((dow + dim) / 7) * 7, a = [];
    for (var i = 0; i < n; i++) { var d = i - dow + 1; a.push(d >= 1 && d <= dim ? { iso: y + '-' + pad(m + 1) + '-' + pad(d), d: d } : { iso: null, d: 0 }); }
    return a;
  };

  /* ---------- dots: ONE place decides the colour of a dot ---------- */
  /* founders side. 1.9.21: a post's colour is its funnel stage, Attract, Nurture or Close. A post with no stage is plain grey.
     Who the post belongs to is in the row text and the owner filter. The client side never uses any of this. */
  K.STAGES = [['attract', 'Attract'], ['nurture', 'Nurture'], ['close', 'Close']];
  var STAGE = { attract: 'Attract', nurture: 'Nurture', close: 'Close' };
  function stageKey(s) { return typeof s === 'string' && Object.prototype.hasOwnProperty.call(STAGE, s) ? s : null; }
  K.stageLabel = function (s) { var k = stageKey(s); return k ? STAGE[k] : ''; };
  K.founderTone = function (e) { var k = stageKey(e && e.stage); return k ? 'st-' + k : 'st-none'; };
  /* the week's mix: how many posts sit in each stage, plus the ones with none */
  K.weekMix = function (items) {
    var m = { total: 0, attract: 0, nurture: 0, close: 0, none: 0 };
    (Array.isArray(items) ? items : []).forEach(function (e) { if (!e || e.kind !== 'post') return; m.total++; m[stageKey(e.stage) || 'none']++; });
    return m;
  };
  K.founderDot = function (e) { return e.kind === 'post' ? { hollow: false, tone: K.founderTone(e) } : { hollow: true, tone: 'o-none' }; };
  /* client side: the colour says where the post is */
  var CSTAT = { yes: 's-yes', up: 's-up', live: 's-live' };
  K.clientDot = function (e) { var t = Object.prototype.hasOwnProperty.call(CSTAT, e.status) ? CSTAT[e.status] : null; return t ? { hollow: false, tone: t } : { hollow: true, tone: 's-none' }; };
  K.dotsFor = function (items, dotOf) { var dots = items.slice(0, 3).map(dotOf); return { dots: dots, more: Math.max(0, items.length - 3) }; };

  /* ---------- the client page ---------- */
  var CKIND = { post: 1, call: 1, meeting: 1, event: 1, checkin: 1, pilot_end: 1 };
  /* Everything the client sees on her calendar, as plain entries. Built only from what the client door already sends:
     calendar, waiting, coming, with_us, live. Nothing else is copied across, so no founder field can slip in. */
  K.clientEntries = function (D) {
    var a = [];
    if (!D || typeof D !== 'object') return a;
    var ids = function (l) { var o = {}; (Array.isArray(l) ? l : []).forEach(function (x) { if (x && typeof x.id === 'string') o[x.id] = 1; }); return o; };
    var wait = ids(D.waiting), come = ids(D.coming), withus = ids(D.with_us);
    (Array.isArray(D.calendar) ? D.calendar : []).forEach(function (c) {
      if (!c || !realDate(c.date)) return;
      var kind = Object.prototype.hasOwnProperty.call(CKIND, c.kind) ? c.kind : 'event', st = 'call', id;
      if (kind === 'post') { id = typeof c.id === 'string' ? c.id : undefined; st = id && wait[id] ? 'yes' : id && withus[id] ? 'writing' : id && come[id] ? 'up' : 'up'; }
      var e = { date: c.date, time: typeof c.time === 'string' ? c.time : null, kind: kind, label: String(c.label == null ? '' : c.label), status: st };
      if (id) e.id = id;
      a.push(e);
    });
    (Array.isArray(D.live) ? D.live : []).forEach(function (l) {
      if (!l || typeof l.id !== 'string' || typeof l.published_at !== 'string') return;
      var d = l.published_at.slice(0, 10); if (!realDate(d)) return;
      a.push({ date: d, time: null, kind: 'post', label: String(l.label == null ? '' : l.label), status: 'live', id: l.id });
    });
    return a;
  };
  K.needsYes = function (D) { return D && Array.isArray(D.waiting) ? D.waiting.filter(function (x) { return x && typeof x.id === 'string'; }) : []; };

  /* ---------- grouping for Week and Agenda ---------- */
  function byTime(a, b) {
    var x = a.time || '', y = b.time || '';
    if (x && y) return x < y ? -1 : x > y ? 1 : 0;
    return x ? -1 : y ? 1 : 0;
  }
  K.agendaGroups = function (entries, today) {
    var m = {};
    (entries || []).forEach(function (e) { if (e && realDate(e.date) && e.date >= today) (m[e.date] = m[e.date] || []).push(e); });
    return Object.keys(m).sort().map(function (d) { return { date: d, items: m[d].slice().sort(byTime) }; });
  };
  K.weekCards = function (entries, iso) {
    return K.weekDays(iso).map(function (d) { return { iso: d, items: (entries || []).filter(function (e) { return e && e.date === d; }).sort(byTime) }; });
  };
  W.UNSCal = K;
})(typeof window !== 'undefined' ? window : this);
