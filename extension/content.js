/* Save to UNS (1.9.10, Inspiration since 1.9.12): puts "Save to UNS" and "Inspiration" under every LinkedIn post.
   Built with DOM calls only, so nothing on the page can run in it. */
(function () {
  var X = window.UNSExtract; if (!X) return;
  var DONE = 'data-uns-save';
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function say(box, text, kind) { box.querySelector('.uns-msg') && box.querySelector('.uns-msg').remove(); var m = mk('span', 'uns-msg' + (kind ? ' ' + kind : ''), text); box.appendChild(m); return m; }
  function picker(box, post, people) {
    if (box.querySelector('.uns-pick')) return;
    var row = mk('span', 'uns-pick'), sel = mk('select'), go = mk('button', 'uns-btn', 'Save');
    sel.appendChild(new Option('Whose post?', ''));
    sel.appendChild(new Option('Inspiration', 'i:'));   /* 1.9.12.2: always a choice, at the top */
    (people.founders || []).forEach(function (f) { sel.appendChild(new Option(f, 'f:' + f)); });
    (people.clients || []).forEach(function (c) { sel.appendChild(new Option(c.name, 'c:' + c.id)); });
    go.type = 'button';
    go.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var v = sel.value; if (!v) return;
      row.remove();
      if (v === 'i:') { send(box, 'inspire', post); return; }
      send(box, 'save', post, v.indexOf('f:') === 0 ? { for_founder: v.slice(2) } : { client_id: v.slice(2) });
    });
    row.appendChild(sel); row.appendChild(go); box.appendChild(row);
  }
  function summary(r, post) {
    var bits = [];
    if (r.inspiration) bits.push(r.stranger ? 'Not one of us, so it went to Inspiration' : (r.created ? 'Saved to Inspiration' : 'Already in Inspiration'));
    else bits.push(r.created ? 'Saved' : 'Already in UNS');
    if (r.images) bits.push(r.images + (r.images === 1 ? ' image' : ' images'));
    if (r.missed) bits.push(r.missed + ' image' + (r.missed === 1 ? '' : 's') + ' to paste in the app');
    if (!post.text) bits.push('no text found');
    return bits.join(', ') + '.';
  }
  function send(box, type, post, whose) {
    var b = box.querySelector(type === 'inspire' ? '.uns-btn.alt' : '.uns-btn.main'), label = b.textContent;
    b.disabled = true; b.textContent = 'Saving...';
    chrome.runtime.sendMessage({ type: type, post: post, whose: whose || null }, function (r) {
      b.disabled = false; b.textContent = label;
      if (!r) { say(box, 'Could not save. Reload the page and try again.', 'bad'); return; }
      if (r.error) { say(box, r.error, 'bad'); return; }
      b.textContent = r.inspiration ? 'In Inspiration' : 'Saved'; b.classList.add('done');
      say(box, summary(r, post), r.missed || !post.text ? 'warn' : 'good');
      if (r.stranger) picker(box, post, r.people || {});
    });
  }
  function button(box, el, cls, text, title, type) {
    var b = mk('button', 'uns-btn ' + cls, text); b.type = 'button'; b.title = title;
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      b.disabled = true; var was = b.textContent; b.textContent = 'Reading...';
      X.readFull(el).then(function (post) {
        b.disabled = false; b.textContent = was;
        if (!post) { say(box, 'Could not find this post\'s link. Open the post on its own page and try there.', 'bad'); return; }
        send(box, type, post, null);
      });
    });
    box.appendChild(b);
  }
  function add(el) {
    if (el.hasAttribute(DONE)) return; el.setAttribute(DONE, '1');
    var box = mk('div', 'uns-save');
    button(box, el, 'alt', 'Inspiration', 'Save this post to Inspiration in the UNS app: a post we like, from anyone', 'inspire');
    button(box, el, 'main', 'Save to UNS', 'Save this post as one of ours or a client\'s, with its text and images', 'save');
    place(el, box);
  }
  /* On its own line just under Like, Comment, Repost, so it never covers LinkedIn's counts. If that row cannot be found, the end of the post. */
  function place(el, box) {
    var bs = Array.prototype.slice.call(el.querySelectorAll('button, a, [role=button]')), txt = function (x) { return (x.innerText || '').trim(); }, lab = function (x) { return x.getAttribute('aria-label') || ''; };
    var like = bs.filter(function (x) { return X.isLikeButton(txt(x), lab(x)); })[0], rep = bs.filter(function (x) { return X.isRepostButton(txt(x), lab(x)); })[0];
    if (like && rep) {
      var row = like.parentElement; while (row && row !== el && !row.contains(rep)) row = row.parentElement;
      if (row && row !== el) {
        var host = row, full = el.getBoundingClientRect().width - 8;
        while (host.parentElement && host.parentElement !== el && host.getBoundingClientRect().width < full) host = host.parentElement;
        if (host.parentElement) { box.classList.add('inline'); host.parentElement.insertBefore(box, host.nextSibling); return; }
      }
    }
    box.classList.add('inline'); el.appendChild(box);   /* no action row found: the end of the post, on its own line, never over it */
  }
  /* ---- 1.9.27: a bar at the top on two pages: Post analytics (save its numbers) and a profile's Activity (save every post) ---- */
  var bar = null;
  function whosePicker(holder, people, then) {
    holder.querySelectorAll('.uns-pick').forEach(function (x) { x.remove(); });
    var row = mk('span', 'uns-pick'), sel = mk('select'), go = mk('button', 'uns-btn', 'Save');
    sel.appendChild(new Option('Whose posts?', ''));
    (people.founders || []).forEach(function (f) { sel.appendChild(new Option(f, 'f:' + f)); });
    (people.clients || []).forEach(function (c) { sel.appendChild(new Option(c.name, 'c:' + c.id)); });
    go.type = 'button';
    go.addEventListener('click', function (e) {
      e.preventDefault(); var v = sel.value; if (!v) return; row.remove();
      then(v.indexOf('f:') === 0 ? { for_founder: v.slice(2) } : { client_id: v.slice(2) });
    });
    row.appendChild(sel); row.appendChild(go); holder.appendChild(row);
  }
  var LABELS = { impressions: 'impressions', members_reached: 'reached', profile_views: 'profile viewers', followers_gained: 'new followers', reactions: 'reactions', comments: 'comments', reposts: 'reposts', saves: 'saves', sends: 'sends' };
  function analyticsBar(box) {
    var b = mk('button', 'uns-btn main', 'Save numbers to UNS'); b.type = 'button';
    b.title = 'Save this post\'s numbers to the UNS app. Saving again later keeps both, so you see it grow.';
    function go(whose) {
      var url = X.analyticsPostUrl(location.href);
      if (!url) { say(box, 'Could not find this post\'s link on the page.', 'bad'); return; }
      var main = document.querySelector('main') || document.body;
      b.disabled = true; b.textContent = 'Saving...';
      chrome.runtime.sendMessage({ type: 'numbers', url: url, text: (main.innerText || '').slice(0, 40000), whose: whose || null }, function (r) {
        b.disabled = false; b.textContent = 'Save numbers to UNS';
        if (!r) { say(box, 'Could not save. Reload the page and try again.', 'bad'); return; }
        if (r.needs_whose) { say(box, 'Whose post is this?', 'warn'); whosePicker(box, r.people || {}, go); return; }
        if (r.error) { say(box, r.error, 'bad'); return; }
        var n = r.numbers || {}, got = Object.keys(LABELS).filter(function (k) { return n[k] !== null && n[k] !== undefined; });
        b.textContent = 'Saved'; b.classList.add('done');
        say(box, (r.created ? 'Added this post to UNS with ' : 'Saved ') + got.length + ' numbers' + (n.impressions != null ? ' (' + n.impressions.toLocaleString() + ' impressions)' : '') + '.' + (r.created ? ' Tap Save to UNS on the post itself to add its full text and images.' : ''), 'good');
      });
    }
    b.addEventListener('click', function (e) { e.preventDefault(); go(null); });
    box.appendChild(b);
  }
  /* 1.9.27: every post on the page saved as ours. 1.9.51: or all of them to Inspiration, for a profile or company page we like. */
  function activityBar(box, inspiring) {
    var label = inspiring ? 'Save all to Inspiration' : 'Save all posts on this page';
    var b = mk('button', 'uns-btn ' + (inspiring ? 'alt' : 'main'), label); b.type = 'button';
    b.title = inspiring ? 'Save every post on this page to Inspiration, with text and images. Scroll down for older posts and press again.'
      : 'Save every post on this page to UNS, with text and images. Scroll down for older posts and press again. Posts already in UNS are skipped.';
    var seen = {}, whose = null;
    function run() {
      var list = X.findPosts(document), i = 0, c = { saved: 0, had: 0, other: 0, failed: 0, missed: 0 };
      b.disabled = true;
      function next() {
        if (i >= list.length) {
          b.disabled = false; b.textContent = label;
          var bits = [c.saved + (inspiring ? ' saved to Inspiration' : ' saved')];
          if (c.had) bits.push(c.had + (inspiring ? ' already there' : ' already in UNS')); if (c.other) bits.push(c.other + ' by someone else, skipped');
          if (c.failed) bits.push(c.failed + ' could not be saved'); if (c.missed) bits.push(c.missed + ' images to add in the app');
          say(box, bits.join(', ') + '. Scroll down for older posts and press again.', c.failed ? 'warn' : 'good');
          return;
        }
        var el = list[i];
        b.textContent = 'Saving ' + (i + 1) + ' of ' + list.length + '...';
        X.readFull(el).then(function (post) {
          if (!post || seen[post.url]) { i++; next(); return; }
          if (!X.byPageOwner(post, location.href)) { c.other++; seen[post.url] = 1; i++; next(); return; }
          chrome.runtime.sendMessage({ type: inspiring ? 'inspire' : 'saveone', post: post, whose: whose }, function (r) {
            if (r && r.needs_whose) {
              b.textContent = 'Waiting for you...';
              say(box, 'Whose posts are these? Pick once and the rest follow.', 'warn');
              whosePicker(box, r.people || {}, function (w) { whose = w; next(); });
              return;
            }
            if (!r || r.error) c.failed++;
            else { seen[post.url] = 1; if (r.created) c.saved++; else c.had++; c.missed += r.missed || 0; }
            i++; next();
          });
        });
      }
      next();
    }
    b.addEventListener('click', function (e) { e.preventDefault(); run(); });
    box.appendChild(b);
  }
  /* ---- 1.9.37: Post performance page: one press fills the numbers of every post in the table. It presses Load more by itself, then sends the rows. ---- */
  function perfTable() {
    var ts = Array.prototype.slice.call(document.querySelectorAll('table')).filter(function (t) { return t.querySelector('th') && t.querySelector('tbody tr'); });
    ts.sort(function (a, b) { return b.querySelectorAll('tbody tr').length - a.querySelectorAll('tbody tr').length; });
    return ts[0] || null;
  }
  function perfRows(table) {
    var head = Array.prototype.slice.call(table.querySelectorAll('th')).map(function (h) { return (h.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 100); });
    var rows = [], skipped = 0;
    Array.prototype.slice.call(table.querySelectorAll('tbody tr')).forEach(function (tr) {
      var href = null, links = tr.querySelectorAll('a[href]');
      for (var i = 0; i < links.length && !href; i++) if (X.analyticsPostUrl(links[i].href)) href = links[i].href;
      var row = X.rowFrom(href, Array.prototype.slice.call(tr.querySelectorAll('td')).map(function (td) { return td.innerText || ''; }));
      if (row) rows.push(row); else skipped++;
    });
    return { head: head, rows: rows, skipped: skipped };
  }
  function loadMoreButton() {
    var bs = Array.prototype.slice.call(document.querySelectorAll('button, [role=button]'));
    return bs.filter(function (x) { return X.isLoadMore(x.innerText || x.getAttribute('aria-label') || ''); })[0] || null;
  }
  function performanceBar(box) {
    var b = mk('button', 'uns-btn main', 'Save all numbers to UNS'); b.type = 'button';
    b.title = 'Fill the numbers of every post in this table. It presses Load more by itself first. Posts that are not in UNS are skipped.';
    function finish(label) { b.disabled = false; b.textContent = label || 'Save all numbers to UNS'; }
    function send(t) {
      var parts = X.chunk(t.rows, 25), answers = [], i = 0;
      if (!parts.length) { finish(); say(box, 'No posts with numbers found in the table.', 'warn'); return; }
      (function next() {
        if (i >= parts.length) {
          var sum = X.addUp(answers); finish('Saved');
          b.classList.add('done');
          var bits = [sum.updated + ' posts updated'];
          if (sum.not_found) bits.push(sum.not_found + ' not in UNS, skipped');
          if (sum.not_live) bits.push(sum.not_live + ' not live in UNS, skipped');
          if (sum.bad || sum.empty || t.skipped) bits.push((sum.bad + sum.empty + t.skipped) + ' rows without a link or numbers');
          if (sum.failed) bits.push(sum.failed + ' groups could not be saved, press again');
          say(box, bits.join(', ') + '.', sum.failed ? 'warn' : 'good');
          return;
        }
        b.textContent = 'Saving ' + Math.min(i * 25 + 25, t.rows.length) + ' of ' + t.rows.length + '...';
        chrome.runtime.sendMessage({ type: 'bulknumbers', head: t.head, rows: parts[i] }, function (r) {
          answers.push(r || { error: 'no answer' }); i++; next();
        });
      })();
    }
    function run() {
      var st = { presses: 0, still: 0, last: -1 };
      b.disabled = true; say(box, 'Loading every post in the table...', '');
      (function step() {
        var table = perfTable();
        if (!table) { finish(); say(box, 'Could not find the posts table on this page. Wait for it to load and press again.', 'bad'); return; }
        var count = table.querySelectorAll('tbody tr').length, btn = loadMoreButton(), r = X.nextLoad(st, count, !!btn);
        st = r.st;
        if (r.press) { b.textContent = 'Loading more... ' + count + ' posts'; btn.click(); setTimeout(step, 1200); return; }
        send(perfRows(table));
      })();
    }
    b.addEventListener('click', function (e) { e.preventDefault(); run(); });
    box.appendChild(b);
  }
  function pageBar() {
    var kind = X.pageKind(location.href);
    if (bar && bar.getAttribute('data-kind') === kind && bar.getAttribute('data-at') === location.pathname) return;
    if (bar) { bar.remove(); bar = null; }
    if (!kind) return;
    bar = mk('div', 'uns-save uns-bar'); bar.setAttribute('data-kind', kind); bar.setAttribute('data-at', location.pathname);
    if (kind === 'analytics') analyticsBar(bar); else if (kind === 'performance') performanceBar(bar); else { if (kind === 'activity') activityBar(bar); activityBar(bar, true); }
    document.body.appendChild(bar);
  }
  var t = null;
  function scan() { t = null; pageBar(); X.findPosts(document).forEach(add); }
  new MutationObserver(function () { if (!t) t = setTimeout(scan, 600); }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
