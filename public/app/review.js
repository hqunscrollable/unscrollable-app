/* Client approval page (1.8.4, redesigned in 1.8.5). No sign-in: the link in the address is the only credential.
   Everything from the server is added with textContent, never as HTML, so nothing a person typed can run as code.
   The post is shown with the same LinkedIn feed card the team sees (feed.js): text cut at 3 lines with a working "see more", images, PDF carousel. */
(function () {
  var token = location.pathname.split('/').pop();
  var app = document.getElementById('app');
  var D = null, busy = false, quote = '', open = '', size = window.innerWidth < 600 ? 'phone' : 'desktop';
  var saved = ''; try { saved = localStorage.getItem('uns_review_name') || ''; } catch (e) { /* private mode */ }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else if (k === 'on') Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); }); else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function api(method, path, body) {
    return fetch('/app/api/review/' + token + path, { method: method, headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw { status: 0, message: 'No connection. Check your internet and try again.' }; })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { j.status = r.status; j.message = j.error || 'Something went wrong. Try again.'; throw j; } return j; }); });
  }
  function when(iso) { try { return new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function plan(p) { if (!p) return ''; try { var d = new Date(p.date + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); return d + (p.time ? ', ' + p.time : '') + (p.tz ? ' (' + p.tz.split('/').pop().replace(/_/g, ' ') + ')' : ''); } catch (e) { return p.date; } }
  function hoursLeft(iso) { var h = Math.floor((Date.parse(iso) - Date.now()) / 3600000); return h >= 1 ? h + ' more hour' + (h === 1 ? '' : 's') : 'less than an hour'; }
  function message(title, text) { app.textContent = ''; app.appendChild(el('div', { 'class': 'card hero' }, [el('h1', { text: title }), el('p', { 'class': 'mute', text: text })])); }

  /* ---- the decision, always first ---- */
  function hero() {
    var steps = [['draft', 'Draft'], ['open', 'Your turn'], ['approved', 'Approved'], ['scheduled', 'Scheduled'], ['live', 'Live']];
    var cur = D.state === 'open' ? 'open' : D.state === 'approved' ? 'approved' : 'draft';
    var title = D.state === 'open' ? 'Draft ' + D.draft + ' needs your yes' : D.state === 'approved' ? 'Approved. Thank you, ' + D.approved.by + '.' : 'We are making your changes';
    var lead = D.state === 'open' ? 'Read the post the way it will look on LinkedIn, then approve it or tell us what to change.' : D.state === 'approved' ? 'We will schedule it and publish it as planned.' : 'We will send you a new link when the next draft is ready.';
    var meta = [D.ref, 'Draft ' + D.draft, D.planned ? 'Planned ' + plan(D.planned) : null, D.state === 'open' ? 'Link works for ' + hoursLeft(D.expires_at) : null].filter(Boolean).join('  ·  ');
    var replies = D.comments.filter(function (c) { return c.side === 'us'; });
    var lastReply = replies[replies.length - 1];
    return el('section', { 'class': 'card hero state-' + D.state }, [
      el('ol', { 'class': 'steps', 'aria-label': 'Where this post is' }, steps.map(function (s) { return el('li', { 'class': s[0] === cur ? 'on' : '', 'aria-current': s[0] === cur ? 'step' : 'false', text: s[1] }); })),
      el('h1', { text: title }), el('p', { 'class': 'lead', text: lead }), el('p', { 'class': 'meta', text: meta }),
      lastReply ? el('div', { 'class': 'reply-note' }, [el('b', { text: 'Our latest reply: ' }), lastReply.text]) : null
    ]);
  }
  /* 1.9.20: a Download button for each creative (one when there is only one) */
  function downloads(files, urlOf) {
    if (!files.length) return null;
    var imgs = 0;
    return el('div', { 'class': 'dlrow', role: 'group', 'aria-label': 'Download the creative' }, files.map(function (f) {
      var label = files.length === 1 ? (f.kind === 'pdf' ? 'Download the PDF' : 'Download the image') : (f.kind === 'pdf' ? 'Download the PDF' : 'Download image ' + (++imgs));
      return el('a', { 'class': 'btn dl', href: urlOf(f), download: '', text: label });
    }));
  }
  function feed() {
    var box = el('section', { 'class': 'feedwrap', 'aria-label': 'How it will look on LinkedIn' });
    var bar = el('div', { 'class': 'feedbar' }, [el('h2', { text: 'How it will look on LinkedIn' }), el('div', { 'class': 'seg', role: 'group', 'aria-label': 'Screen size' }, [['phone', 'Phone'], ['desktop', 'Desktop']].map(function (s) {
      return el('button', { type: 'button', 'aria-pressed': String(size === s[0]), text: s[1], on: { click: function () { size = s[0]; view(); } } });
    }))]);
    box.appendChild(bar);
    var marks = D.comments.filter(function (c) { return !c.parent_id && c.quote && !c.resolved; }).map(function (c) { return c.quote; });
    if (window.UNSFeed) box.appendChild(window.UNSFeed.card({ name: D.who, photo: D.who_photo, headline: D.who_headline, sub: 'Now', body: D.body, marks: marks, textId: 'postText', files: D.files || [], urlOf: function (f) { return '/app/api/review/' + token + '/files/' + f.id; }, comments: window.UNSFeed.commentList(D.first_comment, D.comment_plan), size: size }));
    var dl = downloads(D.files || [], function (f) { return '/app/api/review/' + token + '/files/' + f.id + '?download=1'; });
    if (dl) box.appendChild(dl);
    if (D.state === 'open') box.appendChild(el('p', { 'class': 'hint', text: 'Tip: tap "see more" to read it all. To comment on exact words, select them first.' }));
    return box;
  }

  /* ---- comments ---- */
  function comment(c, replies) {
    var by = el('div', { 'class': 'by' }, [c.by + ' · draft ' + c.draft + ' · ' + when(c.at), c.resolved ? el('span', { 'class': 'tag', text: 'Resolved' }) : null]);
    return el('div', { 'class': 'cm' + (c.side === 'us' ? ' us' : '') }, [by, c.quote ? el('div', { 'class': 'q', text: c.quote }) : null, el('div', { 'class': 't', text: c.text })].concat((replies || []).map(function (r) { return el('div', { 'class': 'reply' }, [comment(r)]); })));
  }
  function thread(c) {
    var replies = D.comments.filter(function (r) { return r.parent_id === c.id; }), t = el('div', { 'class': 'thread' }, [comment(c, replies)]);
    if (!c.resolved) {
      var ta = el('textarea', { 'aria-label': 'Reply', placeholder: 'Reply', maxlength: '500', rows: '2' }), err = el('div', { 'class': 'err' });
      t.appendChild(el('div', {}, [ta, err, el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { type: 'button', text: 'Send reply', on: { click: function () { send({ text: ta.value, parent_id: c.id, name: saved }, err); } } })])]));
    }
    return t;
  }
  function send(body, errBox) {
    if (busy) return; if (!String(body.text).trim()) { errBox.textContent = 'Write your comment first.'; return; }
    busy = true; errBox.textContent = '';
    api('POST', '/comments', body).then(function () { busy = false; quote = ''; open = ''; return load(); }).catch(function (e) { busy = false; errBox.textContent = e.message; });
  }
  /* 1.9.5: the comments planned for after the post goes live. The client approves them with the post. Shown as text only. */
  function planCard() {
    var list = D.comment_plan || []; if (!list.length) return null;
    var after = function (m) { return m === 0 ? 'as it goes live' : m < 60 ? m + ' min after it goes live' : (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : (m / 60) + ' h') + ' after it goes live'; };
    var box = el('section', { 'class': 'card' }, [el('h2', { text: 'Planned comments' }), el('p', { 'class': 'mute', text: 'These go under the post after it is live. Approving the draft approves these too.' + (D.comments_auto ? ' If LinkedIn allows it, we post each one ourselves from your LinkedIn when it is due. If not, we remind you.' : '') })]);
    list.forEach(function (c) { box.appendChild(el('div', { 'class': 'cm' }, [el('div', { 'class': 'by', text: 'Comment ' + c.n + ' · ' + after(c.after_min) + (c.pin ? ' · pinned' : '') }), el('div', { 'class': 't', text: c.text })])); });
    return box;
  }
  function comments() {
    var tops = D.comments.filter(function (c) { return !c.parent_id; });
    var box = el('section', { 'class': 'card' }, [el('h2', { text: 'Comments' + (tops.length ? ' (' + tops.length + ')' : '') })]);
    if (!tops.length) box.appendChild(el('p', { 'class': 'mute', text: 'No comments yet.' }));
    tops.forEach(function (c) { box.appendChild(thread(c)); });
    if (open === 'comment') {
      var ta = el('textarea', { id: 'cmText', 'aria-label': 'Your comment', maxlength: '500', placeholder: 'Your comment' }), nm = el('input', { id: 'cmName', 'aria-label': 'Your name', placeholder: 'Your name', value: saved, maxlength: '80', autocomplete: 'name' }), err = el('div', { 'class': 'err' });
      box.appendChild(el('div', { 'class': 'thread' }, [quote ? el('div', { 'class': 'sel', text: 'On: ' + quote }) : el('div', { 'class': 'mute', text: 'General comment. To comment on exact words, select them in the post first.' }), ta, nm, err,
        el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { type: 'button', 'class': 'pri', text: 'Send comment', on: { click: function () { remember(nm.value); send({ text: ta.value, quote: quote || null, name: nm.value }, err); } } }), el('button', { type: 'button', text: 'Cancel', on: { click: function () { open = ''; quote = ''; view(); } } })])]));
    } else box.appendChild(el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { type: 'button', id: 'cmBtn', text: quote ? 'Comment on the selected words' : 'Add a comment', on: { click: function () { open = 'comment'; view(); var t = document.getElementById('cmText'); if (t) t.focus(); } } })]));
    return box;
  }

  /* ---- the answer ---- */
  function answerForm() {
    var nm2 = el('input', { id: 'anName', 'aria-label': 'Your name', placeholder: 'Your name', value: saved, maxlength: '80', autocomplete: 'name' }), note = el('textarea', { id: 'anNote', 'aria-label': 'What should change', maxlength: '500', placeholder: 'What should we change?' }), e2 = el('div', { 'class': 'err' });
    return el('section', { 'class': 'card answer' }, [el('h2', { text: open === 'approve' ? 'Approve draft ' + D.draft : 'Ask for changes' }),
      open === 'approve' ? el('p', { 'class': 'mute', text: 'This approves the text and the images or PDF exactly as shown above.' }) : note,
      el('label', { 'for': 'anName', text: 'Your name' }), nm2, e2,
      el('div', { 'class': 'row', style: 'margin-top:10px' }, [el('button', { type: 'button', 'class': 'pri', text: open === 'approve' ? 'Yes, approve this draft' : 'Send changes', on: { click: function () { answer(open, nm2.value, note.value, e2); } } }), el('button', { type: 'button', text: 'Back', on: { click: function () { open = ''; view(); } } })])]);
  }
  function view() {
    app.textContent = '';
    app.appendChild(hero());
    app.appendChild(feed());
    var pc = planCard(); if (pc) app.appendChild(pc);
    if (D.state === 'open' && (open === 'approve' || open === 'changes')) app.appendChild(answerForm());
    app.appendChild(comments());
    if (D.state === 'open' && open !== 'approve' && open !== 'changes')
      app.appendChild(el('div', { 'class': 'actions' }, [el('div', { 'class': 'in' }, [
        el('button', { type: 'button', text: 'Ask for changes', on: { click: function () { open = 'changes'; view(); var a = document.querySelector('.answer'); if (a) a.scrollIntoView({ behavior: 'smooth' }); } } }),
        el('button', { type: 'button', 'class': 'pri', text: 'Approve draft ' + D.draft, on: { click: function () { open = 'approve'; view(); var a = document.querySelector('.answer'); if (a) a.scrollIntoView({ behavior: 'smooth' }); } } })])]));
  }
  function remember(n) { saved = String(n || '').trim().slice(0, 80); try { localStorage.setItem('uns_review_name', saved); } catch (e) { /* ignore */ } }
  function answer(kind, name, note, errBox) {
    if (busy) return; remember(name);
    if (kind === 'changes' && String(note).trim().length < 3) { errBox.textContent = 'Tell us what to change.'; return; }
    busy = true; errBox.textContent = '';
    api('POST', kind === 'approve' ? '/approve' : '/changes', kind === 'approve' ? { name: name } : { name: name, note: note })
      .then(function () { busy = false; open = ''; window.scrollTo(0, 0); return load(); }).catch(function (e) { busy = false; if (e.status === 409 || e.status === 410) { load(); } else errBox.textContent = e.message; });
  }
  /* remember the words the reader selects, so the comment can point at them */
  document.addEventListener('selectionchange', function () {
    var s = window.getSelection(), pt = document.getElementById('postText');
    if (!s || !pt || s.isCollapsed || !pt.contains(s.anchorNode) || !pt.contains(s.focusNode)) return;
    var t = s.toString().trim(); if (t && t.length <= 300) { quote = t; var b = document.getElementById('cmBtn'); if (b) b.textContent = 'Comment on the selected words'; }
  });

  function load() {
    return api('GET', '').then(function (d) { if (d.space && /^\/app\/c\/#post=po_[0-9a-f]+$/.test(d.space)) { location.replace(d.space); return; } D = d; view(); })   /* 1.9.13: signed in as this client: open it in her space */.catch(function (e) {
      if (e.status === 410) message(e.state === 'expired' ? 'This link has expired' : e.state === 'revoked' ? 'This link was switched off' : 'There is a newer draft', e.message);
      else if (e.status === 429) message('Too many tries', e.message);
      else if (e.status === 404) message('This link is not valid', 'Check that you copied the whole link, or ask us to send it again.');
      else message('We could not load this', e.message || 'Try again in a moment.');
    });
  }
  load();
})();
