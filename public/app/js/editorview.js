/* Post editor layout (1.9.11). Pure rules for which sections show, in what order, for each kind of post, so the most useful part leads:
   a draft starts with what happens next, a live post starts with its results. Tested in test/unit/editorview.test.mjs. */
(function () {
  if (window.UNSEditor) return;
  var TYPES = { text: 'Single text post', link: 'Single text post with link', static: 'Static visual', motion: 'Motion infographic', gif: 'GIF', video: 'Video', carousel: 'Carousel' };
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function sections(p) {
    if (!p || !p.id) return ['post', 'details'];
    if (p.status === 'published') return ['results', 'post', 'visual', 'summary'].concat(p.logged ? [] : ['comments'], ['history']);
    return ['next', 'post', 'visual', 'details', 'comments', 'history'];
  }
  function day(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); if (!m) return '';
    var t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
    if (t.getUTCMonth() !== +m[2] - 1) return '';
    return DAYS[t.getUTCDay()] + ' ' + (+m[3]) + ' ' + MON[+m[2] - 1] + ' ' + m[1];
  }
  /* "Tabish · Static visual · Fri 27 Nov 2026, 20:15 (Karachi)" */
  function summary(p, who) {
    p = p || {};
    var when = day(p.scheduled_date), parts = [];
    if (who) parts.push(who);
    parts.push(TYPES[p.post_type] || TYPES.text);
    if (when) parts.push(when + (/^\d{2}:\d{2}$/.test(p.post_time || '') ? ', ' + p.post_time : '') + (p.tz && when && p.post_time ? ' (' + String(p.tz).split('/').pop().replace(/_/g, ' ') + ')' : ''));
    return parts.join(' · ');
  }
  /* ---- 1.9.12.3: the Posts list ---- */
  function shortDay(d) { var x = day(d); return x ? x.replace(/ \d{4}$/, '') : ''; }
  function dayOf(p) { return p.scheduled_date || (p.published_at ? String(p.published_at).slice(0, 10) : null); }
  /* work first (soonest date first, no date last), then live posts newest first */
  function listOrder(xs) {
    var work = [], live = [];
    (xs || []).forEach(function (p) { (p.status === 'published' ? live : work).push(p); });
    work.sort(function (a, b) { var x = a.scheduled_date || '9999', y = b.scheduled_date || '9999'; return x < y ? -1 : x > y ? 1 : 0; });
    live.sort(function (a, b) { var x = a.published_at || a.scheduled_date || '', y = b.published_at || b.scheduled_date || ''; return x < y ? 1 : x > y ? -1 : 0; });
    return work.concat(live);
  }
  /* one plain line: only what helps. The status pill says Draft or Waiting; the default type and the usual writer are left out. */
  function rowLine(p, groupName) {
    var parts = [], when = shortDay(p.scheduled_date || (p.status === 'published' && p.published_at ? String(p.published_at).slice(0, 10) : ''));
    if (p.status === 'published') parts.push('Live'); else if (p.status === 'scheduled') parts.push('Scheduled');
    if (when) parts.push(when + (/^\d{2}:\d{2}$/.test(p.post_time || '') ? ', ' + p.post_time : '')); else if (p.status !== 'published') parts.push('No date yet');
    if (p.post_type && p.post_type !== 'text' && TYPES[p.post_type]) parts.push(TYPES[p.post_type]);
    if (p.status !== 'published' && p.version > 1) parts.push('draft ' + p.version);
    if (p.owner && p.owner !== groupName) parts.push(p.owner + ' writes');
    return parts.join(' · ');
  }
  function groupLine(xs) {
    var todo = 0, live = 0; (xs || []).forEach(function (p) { if (p.status === 'published') live++; else todo++; });
    return [todo ? todo + ' to do' : '', live ? live + ' live' : ''].filter(Boolean).join(' · ');
  }
  function dateChip(p) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayOf(p || {}) || '');
    return m ? { d: String(+m[3]), m: MON[+m[2] - 1] } : { d: '–', m: '' };
  }
  window.UNSEditor = { sections: sections, summary: summary, listOrder: listOrder, rowLine: rowLine, groupLine: groupLine, dateChip: dateChip };
})();
