/* 1.9.36 The audit intake page. No sign-in: the long link in the address is the only credential.
   Everything from the server is added with textContent, never as HTML. */
(function () {
  var token = location.pathname.split('/').pop(), app = document.getElementById('app');
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function api(method, body) {
    return fetch('/app/api/intake-link/' + token, { method: method, headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw { message: 'No connection. Check your internet and try again.' }; })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { j.status = r.status; j.message = j.error || 'Something went wrong. Please try again.'; throw j; } return j; }); });
  }
  function brand() { return el('div', { 'class': 'il-brand' }, [el('img', { src: '/app/icon-192.png', alt: '' }), el('span', { text: 'Unscrollable' })]); }
  function message(title, text) { app.textContent = ''; app.appendChild(brand()); app.appendChild(el('div', { 'class': 'card hero' }, [el('h1', { text: title }), el('p', { 'class': 'mute', text: text })])); }
  function form(D) {
    app.textContent = '';
    app.appendChild(brand());
    var first = (D.name || '').split(/\s+/)[0];
    var card = el('div', { 'class': 'card hero' }, [el('h1', { text: first ? 'Hi ' + first + ', a few quick questions' : 'A few quick questions' }), el('p', { 'class': 'mute', text: 'About 3 minutes. Your answers go to Unscrollable only, and your audit will arrive in your DMs.' })]);
    app.appendChild(card);
    var fields = {}, box = el('div', { 'class': 'card' }), err = el('p', { 'class': 'il-err', role: 'alert' });
    D.questions.forEach(function (q) {
      var wrap = el('div', { 'class': 'il-q' }, [el('b', { text: q.label + (q.required ? ' *' : '') })]);
      if (q.hint) wrap.appendChild(el('span', { 'class': 'mute', text: q.hint }));
      if (q.type === 'pick') {
        var g = el('div', { 'class': 'il-pick', role: 'radiogroup' });
        q.choices.forEach(function (c) { var r = el('input', { type: 'radio', name: q.key, value: c.value }); g.appendChild(el('label', {}, [r, el('span', { text: c.label })])); });
        fields[q.key] = function () { var c = g.querySelector('input:checked'); return c ? c.value : ''; };
        wrap.appendChild(g);
      } else {
        var i = q.type === 'long' ? el('textarea', { maxlength: '1500' }) : el('input', { type: 'text', maxlength: '220', autocomplete: q.key === 'name' ? 'name' : 'off' });
        if (q.key === 'name' && D.name) i.value = D.name;
        if (q.key === 'profile_url') i.setAttribute('inputmode', 'url');
        fields[q.key] = function () { return i.value; };
        wrap.appendChild(i);
      }
      box.appendChild(wrap);
    });
    var go = el('button', { type: 'button', 'class': 'il-btn', text: 'Send' });
    box.appendChild(err); box.appendChild(go); app.appendChild(box);
    go.addEventListener('click', function () {
      if (go.disabled) return; go.disabled = true; err.textContent = '';
      var a = {}; Object.keys(fields).forEach(function (k) { a[k] = fields[k](); });
      api('POST', { answers: a }).then(function () { message('Thank you', 'Got it. Your audit will be in your DMs.'); })
        .catch(function (e) { go.disabled = false; if (e.status === 409) message('Already sent', 'This form was already filled in. Thank you.'); else err.textContent = e.message; });
    });
  }
  api('GET').then(function (D) { if (D.done) message('Already sent', 'This form was already filled in. Thank you.'); else form(D); })
    .catch(function (e) { message('This link does not work', e.status === 404 ? 'It may have been removed. Ask for a new one.' : e.message); });
})();
