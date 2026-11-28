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
  window.UNSEditor = { sections: sections, summary: summary };
})();
