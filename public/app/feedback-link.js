/* The audit feedback page (1.9.39). No sign-in: the long link in the address is the only credential.
   One question per screen. Everything from the server is added with textContent, never as HTML.
   The questions come from the server (src/auditfeedback.js), so this page never has its own copy of the wording. */
(function () {
  'use strict';
  var token = location.pathname.split('/').pop(), app = document.getElementById('app');
  var KEY = 'uns-feedback-' + token.slice(3, 15);
  var LINKED = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[A-Za-z0-9_\-./%?=&~]*$/;

  function el(tag, cls, text, attrs) {
    var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text;
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] === true) n.setAttribute(k, ''); else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k]); });
    return n;
  }
  var store = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
  function api(method, body) {
    return fetch('/app/api/feedback-link/' + token, { method: method, headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw { message: 'No connection. Your answers are kept on this phone. Please try again.' }; })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { j.status = r.status; j.message = j.error || 'Something went wrong. Please try again.'; throw j; } return j; }); });
  }
  function tick() {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5'); s.appendChild(p); return s;
  }
  function head(right) {
    var top = el('header', 'top'), brand = el('div', 'brandrow');
    brand.append(el('img', 'mk', null, { src: '/app/intake-mark-on-brand.svg', alt: '', width: '22', height: '30' }), el('b', 'bname', 'Unscrollable'), el('span', 'step', right || ''));
    top.append(brand); return top;
  }
  function plain(title, text) {
    app.textContent = ''; app.append(head());
    var stage = el('div', 'stage enter'), shell = el('div', 'card'), card = el('div', 'inner');
    card.append(el('h2', null, title), el('p', 'lead', text)); shell.append(card); stage.append(shell); app.append(stage);
  }

  function start(D) {
    var Q = D.questions, first = (D.name || '').split(/\s+/)[0], PROFILE = LINKED.test(D.profile_url || '') ? D.profile_url : '', BY = (D.by || '').slice(0, 40);
    var PARTS = { score: 'The audit', useful: 'The audit', better: 'Your words', quote: 'Your words', permission: 'Your words' };
    var steps = [{ k: 'welcome' }];
    Q.forEach(function (q) { steps.push({ k: 'q', q: q }); });
    steps.push({ k: 'send' }, { k: 'thanks' });
    var LASTQ = steps.length - 3;
    var ans = {}, i = 0, sending = false, sendError = '', sent = false;
    try { var d = JSON.parse(store(KEY) || 'null'); if (d && d.ans && typeof d.ans === 'object' && Number.isInteger(d.i)) { ans = d.ans; i = Math.min(Math.max(d.i, 0), LASTQ); } } catch (e) { /* no draft */ }
    var hadDraft = i > 0, reached = i;
    var save = function () { if (sent) return; reached = Math.max(reached, Math.min(i, LASTQ)); store(KEY, JSON.stringify({ ans: ans, i: reached })); };
    var answered = function (q) { var v = ans[q.key]; return Array.isArray(v) ? v.length > 0 : v !== undefined && String(v).trim() !== ''; };
    function problem(q) {
      if (q.key === 'permission' && ans.permission && ans.permission !== 'private' && !(ans.quote && String(ans.quote).trim())) return 'Please go back and write a line we can share, or choose to keep it private.';
      return '';
    }
    function progress() {
      var s = steps[i], pos = steps.slice(0, i).filter(function (x) { return x.k === 'q'; }).length, total = Q.length;
      var pct = s.k === 'welcome' ? 0 : (s.k === 'send' || s.k === 'thanks') ? 100 : Math.round(((pos + (s.k === 'q' ? 1 : 0)) / total) * 100);
      var top = head(s.k === 'q' ? 'Question ' + (pos + 1) + ' of ' + total : s.k === 'thanks' ? 'All done' : s.k === 'welcome' ? total + ' questions' : pos + ' of ' + total + ' done');
      var track = el('div', 'track', null, { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': 'Progress' });
      var fill = el('div', 'fill'); fill.style.width = pct + '%'; track.append(fill); top.append(track); return top;
    }
    function show(n) { i = Math.max(0, Math.min(steps.length - 1, n)); save(); render(); window.scrollTo(0, 0); }
    function go(n, how) { if (how !== 'pop') { try { history.pushState({ uns: n }, ''); } catch (e) { /* old browser */ } } show(n); }
    window.addEventListener('popstate', function (e) {
      var st = e.state && Number.isInteger(e.state.uns) ? e.state.uns : 0;
      if (steps[i] && steps[i].k === 'thanks') { try { history.pushState({ uns: i }, ''); } catch (er) { /* ignore */ } return; }
      go(Math.min(st, LASTQ), 'pop');
    });
    try { if (i > 0) { history.replaceState({ uns: 0 }, ''); history.pushState({ uns: i }, ''); } else history.replaceState({ uns: 0 }, ''); } catch (e) { /* ignore */ }
    function next() { go(i + 1); }
    function back() { go(i - 1); }

    var foot = null, helper = null;
    function sync(q) {
      if (!foot) return;
      var p = problem(q), has = answered(q);
      if (helper) { helper.small.textContent = p || helper.text; helper.wrap.classList.toggle('err', !!p); }
      foot.note.textContent = p; foot.note.style.display = p ? '' : 'none';
      foot.next.disabled = !!p || (!!q.required && !has);
      foot.next.textContent = i === LASTQ ? (has || q.required ? 'Send' : 'Skip and send') : has || q.required ? 'Next' : 'Skip';
    }
    function pickList(q) {
      var ul = el('ul', q.type === 'single' ? 'opts single' : 'opts'), sel = Array.isArray(ans[q.key]) ? ans[q.key] : [], single = q.type === 'single';
      var full = !single && q.max && sel.length >= q.max;
      q.choices.forEach(function (c) {
        var on = single ? ans[q.key] === c.value : sel.indexOf(c.value) > -1;
        var b = el('button', 'opt', null, { type: 'button', 'aria-pressed': on ? 'true' : 'false', disabled: !!(full && !on) });
        b.append(el('span', 'box'), el('span', null, c.label));
        b.addEventListener('click', function () {
          if (single) ans[q.key] = c.value;
          else {
            var a = (ans[q.key] || []).slice(), at = a.indexOf(c.value);
            if (at > -1) a.splice(at, 1); else a.push(c.value);
            if (a.length) ans[q.key] = a; else delete ans[q.key];
            if (a.indexOf('other') < 0) delete ans[q.key + '_other'];
          }
          save(); render(true);
        });
        var li = el('li'); li.append(b); ul.append(li);
      });
      return ul;
    }
    function scale(q) {
      var wrap = el('div'), row = el('div', 'scale');
      [1, 2, 3, 4, 5].forEach(function (n) {
        var b = el('button', 'num', String(n), { type: 'button', 'aria-pressed': ans[q.key] === n ? 'true' : 'false', 'aria-label': n + (n === 1 ? ', ' + q.lo : n === 5 ? ', ' + q.hi : '') });
        b.addEventListener('click', function () { ans[q.key] = n; save(); render(true); });
        row.append(b);
      });
      var ends = el('div', 'ends'); ends.append(el('span', null, '1 ' + q.lo), el('span', null, '5 ' + q.hi));
      wrap.append(row, ends); return wrap;
    }
    function textField(q) {
      var wrap = el('label', 'fld'); wrap.append(el('span', null, 'Your answer'));
      var f = el('textarea', 'in', null, { maxlength: q.max || 1000, rows: 4 });
      f.value = ans[q.key] || '';
      f.addEventListener('input', function () { if (f.value.trim()) ans[q.key] = f.value; else delete ans[q.key]; save(); sync(q); });
      var small = el('small', null, q.hint || ''); wrap.append(f, small);
      helper = { wrap: wrap, input: f, small: small, text: q.hint || '' };
      return wrap;
    }
    function send() {
      sending = true; sendError = '';
      var payload = {}; Object.keys(ans).forEach(function (k) { if (ans[k] !== '' && !(Array.isArray(ans[k]) && !ans[k].length)) payload[k] = ans[k]; });
      api('POST', { answers: payload }).then(function () { sent = true; store(KEY, null); sending = false; go(steps.length - 1); })
        .catch(function (e) {
          sending = false;
          if (e && e.status === 409 && /already/i.test(e.message || '')) { sent = true; store(KEY, null); go(steps.length - 1); return; }
          sendError = (e && e.message) || 'Something went wrong. Please try again.'; render();
        });
    }
    function render(keepFocus) {
      app.textContent = ''; foot = null; helper = null;
      var s = steps[i];
      app.append(progress());
      var stage = el('div', 'stage'), shell = el('div', 'card'), card = el('div', 'inner');
      shell.append(card);
      if (keepFocus) shell.style.animation = 'none';
      if (s.k === 'welcome') card.append(el('img', 'bigmark', null, { src: '/app/intake-mark-on-white.svg', alt: 'Unscrollable', width: '38', height: '52' }));
      if (s.k === 'thanks') { var m = el('span', 'bigmed'); m.append(tick()); card.append(m); }
      if (s.k === 'welcome') {
        var h = el('h1'); h.append(first ? 'Hi ' + first + '. How did your ' : 'How did your ', el('em', null, 'audit'), ' go?');
        card.append(h, el('p', 'body', 'Five short questions. Honest is perfect, and nothing is shared without your yes.'), el('p', 'sub', 'About a minute. Skip any that are optional.'));
        var f0 = el('div', 'foot'), b0 = el('button', 'btn primary', hadDraft ? 'Continue where I left off' : 'Start', { type: 'button' });
        b0.addEventListener('click', function () { go(hadDraft ? Math.max(reached, 1) : 1); }); f0.append(b0); card.append(f0);
      } else if (s.k === 'send') {
        card.append(el('p', 'lead', sendError || 'Sending your answers...'));
        if (sendError) {
          var fs = el('div', 'foot'), again = el('button', 'btn primary', 'Try again', { type: 'button' }), bk2 = el('button', 'btn ghost', 'Back', { type: 'button' });
          again.addEventListener('click', function () { if (!sending) { sendError = ''; render(); send(); } }); bk2.addEventListener('click', function () { sendError = ''; go(i - 1); }); fs.append(bk2, again); card.append(fs);
        } else if (!sending && !sent) setTimeout(send, 0);
      } else if (s.k === 'thanks') {
        card.append(el('p', 'lead', 'Thank you. That helps more than you know.'));
        var box = el('div', 'tool');
        box.append(el('b', null, 'One more thing, only if you want to'), el('p', 'sub', 'If the audit helped, a short LinkedIn recommendation would mean a lot. ' + (BY ? BY + ' has' : 'I have') + ' sent you a request on LinkedIn, you will see it in your notifications.' + (PROFILE ? ' Or open the profile, tap More, then Recommend.' : '')));
        if (PROFILE) box.append(el('a', 'btn primary', 'Open ' + (BY ? BY + '\'s' : 'the') + ' LinkedIn profile', { href: PROFILE, target: '_blank', rel: 'noopener noreferrer' }));
        card.append(box);
      } else {
        var q = s.q;
        card.append(el('p', 'part', PARTS[q.key] || ''), el('h2', null, q.label));
        if (q.type === 'multi' || q.type === 'single') {
          card.append(pickList(q));
          if (q.type === 'multi' && q.max) card.append(el('p', 'count', (Array.isArray(ans[q.key]) ? ans[q.key].length : 0) + ' of ' + q.max + ' picked'));
          if (q.other && Array.isArray(ans[q.key]) && ans[q.key].indexOf('other') > -1) {
            var o = el('input', 'other', null, { type: 'text', maxlength: 100, placeholder: 'Write it here', 'aria-label': 'Write in' });
            o.value = ans[q.key + '_other'] || '';
            o.addEventListener('input', function () { if (o.value.trim()) ans[q.key + '_other'] = o.value; else delete ans[q.key + '_other']; save(); });
            card.append(o);
          }
        } else if (q.type === 'scale') card.append(scale(q));
        else card.append(textField(q));
        var note = el('p', 'say', ''); note.style.display = 'none'; card.append(note);
        var fq = el('div', 'foot'), bk = el('button', 'btn ghost', 'Back', { type: 'button' }), nx = el('button', 'btn primary', 'Next', { type: 'button' });
        bk.addEventListener('click', back); nx.addEventListener('click', next);
        fq.append(bk, nx); card.append(fq);
        foot = { next: nx, note: note }; sync(q);
      }
      if (!keepFocus) stage.classList.add('enter');
      stage.append(shell); app.append(stage);
      if (!keepFocus) { var hh = card.querySelector('h1,h2,.display,.lead'); if (hh) { hh.setAttribute('tabindex', '-1'); hh.focus({ preventScroll: true }); } }
    }
    render();
  }

  api('GET').then(function (D) {
    if (D.done) plain('Already sent', 'This form was already filled in. Thank you.'); else start(D);
  }).catch(function (e) { plain('This link does not work', e.status === 404 ? 'It may have been removed. Ask for a new one.' : e.message); });
})();
