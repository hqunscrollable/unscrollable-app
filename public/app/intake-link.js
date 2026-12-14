/* The audit intake page. No sign-in: the long link in the address is the only credential.
   One question per screen. Everything from the server is added with textContent, never as HTML.
   The questions come from the server (src/auditintake.js), so this page never has its own copy of the wording. */
(function () {
  'use strict';
  var token = location.pathname.split('/').pop(), app = document.getElementById('app');
  var AUDITOR_FALLBACK = 'https://rungcheck.tabishhassan.com';   // The Ladder profile auditor. Opened as a plain link: no answers, no profile link in the address.
  var KEY = 'uns-intake-' + token.slice(3, 15);

  function el(tag, cls, text, attrs) {
    var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text;
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] === true) n.setAttribute(k, ''); else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k]); });
    return n;
  }
  var store = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
  function api(method, body) {
    return fetch('/app/api/intake-link/' + token, { method: method, headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw { message: 'No connection. Your answers are kept on this phone. Please try again.' }; })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { j.status = r.status; j.message = j.error || 'Something went wrong. Please try again.'; throw j; } return j; }); });
  }
  function tick() {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5'); s.appendChild(p); return s;
  }
  function plain(title, text) {
    app.textContent = '';
    var top = el('header', 'top'), brand = el('div', 'brandrow');
    brand.append(el('img', 'mk', null, { src: '/app/intake-mark-on-brand.svg', alt: '', width: '22', height: '30' }), el('b', 'bname', 'Unscrollable'));
    top.append(brand); app.append(top);
    var stage = el('div', 'stage enter'), shell = el('div', 'card'), card = el('div', 'inner');
    card.append(el('h2', null, title), el('p', 'lead', text)); shell.append(card); stage.append(shell); app.append(stage);
  }

  function start(D) {
    var Q = D.questions, AUDITOR = /^https:\/\/rungcheck\.tabishhassan\.com\/?$/.test(D.auditor || '') ? D.auditor : AUDITOR_FALLBACK;
    var first = (D.name || '').split(/\s+/)[0];
    var PARTS = { name: 'About you', profile_url: 'About you', intent: 'Why you are here', goal: 'Why you are here', reach: 'Who and what', offer: 'Who and what', feel: 'Where you are now', tried: 'Where you are now', stuck: 'Where you are now', headline_now: 'In your words', proud: 'In your words', contact: 'In your words' };
    // Short notes in our voice. Draft copy, for Tabish to approve. No claims about results.
    var MILESTONES = { goal: 'Thank you. That already helps me see where to look. Next, where you are now.', stuck: 'Almost there. Three short ones left, and you can skip any of them.' };
    var LINKED = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[A-Za-z0-9_\-./%?=&~]*$/;

    var steps = [{ k: 'welcome' }];
    Q.forEach(function (q) { steps.push({ k: 'q', q: q }); if (MILESTONES[q.key]) steps.push({ k: 'note', text: MILESTONES[q.key] }); });
    steps.push({ k: 'send' }, { k: 'thanks' });
    var LASTQ = steps.length - 3;

    var ans = {}, i = 0, sending = false, sendError = '', sent = false;
    try { var d = JSON.parse(store(KEY) || 'null'); if (d && d.ans && typeof d.ans === 'object' && Number.isInteger(d.i)) { ans = d.ans; i = Math.min(Math.max(d.i, 0), LASTQ); } } catch (e) { /* no draft */ }
    var hadDraft = i > 0, reached = i;   // reached: the furthest screen, so Back to the welcome screen never loses the place
    if (!ans.name && D.name) ans.name = D.name;
    var save = function () { if (sent) return; reached = Math.max(reached, Math.min(i, LASTQ)); store(KEY, JSON.stringify({ ans: ans, i: reached })); };

    var answered = function (q) { var v = ans[q.key]; return Array.isArray(v) ? v.length > 0 : v !== undefined && String(v).trim() !== ''; };
    function problem(q) {
      var v = ans[q.key];
      if (q.key === 'profile_url' && v && !LINKED.test(String(v).trim())) return 'That does not look like a LinkedIn link. It starts with https://www.linkedin.com/in/';
      return '';
    }

    function progress() {
      var s = steps[i], pos = steps.slice(0, i).filter(function (x) { return x.k === 'q'; }).length, total = Q.length;
      var pct = s.k === 'welcome' ? 0 : (s.k === 'send' || s.k === 'thanks') ? 100 : Math.round(((pos + (s.k === 'q' ? 1 : 0)) / total) * 100);
      var top = el('header', 'top'), brand = el('div', 'brandrow');
      brand.append(el('img', 'mk', null, { src: '/app/intake-mark-on-brand.svg', alt: '', width: '22', height: '30' }), el('b', 'bname', 'Unscrollable'),
        el('span', 'step', s.k === 'q' ? 'Question ' + (pos + 1) + ' of ' + total : s.k === 'thanks' ? 'All done' : s.k === 'welcome' ? total + ' questions' : pos + ' of ' + total + ' done'));
      var track = el('div', 'track', null, { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': 'Progress' });
      var fill = el('div', 'fill'); fill.style.width = pct + '%';
      track.append(fill); top.append(brand, track); return top;
    }

    function show(n) { i = Math.max(0, Math.min(steps.length - 1, n)); save(); render(); window.scrollTo(0, 0); }
    function go(n, how) {
      if (how !== 'pop') { try { history.pushState({ uns: n }, ''); } catch (e) { /* old browser: Back leaves, as before */ } }
      show(n);
    }
    window.addEventListener('popstate', function (e) {
      var st = e.state && Number.isInteger(e.state.uns) ? e.state.uns : 0;
      if (steps[i] && steps[i].k === 'thanks') { try { history.pushState({ uns: i }, ''); } catch (er) { /* ignore */ } return; }   // the answers are in: stay on the thank-you screen
      go(Math.min(st, LASTQ), 'pop');
    });
    try { if (i > 0) { history.replaceState({ uns: 0 }, ''); history.pushState({ uns: i }, ''); } else history.replaceState({ uns: 0 }, ''); } catch (e) { /* ignore */ }
    function next() { go(i + 1); }
    function back() { var j = i - 1; while (j > 0 && steps[j].k === 'note') j--; go(j); }

    var foot = null, helper = null;
    function sync(q) {
      if (!foot) return;
      var p = problem(q), has = answered(q);
      if (helper) {
        helper.small.textContent = p || helper.text; helper.wrap.classList.toggle('err', !!p);
        if (p) helper.input.setAttribute('aria-invalid', 'true'); else helper.input.removeAttribute('aria-invalid');
      }
      foot.next.disabled = !!p || (!!q.required && !has);
      foot.next.textContent = i === LASTQ ? (has ? 'Send' : 'Skip and send') : has ? 'Next' : 'Skip';
    }

    function pickList(q) {
      var ul = el('ul', 'opts'), sel = Array.isArray(ans[q.key]) ? ans[q.key] : [];
      var full = q.max && sel.length >= q.max;
      q.choices.forEach(function (c) {
        var on = sel.indexOf(c.value) > -1;
        var b = el('button', 'opt', null, { type: 'button', 'aria-pressed': on ? 'true' : 'false', disabled: !!(full && !on) });
        b.append(el('span', 'box'), el('span', null, c.label));
        b.addEventListener('click', function () {
          var a = (ans[q.key] || []).slice(), at = a.indexOf(c.value);
          if (at > -1) a.splice(at, 1); else a.push(c.value);
          if (a.length) ans[q.key] = a; else delete ans[q.key];
          if (a.indexOf('other') < 0) delete ans[q.key + '_other'];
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
      var long = q.type === 'long', wrap = el('label', 'fld'); wrap.append(el('span', null, q.key === 'profile_url' ? 'Link' : q.key === 'name' ? 'Name' : 'Your answer'));
      var f = long ? el('textarea', 'in', null, { maxlength: 1500, rows: 4 })
        : el('input', 'in', null, { type: q.key === 'profile_url' ? 'url' : 'text', maxlength: 220, autocomplete: q.key === 'name' ? 'name' : 'off', inputmode: q.key === 'profile_url' ? 'url' : null, autocapitalize: q.key === 'name' ? 'words' : 'none', spellcheck: 'false', placeholder: q.key === 'profile_url' ? 'https://www.linkedin.com/in/your-name' : null });
      f.value = ans[q.key] || '';
      f.addEventListener('input', function () { if (f.value.trim()) ans[q.key] = f.value; else delete ans[q.key]; save(); sync(q); });
      f.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !long && foot && !foot.next.disabled) { e.preventDefault(); next(); } });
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
          if (e && e.status === 409) { sent = true; store(KEY, null); go(steps.length - 1); return; }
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
        var h = el('h1'); h.append(first ? 'Hi ' + first + '. Let us look at your ' : 'Let us look at your ', el('em', null, 'LinkedIn') , '.');
        card.append(h, el('p', 'body', 'A few taps and I will know what to look for when I write your audit. Your answers go to Unscrollable only, and your audit will arrive in your DMs.'), el('p', 'sub', Q.length + ' questions, mostly taps. Skip any that are optional.'));
        var f0 = el('div', 'foot'), b0 = el('button', 'btn primary', hadDraft ? 'Continue where I left off' : 'Start', { type: 'button' });
        b0.addEventListener('click', function () { go(hadDraft ? Math.max(reached, 1) : 1); }); f0.append(b0);
        if (hadDraft) { var r0 = el('button', 'skip', 'Start over', { type: 'button' }); r0.addEventListener('click', function () { ans = D.name ? { name: D.name } : {}; reached = 0; hadDraft = false; store(KEY, null); go(1); }); f0.append(r0); }
        card.append(f0);
      } else if (s.k === 'note') {
        card.append(el('p', 'display', s.text));
        var fn = el('div', 'foot'), bn = el('button', 'btn primary', 'Keep going', { type: 'button' }), bb = el('button', 'btn ghost', 'Back', { type: 'button' });
        bn.addEventListener('click', next); bb.addEventListener('click', back); fn.append(bb, bn); card.append(fn);
      } else if (s.k === 'send') {
        card.append(el('p', 'lead', sendError || 'Sending your answers...'));
        if (sendError) {
          var fs = el('div', 'foot'), again = el('button', 'btn primary', 'Try again', { type: 'button' }), bk2 = el('button', 'btn ghost', 'Back', { type: 'button' });
          again.addEventListener('click', function () { if (!sending) { sendError = ''; render(); send(); } }); bk2.addEventListener('click', function () { sendError = ''; go(i - 1); }); fs.append(bk2, again); card.append(fs);
        } else if (!sending && !sent) setTimeout(send, 0);
      } else if (s.k === 'thanks') {
        card.append(el('p', 'lead', 'Got it. Your audit will be in your DMs.'));
        var wantsTool = Array.isArray(ans.intent) && ans.intent.indexOf('auditor') > -1;
        var tool = el('div', 'tool');
        tool.append(el('b', null, wantsTool ? 'Here is the Ladder auditor' : 'Want a head start? Check it yourself'),
          el('p', 'sub', 'The Ladder profile auditor reads your LinkedIn profile and shows what to fix. It is separate from the audit you asked for.'));
        tool.append(el('a', 'btn primary', 'Check my profile with the Ladder auditor', { href: AUDITOR, target: '_blank', rel: 'noopener noreferrer' })); card.append(tool);
      } else {
        var q = s.q;
        card.append(el('p', 'part', PARTS[q.key] || ''), el('h2', null, q.label));
        if (q.type === 'multi') {
          card.append(pickList(q));
          if (q.max) card.append(el('p', 'count', (Array.isArray(ans[q.key]) ? ans[q.key].length : 0) + ' of ' + q.max + ' picked'));
          if (q.other && Array.isArray(ans[q.key]) && ans[q.key].indexOf('other') > -1) {
            var o = el('input', 'other', null, { type: 'text', maxlength: 100, placeholder: 'Write it here', 'aria-label': 'Write in' });
            o.value = ans[q.key + '_other'] || '';
            o.addEventListener('input', function () { if (o.value.trim()) ans[q.key + '_other'] = o.value; else delete ans[q.key + '_other']; save(); });
            card.append(o);
          }
        } else if (q.type === 'scale') card.append(scale(q));
        else card.append(textField(q));
        var note = (q.key === 'intent' && Array.isArray(ans.intent) && ans.intent.indexOf('auditor') > -1) ? 'Good. When you finish, I will show you where to open the Ladder auditor.'
          : (q.key === 'feel' && ans.feel && ans.feel <= 2) ? 'Plenty of people feel that. It is usually fixable.' : '';
        if (note) card.append(el('p', 'say', note));
        var fq = el('div', 'foot'), bk = el('button', 'btn ghost', 'Back', { type: 'button' }), nx = el('button', 'btn primary', 'Next', { type: 'button' });
        bk.addEventListener('click', back); nx.addEventListener('click', next);
        fq.append(bk, nx); card.append(fq);
        foot = { next: nx }; sync(q);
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
