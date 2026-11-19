/* Client approval page (1.8.4). No sign-in: the link in the address is the only credential.
   Everything from the server is added with textContent, never as HTML, so nothing a person typed can run as code. */
(function () {
  var token = location.pathname.split('/').pop();
  var app = document.getElementById('app');
  var D = null, busy = false, quote = '', open = '';   /* open: '', 'approve', 'changes', 'comment' */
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

  function message(title, text) { app.textContent = ''; app.appendChild(el('div', { 'class': 'card' }, [el('h1', { text: title }), el('p', { 'class': 'mute', text: text })])); }

  /* the post text, with the highlighted words of open comments marked */
  function postText() {
    var box = el('div', { 'class': 'post', id: 'postText' }), text = D.body, spans = [];
    D.comments.forEach(function (c) { if (!c.parent_id && c.quote && !c.resolved) { var i = text.indexOf(c.quote); if (i >= 0) spans.push([i, i + c.quote.length]); } });
    spans.sort(function (a, b) { return a[0] - b[0]; });
    var pos = 0;
    spans.forEach(function (s) { if (s[0] < pos) return; if (s[0] > pos) box.appendChild(document.createTextNode(text.slice(pos, s[0]))); box.appendChild(el('mark', { text: text.slice(s[0], s[1]) })); pos = s[1]; });
    if (pos < text.length) box.appendChild(document.createTextNode(text.slice(pos)));
    return box;
  }
  function comment(c, replies) {
    var by = el('div', { 'class': 'by' }, [c.by + ' · draft ' + c.draft + ' · ' + when(c.at), c.resolved ? el('span', { 'class': 'tag', text: 'Resolved' }) : null]);
    return el('div', { 'class': 'cm' }, [by, c.quote ? el('div', { 'class': 'q', text: c.quote }) : null, el('div', { 'class': 't', text: c.text })].concat((replies || []).map(function (r) { return el('div', { 'class': 'reply' }, [comment(r)]); })));
  }
  function thread(c) {
    var replies = D.comments.filter(function (r) { return r.parent_id === c.id; }), t = el('div', { 'class': 'thread' }, [comment(c, replies)]);
    if (!c.resolved) {
      var ta = el('textarea', { 'aria-label': 'Reply', placeholder: 'Reply', maxlength: '500', rows: '2' }), err = el('div', { 'class': 'err' });
      t.appendChild(el('div', {}, [ta, err, el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { text: 'Send reply', on: { click: function () { send({ text: ta.value, parent_id: c.id, name: saved }, err); } } })])]));
    }
    return t;
  }
  function send(body, errBox) {
    if (busy) return; if (!String(body.text).trim()) { errBox.textContent = 'Write your comment first.'; return; }
    busy = true; errBox.textContent = '';
    api('POST', '/comments', body).then(function () { busy = false; quote = ''; open = ''; return load(); }).catch(function (e) { busy = false; errBox.textContent = e.message; });
  }

  function view() {
    app.textContent = '';
    var done = D.state === 'approved', changes = D.state === 'changes';
    app.appendChild(el('h1', { text: 'Post for ' + D.who }));
    app.appendChild(el('div', { 'class': 'chips' }, [el('span', { 'class': 'chip', text: D.ref }), el('span', { 'class': 'chip', text: 'Draft ' + D.draft }), D.planned ? el('span', { 'class': 'chip', text: 'Planned ' + plan(D.planned) }) : null]));
    if (done) app.appendChild(el('div', { 'class': 'banner ok' }, [el('b', { text: 'Approved' }), 'Thank you, ' + D.approved.by + '. We will take it from here.']));
    else if (changes) app.appendChild(el('div', { 'class': 'banner' }, [el('b', { text: 'We have your changes' }), 'We will edit the post and send you a new link.']));
    else app.appendChild(el('div', { 'class': 'banner' }, [el('b', { text: 'Please read this draft' }), 'Approve it, or ask for changes. To comment on a line, select the words first. This link works until ' + when(D.expires_at) + '.']));

    var card = el('div', { 'class': 'card' }, [el('div', { 'class': 'who' }, [el('div', { 'class': 'av', text: (D.who || '?').charAt(0).toUpperCase() }), el('div', {}, [el('b', { text: D.who }), el('div', { 'class': 'mute', text: 'Now' })])]), postText()]);
    if (D.first_comment) card.appendChild(el('div', { 'class': 'fc' }, [el('div', { 'class': 'mute', text: 'First comment' }), el('div', { 'class': 'post', text: D.first_comment })]));
    app.appendChild(card);

    /* comments */
    var tops = D.comments.filter(function (c) { return !c.parent_id; });
    var box = el('div', { 'class': 'card' }, [el('h2', { text: 'Comments' })]);
    if (!tops.length) box.appendChild(el('p', { 'class': 'mute', text: 'No comments yet.' }));
    tops.forEach(function (c) { box.appendChild(thread(c)); });
    if (open === 'comment') {
      var ta = el('textarea', { id: 'cmText', 'aria-label': 'Your comment', maxlength: '500', placeholder: 'Your comment' }), nm = el('input', { id: 'cmName', 'aria-label': 'Your name', placeholder: 'Your name', value: saved, maxlength: '80', autocomplete: 'name' }), err = el('div', { 'class': 'err' });
      box.appendChild(el('div', { 'class': 'thread' }, [quote ? el('div', { 'class': 'sel', text: 'On: ' + quote }) : el('div', { 'class': 'mute', text: 'General comment. To comment on a line, select the words in the post first.' }), ta, nm, err,
        el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { 'class': 'pri', text: 'Send comment', on: { click: function () { remember(nm.value); send({ text: ta.value, quote: quote || null, name: nm.value }, err); } } }), el('button', { text: 'Cancel', on: { click: function () { open = ''; quote = ''; view(); } } })])]));
    } else box.appendChild(el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { text: quote ? 'Comment on the selected words' : 'Add a comment', on: { click: function () { open = 'comment'; view(); var t = document.getElementById('cmText'); if (t) t.focus(); } } })]));
    app.appendChild(box);

    /* answer */
    if (D.state === 'open') {
      if (open === 'approve' || open === 'changes') {
        var nm2 = el('input', { id: 'anName', 'aria-label': 'Your name', placeholder: 'Your name', value: saved, maxlength: '80', autocomplete: 'name' }), note = el('textarea', { id: 'anNote', 'aria-label': 'What should change', maxlength: '500', placeholder: 'What should we change?' }), e2 = el('div', { 'class': 'err' });
        var form = el('div', { 'class': 'card' }, [el('h2', { text: open === 'approve' ? 'Approve draft ' + D.draft : 'Ask for changes' }), open === 'changes' ? note : null, el('label', { 'for': 'anName', text: 'Your name' }), nm2, e2,
          el('div', { 'class': 'row', style: 'margin-top:10px' }, [el('button', { 'class': 'pri', text: open === 'approve' ? 'Yes, approve this draft' : 'Send changes', on: { click: function () { answer(open, nm2.value, note.value, e2); } } }), el('button', { text: 'Back', on: { click: function () { open = ''; view(); } } })])]);
        app.appendChild(form);
      } else app.appendChild(el('div', { 'class': 'actions' }, [el('div', { 'class': 'in' }, [el('button', { text: 'Ask for changes', on: { click: function () { open = 'changes'; view(); window.scrollTo(0, document.body.scrollHeight); } } }), el('button', { 'class': 'pri', text: 'Approve this draft', on: { click: function () { open = 'approve'; view(); window.scrollTo(0, document.body.scrollHeight); } } })])]));
    }
  }
  function remember(n) { saved = String(n || '').trim().slice(0, 80); try { localStorage.setItem('uns_review_name', saved); } catch (e) { /* ignore */ } }
  function answer(kind, name, note, errBox) {
    if (busy) return; remember(name);
    if (kind === 'changes' && String(note).trim().length < 3) { errBox.textContent = 'Tell us what to change.'; return; }
    busy = true; errBox.textContent = '';
    api('POST', kind === 'approve' ? '/approve' : '/changes', kind === 'approve' ? { name: name } : { name: name, note: note })
      .then(function () { busy = false; open = ''; return load(); }).catch(function (e) { busy = false; if (e.status === 409 || e.status === 410) { load(); } else errBox.textContent = e.message; });
  }
  /* remember the words the reader selects, so the comment can point at them */
  document.addEventListener('selectionchange', function () {
    var s = window.getSelection(), pt = document.getElementById('postText');
    if (!s || !pt || s.isCollapsed || !pt.contains(s.anchorNode) || !pt.contains(s.focusNode)) return;
    var t = s.toString().trim(); if (t && t.length <= 300) quote = t;
  });
  document.addEventListener('mouseup', function () { if (quote && open !== 'comment' && D && D.state) { var b = [].slice.call(document.querySelectorAll('button')).filter(function (x) { return /^(Add a comment|Comment on the selected)/.test(x.textContent); })[0]; if (b) b.textContent = 'Comment on the selected words'; } });

  function load() {
    return api('GET', '').then(function (d) { D = d; view(); }).catch(function (e) {
      if (e.status === 410) message(e.state === 'expired' ? 'This link has expired' : e.state === 'revoked' ? 'This link was switched off' : 'There is a newer draft', e.message);
      else if (e.status === 429) message('Too many tries', e.message);
      else if (e.status === 404) message('This link is not valid', 'Check that you copied the whole link, or ask us to send it again.');
      else message('We could not load this', e.message || 'Try again in a moment.');
    });
  }
  load();
})();
