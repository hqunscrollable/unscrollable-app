/* Save to UNS (1.9.10): puts a "Save to UNS" button on every LinkedIn post. Built with DOM calls only, so nothing on the page can run in it. */
(function () {
  var X = window.UNSExtract; if (!X) return;
  var DONE = 'data-uns-save';
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function say(box, text, kind) { box.querySelector('.uns-msg') && box.querySelector('.uns-msg').remove(); var m = mk('span', 'uns-msg' + (kind ? ' ' + kind : ''), text); box.appendChild(m); return m; }
  function picker(box, post, people) {
    var row = mk('span', 'uns-pick'), sel = mk('select'), go = mk('button', 'uns-btn', 'Save');
    sel.appendChild(new Option('Whose post?', ''));
    (people.founders || []).forEach(function (f) { sel.appendChild(new Option(f, 'f:' + f)); });
    (people.clients || []).forEach(function (c) { sel.appendChild(new Option(c.name, 'c:' + c.id)); });
    go.type = 'button';
    go.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var v = sel.value; if (!v) return;
      row.remove(); send(box, post, v.indexOf('f:') === 0 ? { for_founder: v.slice(2) } : { client_id: v.slice(2) });
    });
    row.appendChild(sel); row.appendChild(go); box.appendChild(row);
  }
  function send(box, post, whose) {
    var b = box.querySelector('.uns-btn'); b.disabled = true; b.textContent = 'Saving...';
    chrome.runtime.sendMessage({ type: 'save', post: post, whose: whose || null }, function (r) {
      b.disabled = false; b.textContent = 'Save to UNS';
      if (!r) { say(box, 'Could not save. Reload the page and try again.', 'bad'); return; }
      if (r.error) { say(box, r.error, 'bad'); return; }
      if (r.needs_whose) { say(box, 'Whose post is this?'); picker(box, post, r.people || {}); return; }
      var bits = [r.created ? 'Saved' : 'Already in UNS'];
      if (r.images) bits.push(r.images + (r.images === 1 ? ' image' : ' images'));
      if (r.missed) bits.push(r.missed + ' image' + (r.missed === 1 ? '' : 's') + ' to paste in the app');
      if (!post.text) bits.push('no text found, paste it in the app');
      b.textContent = 'Saved'; b.classList.add('done');
      say(box, bits.join(', ') + '.', r.missed || !post.text ? 'warn' : 'good');
    });
  }
  function add(el) {
    if (el.hasAttribute(DONE)) return; el.setAttribute(DONE, '1');
    var box = mk('div', 'uns-save'), b = mk('button', 'uns-btn', 'Save to UNS');
    b.type = 'button'; b.title = 'Save this post, its text and images to the UNS app';
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      b.disabled = true; b.textContent = 'Reading...';
      X.readFull(el).then(function (post) {
        b.disabled = false; b.textContent = 'Save to UNS';
        if (!post) { say(box, 'Could not find this post\'s link. Open the post on its own page and try there.', 'bad'); return; }
        send(box, post, null);
      });
    });
    box.appendChild(b);
    place(el, box);
  }
  /* On its own line just under Like, Comment, Repost, so it never covers LinkedIn's counts. If that row cannot be found, the corner. */
  var LIKE = /^like$/i, REPOST = /^repost$/i;
  function place(el, box) {
    var bs = Array.prototype.slice.call(el.querySelectorAll('button, a, [role=button]')), txt = function (x) { return (x.innerText || '').trim(); };
    var like = bs.filter(function (x) { return LIKE.test(txt(x)); })[0], rep = bs.filter(function (x) { return REPOST.test(txt(x)); })[0];
    if (like && rep) {
      var row = like.parentElement; while (row && row !== el && !row.contains(rep)) row = row.parentElement;
      if (row && row !== el) {
        var host = row, full = el.getBoundingClientRect().width - 8;
        while (host.parentElement && host.parentElement !== el && host.getBoundingClientRect().width < full) host = host.parentElement;
        if (host.parentElement) { box.classList.add('inline'); host.parentElement.insertBefore(box, host.nextSibling); return; }
      }
    }
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.appendChild(box);
  }
  var t = null;
  function scan() { t = null; X.findPosts(document).forEach(add); }
  new MutationObserver(function () { if (!t) t = setTimeout(scan, 600); }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
