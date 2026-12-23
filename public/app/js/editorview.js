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
  /* ---- 1.9.18: the Posts screen leads with what needs action. One summary feeds the header, the filter tiles and Coming up. ---- */
  function addDays(d, n) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); if (!m) return ''; return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n, 12)).toISOString().slice(0, 10); }
  function bucket(p) { var s = p.status; return s === 'draft' || s === 'feedback' ? 'us' : s === 'review' ? 'client' : s === 'approved' || s === 'scheduled' ? 'ready' : s === 'published' ? 'live' : 'us'; }
  function postsSummary(xs, today) {
    var s = { all: 0, us: 0, client: 0, ready: 0, live: 0, due7: 0, late: 0, noDate: 0, live30: 0, upcoming: [] };
    var in7 = addDays(today, 7), d30 = addDays(today, -30), late = [], soon = [];
    (Array.isArray(xs) ? xs : []).forEach(function (p) {
      if (!p) return; s.all++; s[bucket(p)]++;
      if (p.status === 'published') { var pd = String(p.published_at || '').slice(0, 10); if (day(pd) && pd >= d30) s.live30++; return; }
      var dd = day(p.scheduled_date) ? p.scheduled_date : null;
      if (!dd) s.noDate++; else if (dd < today) { s.late++; late.push(p); } else if (dd <= in7) { s.due7++; soon.push(p); }
    });
    var byDate = function (a, b) { return a.scheduled_date < b.scheduled_date ? -1 : a.scheduled_date > b.scheduled_date ? 1 : 0; };
    s.upcoming = late.sort(byDate).concat(soon.sort(byDate));
    return s;
  }
  function focusLine(s) {
    var out = [s.us ? s.us + (s.us === 1 ? ' needs us.' : ' need us.') : 'Nothing needs us right now.'];
    if (s.late) out.push(s.late + ' past ' + (s.late === 1 ? 'its' : 'their') + ' date.');
    if (s.due7) out.push(s.due7 + ' due in the next 7 days.');
    if (!s.us && !s.late && !s.due7 && s.client) out.push(s.client + ' waiting on the client.');
    return out.join(' ');
  }
  /* live posts fold to three per person, so the work to do stays in view */
  function liveShown(n, filter, open) { return filter === 'live' || open ? n : Math.min(3, n); }
  /* ---- 1.9.44: the Posts screen in tabs with avatars. One tab per person: the client, then each of us. ---- */
  function ownerKey(p) { return p && p.client_id ? 'c:' + p.client_id : p && p.for_founder ? 'f:' + p.for_founder : ''; }
  function firstWord(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function postsOf(xs, key) {
    var a = (Array.isArray(xs) ? xs : []).filter(Boolean);
    return key === 'all' ? a : a.filter(function (p) { return ownerKey(p) === key; });
  }
  function peopleTabs(xs, clients, founders) {
    var defs = [{ k: 'all', kind: 'all', name: 'Everyone', short: 'All' }];
    (Array.isArray(clients) ? clients : []).forEach(function (c) { if (c && c.id) defs.push({ k: 'c:' + c.id, kind: 'client', name: String(c.name || 'Client'), short: firstWord(c.name) || 'Client' }); });
    (Array.isArray(founders) ? founders : []).forEach(function (n) { if (n) defs.push({ k: 'f:' + n, kind: 'founder', name: String(n), short: firstWord(n) || String(n) }); });
    return defs.map(function (d) {
      var c = { all: 0, us: 0, client: 0, ready: 0, live: 0 };
      postsOf(xs, d.k).forEach(function (p) { c.all++; c[bucket(p)]++; });
      d.all = c.all; d.us = c.us; d.client = c.client; d.ready = c.ready; d.live = c.live; d.badge = c.us;
      return d;
    });
  }
  function whoOk(tabs, key) {
    var ok = false; (tabs || []).forEach(function (t) { if (t && t.k === key) ok = true; });
    return ok ? key : 'all';
  }
  /* a steady colour for each of us (the three founders fixed, anyone new by their name) so a person looks the same everywhere */
  var FCLS = { Tabish: 0, Mehak: 1, Ali: 2 };
  function avatar(t) {
    t = t || {};
    if (t.kind === 'all') return { ini: 'All', cls: 'av all' };
    var name = String(t.name || '').trim(), ch = Array.from(name)[0];
    var ini = ch ? ch.toUpperCase() : '?';
    if (t.kind === 'client') return { ini: ini, cls: 'av client' };
    var i = Object.prototype.hasOwnProperty.call(FCLS, name) ? FCLS[name] : 3 + (Array.from(name).reduce(function (n, c) { return n + c.charCodeAt(0); }, 0) % 2);
    return { ini: ini, cls: 'av f' + i };
  }
  /* 1.9.49: the saved LinkedIn photo of a tab: the one uploaded, else the app photo of Tabish, Mehak or Ali, else nothing (the initials stay). Only our own addresses are ever used. */
  function ownPhoto(u) { return typeof u === 'string' && /^\/app\/(api\/avatar\/(user|client)\/[\w-]+(\?v=\d+)?|people\/[a-z]+\.png)$/.test(u) ? u : null; }
  function photoOf(t, people) {
    if (!t) return null;
    var P = people && typeof people === 'object' ? people : {};
    if (t.kind === 'founder') {
      var f = P.founders && Object.prototype.hasOwnProperty.call(P.founders, t.name) ? P.founders[t.name] : null, up = f && ownPhoto(f.photo);
      return up || (/^(Tabish|Mehak|Ali)$/.test(String(t.name)) ? '/app/people/' + String(t.name).toLowerCase() + '.png' : null);
    }
    if (t.kind === 'client') {
      var id = String(t.k || '').slice(2), c = P.clients && Object.prototype.hasOwnProperty.call(P.clients, id) ? P.clients[id] : null;
      return c ? ownPhoto(c.photo) : null;
    }
    return null;
  }
  function personLine(t) {
    if (!t || t.kind === 'all') return '';
    return t.name + ' · ' + (t.kind === 'client' ? 'Client' : 'Our own posts') + ' · ' + t.all + (t.all === 1 ? ' post' : ' posts');
  }
  /* 1.9.31: one colour per status (draft orange, changes pink, waiting lilac, ready and live green, late coral). Same rule as src/feedback.js statusTone. */
  function tone(p, today) {
    var s = p && p.status;
    if (s === 'published') return 'live';
    if (today && p.scheduled_date && p.scheduled_date < today) return 'late';
    return s === 'feedback' ? 'changes' : s === 'review' ? 'waiting' : s === 'approved' || s === 'scheduled' ? 'ready' : 'draft';
  }
  /* ---- 1.9.32: the post screen in tabs, one main button, the rest behind the ... menu ---- */
  var NEXT = { draft: [['review', 'Send for approval']], review: [['approved', 'Client approved'], ['feedback', 'Client asked for changes'], ['draft', 'Back to draft']],
    feedback: [['review', 'Send for approval again'], ['draft', 'Back to draft']], approved: [['scheduled', 'Schedule'], ['published', 'Mark published'], ['draft', 'Back to draft']],
    scheduled: [['published', 'Mark published'], ['approved', 'Back to approved']], published: [] };
  var OWN = { draft: [['scheduled', 'Schedule'], ['published', 'Mark published']], scheduled: [['published', 'Mark published'], ['draft', 'Back to draft']], published: [] };
  OWN.review = OWN.feedback = OWN.approved = [['scheduled', 'Schedule'], ['published', 'Mark published'], ['draft', 'Back to draft']];
  function tabs(p) {
    if (!p || !p.id) return ['post', 'preview', 'details'];
    var t = ['post', 'preview', 'details'];
    if (p.status === 'published') t.unshift('results');
    if (!(p.status === 'published' && p.logged)) t.push('comments');
    t.push('history');
    return t;
  }
  function firstTab(p) { return p && p.id && p.status === 'published' ? 'results' : 'post'; }
  function tabOk(p, t) { return tabs(p).indexOf(t) >= 0 ? t : firstTab(p); }
  function timed(p) { return !!(p.scheduled_date && p.post_time); }
  function canPub(p, o) { if (!p.id || p.status === 'published' || (o && o.canPublish === false)) return false; return !p.client_id || p.status === 'approved' || p.status === 'scheduled'; }
  function primary(p, o) {
    if (!p || !p.id) return { act: 'add', label: 'Add post' };
    var s = p.status;
    if (s === 'published') return null;
    if (p.client_id) {
      if (s === 'draft') return { act: 'move', to: 'review', label: 'Send for approval' };
      if (s === 'feedback') return { act: 'move', to: 'review', label: 'Send for approval again' };
      if (s === 'review') return { act: 'approve', label: 'Client approved' };
    }
    if (s !== 'scheduled' && timed(p)) return { act: 'move', to: 'scheduled', label: 'Schedule' };
    return canPub(p, o) ? { act: 'publish', label: 'Publish now' } : { act: 'manual', label: 'Mark published' };
  }
  function menu(p, o) {
    if (!p || !p.id) return [];
    var main = primary(p, o) || {}, out = [], moves = (p.client_id ? NEXT : OWN)[p.status] || [];
    moves.forEach(function (m) {
      if (m[0] === 'approved' && p.status === 'review') return;   /* the main button logs how the client said yes */
      if (m[0] === 'published') { if (main.act !== 'manual') out.push({ act: 'manual', label: 'Mark published by hand' }); return; }
      if (main.act === 'move' && main.to === m[0]) return;
      out.push({ act: 'move', to: m[0], label: m[1] });
    });
    if (main.act !== 'publish' && canPub(p, o)) out.push({ act: 'publish', label: 'Publish now' });
    if (p.client_id && p.status === 'review') out.push({ act: 'link', label: 'Get approval link' });
    out.push({ act: 'copy', label: 'Copy post' });
    if (p.status === 'draft') out.push({ act: 'delete', label: 'Delete' });
    if (p.status === 'published') out.push({ act: 'remove', label: 'Remove from UNS' });
    return out;
  }
  var NOTES = { saving: 'Saving…', saved: 'Saved', retry: 'Not saved, retrying', offline: 'Not saved, no connection. It saves when you are back online.', waiting: 'Saved on this phone. Sends when the signal is back.' };
  function saveNote(k) { return NOTES[k] || ''; }
  window.UNSEditor = { photoOf: photoOf, tabs: tabs, firstTab: firstTab, tabOk: tabOk, primary: primary, menu: menu, saveNote: saveNote, tone: tone, sections: sections, summary: summary, listOrder: listOrder, rowLine: rowLine, groupLine: groupLine, dateChip: dateChip, postsSummary: postsSummary, focusLine: focusLine, liveShown: liveShown, bucket: bucket, ownerKey: ownerKey, postsOf: postsOf, peopleTabs: peopleTabs, whoOk: whoOk, avatar: avatar, personLine: personLine };
})();
