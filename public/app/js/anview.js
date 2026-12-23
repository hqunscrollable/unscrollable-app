/* Analytics rules (1.9.19, rebuilt 1.9.45). Pure rules for the Analytics screen: the four areas and their cards, how a number is written,
   the verdict word on each card (All clear, Watch, Needs us, Going up, Steady, Slipping), the chart bars, what needs us now, and the split by person.
   Which live posts still need numbers and how full a progress bar is. Tested in test/unit/anrules.test.mjs and anview.test.mjs. */
(function () {
  if (window.UNSAnView) return;
  var n = function (v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; };
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };
  var obj = function (v) { return v && typeof v === 'object' ? v : {}; };

  /* ---------- the four questions and the cards that answer them ---------- */
  var AREAS = [
    { id: 'outreach', name: 'Outreach', q: 'Are people replying?', go: 'leads', goLabel: 'Open Leads', ids: ['sent', 'acc', 'dm', 'call'] },
    { id: 'content', name: 'Content', q: 'Are our posts working?', go: 'posts', goLabel: 'Open Posts', ids: ['imp', 'eng', 'pub', 'best', 'nonum'] },
    { id: 'work', name: 'Work', q: 'Are we on top of it?', go: 'tasks', goLabel: 'Open Tasks', ids: ['late', 'fu', 'ont', 'cm'] },
    { id: 'clients', name: 'Clients', q: 'Is anyone waiting on us?', go: 'clients', goLabel: 'Open Clients', ids: ['wait', 'chk', 'pil'] }
  ];
  /* kind: count, sum, max and rate come from the server by time; snap is a right-now count. unit: '' number, K short number, % percent. */
  var CARDS = {
    sent: { label: 'Connection requests sent', kind: 'count', unit: '', what: 'How many people we asked to connect with.' },
    acc: { label: 'Requests accepted', kind: 'rate', unit: '%', what: 'Out of every 100 requests we sent, how many said yes.' },
    dm: { label: 'Reached a DM', kind: 'count', unit: '', what: 'People who moved on to a message chat with us.' },
    call: { label: 'Calls booked', kind: 'count', unit: '', what: 'Leads that moved to Call booked. This is the number that pays the bills.' },
    imp: { label: 'Impressions', kind: 'sum', unit: 'K', what: 'How many times our posts were shown in someone’s feed. Counted for posts that have numbers, by the day they went live.' },
    eng: { label: 'Engagement', kind: 'rate', unit: '%', what: 'Out of every 100 impressions, how many people reacted, commented or reposted.' },
    pub: { label: 'Posts published', kind: 'count', unit: '', what: 'Posts that went live in this time.' },
    best: { label: 'Best post', kind: 'max', unit: 'K', what: 'Impressions on the one post that did best in this time.' },
    nonum: { label: 'Live posts without numbers', kind: 'snap', unit: '', what: 'Posts that are live but nobody has typed in their numbers yet. Until then the cards above leave them out.', need: 'live posts need their numbers', needOne: 'live post needs its numbers' },
    late: { label: 'Late tasks', kind: 'snap', unit: '', what: 'Tasks past their due date and not done.', need: 'late tasks', needOne: 'late task' },
    fu: { label: 'Overdue follow-ups', kind: 'snap', unit: '', what: 'Leads we promised to come back to, whose date has passed.', need: 'overdue follow-ups', needOne: 'overdue follow-up' },
    ont: { label: 'Finished on time', kind: 'rate', unit: '%', what: 'Out of every 100 finished tasks that had a due date, how many were done by it.' },
    cm: { label: 'Watchlist comments', kind: 'count', unit: '', what: 'Comments we left on other people’s posts from the Watchlist.' },
    wait: { label: 'Posts waiting on a client', kind: 'snap', unit: '', what: 'Posts we sent for approval that the client has not answered.', need: 'posts waiting on a client', needOne: 'post waiting on a client' },
    chk: { label: 'Check-ins overdue', kind: 'snap', unit: '', what: 'Clients we have not spoken to within the time we promised.', need: 'client check-ins overdue', needOne: 'client check-in overdue' },
    pil: { label: 'Pilots ending in 14 days', kind: 'snap', unit: '', what: 'Pilots that finish in the next two weeks, so we can talk about what comes next.', need: 'pilots ending soon', needOne: 'pilot ending soon' }
  };
  var RANGES = [7, 30, 90];
  var FOUNDERS = ['Tabish', 'Mehak', 'Ali'];
  function pickRange(v) { var k = typeof v === 'string' || typeof v === 'number' ? Number(v) : NaN; return RANGES.indexOf(k) >= 0 ? k : 30; }

  /* ---------- 1.9.45: the tabs: Everyone, each founder, each client ---------- */
  /* A client tab shows the Content row only: leads, tasks and our own work are not theirs. */
  function areasFor(isClient) { return isClient ? AREAS.filter(function (a) { return a.id === 'content'; }) : AREAS.slice(); }
  /* The tab key of a client is c: and its id. Anything else, or a made-up id, is not a client. */
  function clientOf(key) { var m = typeof key === 'string' ? /^c:(\w{1,64})$/.exec(key) : null; return m && m[1] !== '__proto__' ? m[1] : null; }
  /* Only id and name, and only well formed ones. Text stays plain, the screen escapes it. */
  function clientTabs(d) {
    var xs = Array.isArray(obj(d).client_list) ? d.client_list : [], out = [];
    xs.forEach(function (c) { if (c && typeof c === 'object' && typeof c.id === 'string' && /^\w{1,64}$/.test(c.id) && c.id !== '__proto__' && typeof c.name === 'string' && c.name.trim()) out.push(Object.assign({ id: c.id, name: c.name.trim().slice(0, 80) }, typeof c.photo === 'string' && /^\/app\/api\/avatar\/client\/\w{1,64}(\?v=\d+)?$/.test(c.photo) ? { photo: c.photo } : {})); });
    return out.slice(0, 40);
  }

  /* ---------- how a number is written ---------- */
  function fmt(v, unit) {
    var x = num(v);
    if (x == null) return 'None yet';
    if (unit === '%') return String(Math.round(x * 10) / 10) + '%';
    if (unit === 'K') {
      if (x >= 1e6) return String(Math.round(x / 1e5) / 10) + 'M';
      if (x >= 1000) return String(Math.round(x / 100) / 10) + 'K';
    }
    return String(Math.round(x));
  }

  /* ---------- the verdict word ---------- */
  /* Things to clear (late tasks and the like): none, one or two, three or more. */
  function snapTone(count) {
    var c = n(count);
    if (c === 0) return { key: 'good', word: 'All clear' };
    if (c <= 2) return { key: 'warn', word: 'Watch' };
    return { key: 'bad', word: 'Needs us' };
  }
  /* Things to grow: v this time, p the time before, k how many events are behind both. Never red: a quiet week is not an emergency. */
  function trend(v, p, k) {
    v = num(v); p = num(p); k = num(k) || 0;
    if (v == null) return { key: 'none', word: 'No numbers yet', tone: 'mut', pct: null };
    if (k < 10 || p == null) return { key: 'early', word: 'Too early to say', tone: 'mut', pct: null, early: true };
    if (p === 0) return v > 0 ? { key: 'up', word: 'Going up', tone: 'good', pct: null, fromNone: true } : { key: 'flat', word: 'Steady', tone: 'plain', pct: 0 };
    var pct = Math.round((v - p) / p * 100);
    if (!isFinite(pct)) return { key: 'up', word: 'Going up', tone: 'good', pct: null, fromNone: true };
    if (pct >= 5) return { key: 'up', word: 'Going up', tone: 'good', pct: pct };
    if (pct <= -5) return { key: 'down', word: 'Slipping', tone: 'warn', pct: pct };
    return { key: 'flat', word: 'Steady', tone: 'plain', pct: pct };
  }
  /* The line under the number. A null verdict means a right-now count. */
  function deltaText(t, days) {
    if (!t) return 'Right now';
    var d = Number(days) || 30;
    if (t.key === 'none') return 'No numbers yet';
    if (t.early) return 'Too few to compare yet';
    if (t.fromNone) return '▲ Up from none in the ' + d + ' days before';
    if (t.key === 'up') return '▲ Up ' + t.pct + '% vs the ' + d + ' days before';
    if (t.key === 'down') return '▼ Down ' + Math.abs(t.pct) + '% vs the ' + d + ' days before';
    return 'About the same as the ' + d + ' days before';
  }

  /* ---------- the little chart ---------- */
  function bars(series) {
    if (!Array.isArray(series) || !series.length) return [];
    var vals = series.map(num), mx = 0, any = false, i;
    for (i = 0; i < vals.length; i++) if (vals[i] != null) { any = true; if (vals[i] > mx) mx = vals[i]; }
    if (!any) return [];
    return vals.map(function (v, k) { return { h: v == null || mx === 0 ? 6 : Math.max(6, Math.round(v / mx * 100)), last: k === vals.length - 1 }; });
  }

  /* ---------- the counts that are true right now ---------- */
  function splitNumbers(posts) {
    var done = [], missing = [];
    (Array.isArray(posts) ? posts : []).forEach(function (p) { if (p) (p.numbers ? done : missing).push(p); });
    return { done: done, missing: missing };
  }
  function snapCount(id, d) {
    d = obj(d);
    if (id === 'late') return n(obj(d.tasks).late);
    if (id === 'fu') return n(obj(d.followups).overdue);
    if (id === 'nonum') return splitNumbers(obj(d.results).posts).missing.length;
    if (id === 'wait') return n(obj(obj(d.posts).by_status).review);
    if (id === 'chk') return n(obj(d.clients).overdue_checkin);
    if (id === 'pil') return n(obj(d.clients).pilot_ending_14d);
    return 0;
  }
  /* What needs us now: only what is above zero, in this order. */
  function needs(d) {
    var out = [];
    ['late', 'fu', 'nonum', 'wait'].forEach(function (id) {
      var c = snapCount(id, d);
      if (c > 0) out.push({ id: id, n: c, text: c === 1 ? CARDS[id].needOne : CARDS[id].need });
    });
    return out;
  }

  /* ---------- the cards of one area ---------- */
  function cardsFor(areaId, d, days) {
    var a = AREAS.filter(function (x) { return x.id === areaId; })[0];
    if (!a || !d || typeof d !== 'object') return [];
    var rg = pickRange(days), m = obj(obj(obj(d.periods).ranges)[String(rg)]);
    return a.ids.map(function (id) {
      var c = CARDS[id], x, t, big, series = null, tone;
      if (c.kind === 'snap') {
        x = snapCount(id, d); tone = snapTone(x); big = fmt(x, '');
        return { id: id, label: c.label, big: big, tone: { key: tone.key, word: tone.word, tone: tone.key }, delta: deltaText(null, rg), bars: [], snap: true, what: c.what };
      }
      x = obj(m[id]); t = trend(x.v, x.p, x.n);
      return { id: id, label: c.label, big: fmt(x.v, c.unit), tone: { key: t.key, word: t.word, tone: t.tone }, delta: deltaText(t, rg), bars: bars(x.s), snap: false, what: c.what };
    });
  }

  /* ---------- the split by person, only for numbers we really count by person ---------- */
  function byPerson(id, d, days) {
    d = obj(d); var c = Object.prototype.hasOwnProperty.call(CARDS, id) ? CARDS[id] : null, rg = String(pickRange(days)), out = [];
    if (!c) return null;
    FOUNDERS.forEach(function (o) {
      var v = null;
      if (c.kind === 'snap') {
        if (id === 'late') { var t = obj(obj(d.tasks).by_owner)[o]; if (t) v = num(t.late); }
        else if (id === 'fu') { var f = obj(obj(d.followups).by_owner)[o]; if (f) v = num(f.overdue); }
      } else {
        var m = obj(obj(obj(obj(d.periods).by)[o])[rg])[id]; if (m) v = num(m.v);
      }
      out.push({ name: o, raw: v });
    });
    if (out.every(function (x) { return x.raw == null; })) return null;
    var mx = 0; out.forEach(function (x) { if (x.raw != null && x.raw > mx) mx = x.raw; });
    return out.map(function (x) { return { name: x.name, v: fmt(x.raw, c.unit), w: x.raw == null || !mx ? 0 : Math.round(x.raw / mx * 100) }; });
  }

  function fill(v, target) { return n(target) ? Math.min(100, Math.round(n(v) / target * 100)) : 0; }
  /* 1.9.42: the posts that did best, by total impressions. Posts without a real number are left out; a tie goes to the newer post. */
  function topPosts(posts, limit) {
    var xs = (Array.isArray(posts) ? posts : []).filter(function (p) { return p && typeof p === 'object' && p.numbers && typeof p.numbers.impressions === 'number' && isFinite(p.numbers.impressions); });
    xs.sort(function (a, b) { return b.numbers.impressions - a.numbers.impressions || String(b.published_at || '').localeCompare(String(a.published_at || '')); });
    return typeof limit === 'number' ? xs.slice(0, Math.max(0, limit)) : xs;
  }
  /* One plain line about the best post type, or nothing when no type has an engagement number yet. */
  function typeLine(rows) {
    var r = (Array.isArray(rows) ? rows : []).filter(function (x) { return x && x.engagement_rate != null && x.label; })[0];
    return r ? 'Best type so far: ' + r.label : '';
  }
  /* 1.9.47 Audience: who sees a client's content. The lists come from LinkedIn's big export and are for the whole account, not one post. */
  var AUD = [['location', 'Where they are'], ['industry', 'Industries'], ['seniority', 'Seniority'], ['company size', 'Company size'], ['job title', 'Job titles'], ['company', 'Companies']];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /* The saved list as groups in a fixed order: [{ cat, title, rows: [{ value, text, w }], more }]. Biggest share first, top "limit" rows shown. */
  function audienceGroups(list, limit) {
    var xs = Array.isArray(list) ? list : [], lim = typeof limit === 'number' && limit > 0 ? Math.floor(limit) : 5, out = [];
    AUD.forEach(function (c) {
      var rows = [];
      xs.forEach(function (r, i) {
        if (!r || typeof r !== 'object' || r.cat !== c[0] || typeof r.value !== 'string' || !r.value.trim()) return;
        var p = typeof r.pct === 'number' && isFinite(r.pct) ? r.pct : -1; if (p < 0 || p > 100) return;
        rows.push({ value: r.value.trim().slice(0, 80), p: p, small: r.small === true, i: i });
      });
      if (!rows.length) return;
      rows.sort(function (a, b) { return b.p - a.p || a.i - b.i; });
      var mx = Math.max(rows[0].p, 10), shown = rows.slice(0, lim);   /* the scale tops out at 10%, so a small share never looks big */
      out.push({ cat: c[0], title: c[1], more: rows.length - shown.length, rows: shown.map(function (r) {
        return { value: r.value, text: r.small ? 'Under 1%' : (Math.round(r.p * 100) / 100) + '%', w: Math.max(0, Math.min(100, Math.round(r.p / mx * 100))) };
      }) });
    });
    return out;
  }
  function dmy(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? '' : s)); if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return null;
    return { y: +m[1], mo: +m[2], d: +m[3] };
  }
  /* "1 Jul to 18 Dec 2026", or plain words when the file had no dates. */
  function audiencePeriod(a) {
    var f = a && typeof a === 'object' ? dmy(a.from) : null, t = a && typeof a === 'object' ? dmy(a.to) : null;
    if (!f || !t) return 'dates not in the file';
    return f.d + ' ' + MON[f.mo - 1] + (f.y !== t.y ? ' ' + f.y : '') + ' to ' + t.d + ' ' + MON[t.mo - 1] + ' ' + t.y;
  }
  function hasAudience(a) { return !!a && typeof a === 'object' && ((Array.isArray(a.viewers) && a.viewers.length > 0) || (Array.isArray(a.followers) && a.followers.length > 0)); }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  /* Bytes to base64 text, with no help from the page (works for a big file, no stack limit). */
  function b64(u8) {
    var s = '', n = u8.length, i = 0, a, b, c;
    for (; i + 2 < n; i += 3) { a = u8[i]; b = u8[i + 1]; c = u8[i + 2]; s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + B64[((b & 15) << 2) | (c >> 6)] + B64[c & 63]; }
    if (n - i === 1) { a = u8[i]; s += B64[a >> 2] + B64[(a & 3) << 4] + '=='; }
    else if (n - i === 2) { a = u8[i]; b = u8[i + 1]; s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + B64[(b & 15) << 2] + '='; }
    return s;
  }
  /* Checked before anything is sent: an empty text when the file may go. */
  function audienceFileOk(f) {
    if (!f || typeof f !== 'object') return 'Choose a file first.';
    if (!/\.xlsx$/i.test(String(f.name || ''))) return 'This needs the .xlsx file from LinkedIn.';
    if (!(f.size > 0)) return 'That file is empty.';
    if (f.size > 70000) return 'That file is too big for the LinkedIn analytics export.';
    return '';
  }
  /* 1.9.49: the saved LinkedIn photo of each founder, only our own address */
  function founderPhotos(d) { var o = {}, p = obj(d).founder_photos; if (p && typeof p === 'object') ['Tabish', 'Mehak', 'Ali'].forEach(function (k) { var u = Object.prototype.hasOwnProperty.call(p, k) ? p[k] : null; if (typeof u === 'string' && /^\/app\/api\/avatar\/user\/[\w-]{1,64}(\?v=\d+)?$/.test(u)) o[k] = u; }); return o; }
  window.UNSAnView = { founderPhotos: founderPhotos, areasFor: areasFor, clientOf: clientOf, clientTabs: clientTabs, AREAS: AREAS, CARDS: CARDS, RANGES: RANGES, FOUNDERS: FOUNDERS, pickRange: pickRange, fmt: fmt, snapTone: snapTone, trend: trend, deltaText: deltaText, bars: bars,
    needs: needs, snapCount: snapCount, cardsFor: cardsFor, byPerson: byPerson, splitNumbers: splitNumbers, fill: fill, topPosts: topPosts, typeLine: typeLine,
    audienceGroups: audienceGroups, audiencePeriod: audiencePeriod, hasAudience: hasAudience, b64: b64, audienceFileOk: audienceFileOk };
})();
