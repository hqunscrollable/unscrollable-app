/* Analytics layout (1.9.19). Pure rules for the pill view: which blocks there are, which one opens, the alert number on each pill,
   which live posts still need numbers, and how full a progress bar is. Tested in test/unit/anview.test.mjs. */
(function () {
  if (window.UNSAnView) return;
  var PILLS = [['today', 'Today'], ['posts', 'Posts'], ['leads', 'Leads'], ['tasks', 'Tasks'], ['clients', 'Clients'], ['other', 'Other']];
  var n = function (v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; };
  function pick(saved) { for (var i = 0; i < PILLS.length; i++) if (PILLS[i][0] === saved) return saved; return 'today'; }
  function splitNumbers(posts) {
    var done = [], missing = [];
    (Array.isArray(posts) ? posts : []).forEach(function (p) { if (p) (p.numbers ? done : missing).push(p); });
    return { done: done, missing: missing };
  }
  /* how many things on that pill need us now */
  function badge(k, d) {
    d = d || {};
    var T = d.tasks || {}, F = d.followups || {}, C = d.clients || {}, I = d.inbox || {}, R = d.results || {};
    if (k === 'today') return n(T.late) + n(F.overdue);
    if (k === 'posts') return splitNumbers(R.posts).missing.length;
    if (k === 'leads') return n(F.overdue);
    if (k === 'tasks') return n(T.late);
    if (k === 'clients') return n(C.overdue_checkin);
    if (k === 'other') return n(I.unread);
    return 0;
  }
  function fill(v, target) { return n(target) ? Math.min(100, Math.round(n(v) / target * 100)) : 0; }
  window.UNSAnView = { PILLS: PILLS, pick: pick, badge: badge, splitNumbers: splitNumbers, fill: fill };
})();
