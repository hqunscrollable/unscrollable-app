/* UNS Sign (1.9.25): the signer's page. No sign-in: the link in the address is the only credential.
   Everything from the server is added with textContent, never as HTML, so nothing a person typed can run as code.
   The PDF is drawn with the pdf.js copy on this site. Its SHA-256 is worked out here, in the browser, from the exact bytes shown,
   and sent with the signature, so the server can check the signer saw the same file it holds. */
(function () {
  var token = location.pathname.split('/').pop();
  var app = document.getElementById('app');
  var D = null, busy = false, seenHash = '', pdfOk = false, inked = 0, codeSent = false;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else if (k === 'on') Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); }); else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function api(method, path, body) {
    return fetch('/app/api/sign/' + token + path, { method: method, headers: { 'content-type': 'application/json', 'x-uns': '1' }, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw { status: 0, message: 'No connection. Check your internet and try again.' }; })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { j.status = r.status; j.message = j.error || 'Something went wrong. Try again.'; throw j; } return j; }); });
  }
  function day(iso) { try { return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function message(title, text) { app.textContent = ''; app.appendChild(el('div', { 'class': 'card hero' }, [el('h1', { text: title }), el('p', { 'class': 'mute', text: text })])); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }

  function hero() {
    var s = D.state, title, lead;
    if (s === 'open') { title = 'Please sign: ' + D.title; lead = 'Read the agreement below. Then tick the box, type your full name and draw your signature with your finger or mouse.'; }
    else if (s === 'signed') { title = 'You signed. Thank you, ' + D.signer.name + '.'; lead = 'We are waiting for the others to sign. When everyone has signed, this link gives you the signed PDF.'; }
    else { title = 'Everyone has signed'; lead = 'The signed PDF has a certificate page at the end: who signed, when, and the document fingerprint.'; }
    var meta = s === 'open' ? 'For ' + D.signer.name + (D.signer.email ? ' (' + D.signer.email + ')' : '') + '. This link works until ' + day(D.expires_at) + '.' : D.signed_at ? 'You signed on ' + day(D.signed_at) + '.' : '';
    var box = el('section', { 'class': 'card hero state-' + s }, [el('h1', { text: title }), el('p', { 'class': 'lead', text: lead }), meta ? el('p', { 'class': 'meta', text: meta }) : null]);
    if (s === 'completed' && D.final_ready) box.appendChild(el('div', { 'class': 'row', style: 'margin-top:12px' }, [el('a', { 'class': 'btnlink pri', href: '/app/api/sign/' + token + '/final', download: '', text: 'Download the signed PDF' })]));
    return box;
  }
  function people() {
    var list = el('ul', { 'class': 'who' });
    list.appendChild(el('li', {}, [el('span', { text: D.signer.name + ' (you)' }), el('span', { 'class': 'st' + (D.signed_at ? ' ok' : ''), text: D.signed_at ? 'Signed' : 'Not yet' })]));
    D.others.forEach(function (o) { list.appendChild(el('li', {}, [el('span', { text: o.name }), el('span', { 'class': 'st' + (o.signed ? ' ok' : ''), text: o.signed ? 'Signed' : 'Not yet' })])); });
    return el('section', { 'class': 'card' }, [el('h2', { text: 'Who signs' }), list]);
  }

  /* ---- the document ---- */
  var docCard = null, fpLine = null;
  function documentCard() {
    var pages = el('div', { 'class': 'pages', 'aria-label': 'The agreement, page by page' }, [el('p', { 'class': 'mute', text: 'Loading the pages...' })]);
    fpLine = el('p', { 'class': 'fp', text: 'Checking the file...' });
    docCard = el('section', { 'class': 'card' }, [
      el('h2', { text: D.title + ' (' + D.pages + ' page' + (D.pages === 1 ? '' : 's') + ')' }),
      el('div', { 'class': 'row' }, [el('a', { 'class': 'btnlink', href: '/app/api/sign/' + token + '/pdf', download: '', text: 'Download this PDF' })]),
      pages, fpLine]);
    drawPdf(pages);
    return docCard;
  }
  function drawPdf(box) {
    var bytes;
    fetch('/app/api/sign/' + token + '/pdf').then(function (r) { if (!r.ok) throw new Error('load'); return r.arrayBuffer(); })
      .then(function (buf) { bytes = buf; return crypto.subtle.digest('SHA-256', buf); })
      .then(function (h) {
        seenHash = hex(h);
        pdfOk = seenHash === D.sha256;
        fpLine.textContent = '';
        fpLine.className = 'fp' + (pdfOk ? '' : ' bad');
        fpLine.appendChild(el('b', { text: pdfOk ? 'Checked: this is the exact file. ' : 'This file does not match. Reload the page before signing. ' }));
        fpLine.appendChild(document.createTextNode('Fingerprint (SHA-256): ' + seenHash));
        refresh();
        return import('/app/vendor/pdfjs/pdf.min.mjs');
      })
      .then(function (lib) {
        lib.GlobalWorkerOptions.workerSrc = '/app/vendor/pdfjs/pdf.worker.min.mjs';
        return lib.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise;
      })
      .then(function (doc) {
        box.textContent = '';
        var chain = Promise.resolve(), w = Math.max(320, box.clientWidth || 600), dpr = Math.min(2, window.devicePixelRatio || 1);
        for (var i = 1; i <= doc.numPages; i++) (function (k) {
          chain = chain.then(function () { return doc.getPage(k); }).then(function (page) {
            var v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: (w * dpr) / v1.width });
            var c = el('canvas', { 'aria-label': 'Page ' + k + ' of ' + doc.numPages, role: 'img' }); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
            box.appendChild(c);
            return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          });
        })(i);
        return chain;
      })
      .catch(function () { box.textContent = ''; box.appendChild(el('p', { 'class': 'err', text: 'The pages could not be shown here. Use Download this PDF to read it, then come back to sign.' })); });
  }

  /* ---- the signature ---- */
  var agreeBox, nameIn, pad, signBtn, errBox;
  function setupPad(c) {
    var ctx = c.getContext('2d'), drawing = false, last = null;
    c.width = 600; c.height = 200;
    function clear() { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); inked = 0; }
    clear();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111'; ctx.lineWidth = 3.2;
    function pt(e) { var r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height }; }
    c.addEventListener('pointerdown', function (e) { if (D.state !== 'open') return; drawing = true; last = pt(e); try { c.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ } e.preventDefault(); });
    c.addEventListener('pointermove', function (e) {
      if (!drawing) return; var p = pt(e);
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      inked += Math.abs(p.x - last.x) + Math.abs(p.y - last.y); last = p; e.preventDefault();
      var ph = c.parentNode.querySelector('.ph'); if (ph) ph.textContent = '';
      refresh();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { c.addEventListener(k, function () { drawing = false; }); });
    c.clearPad = function () { clear(); ctx.strokeStyle = '#111'; var ph = c.parentNode.querySelector('.ph'); if (ph) ph.textContent = 'Draw your signature here'; refresh(); };
  }
  function codeStep() {
    if (!D.email_code) return null;
    if (D.code_ok) return el('p', { 'class': 'okline', text: 'Your email is checked.' });
    var err = el('div', { 'class': 'err' }), input = el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '000000', 'aria-label': 'Code from the email' });
    var send = el('button', { type: 'button', text: codeSent ? 'Send a new code' : 'Email me a code', on: { click: function () {
      if (busy) return; busy = true; err.textContent = '';
      api('POST', '/code', {}).then(function (j) { busy = false; codeSent = true; send.textContent = 'Send a new code'; err.textContent = ''; note.textContent = 'We sent a code to ' + j.to + '. It works for ' + j.minutes + ' minutes.'; input.focus(); })
        .catch(function (e) { busy = false; err.textContent = e.message; });
    } } });
    var check = el('button', { type: 'button', 'class': 'pri', text: 'Check code', on: { click: function () {
      if (busy) return; var v = input.value.replace(/\s/g, ''); if (!/^\d{6}$/.test(v)) { err.textContent = 'Type the 6 digit code from the email.'; return; }
      busy = true; err.textContent = '';
      api('POST', '/verify', { code: v }).then(function () { busy = false; D.code_ok = true; view(); }).catch(function (e) { busy = false; err.textContent = e.message; });
    } } });
    var note = el('p', { 'class': 'small', text: 'First we check your email: we send a 6 digit code to ' + D.signer.email + '.' });
    return el('div', {}, [el('h2', { text: 'Step 1: check your email' }), note, el('div', { 'class': 'codebox' }, [send, input, check]), err]);
  }
  function signCard() {
    agreeBox = el('input', { type: 'checkbox', id: 'agree', on: { change: refresh } });
    nameIn = el('input', { id: 'fullName', autocomplete: 'name', maxlength: '100', placeholder: D.signer.name, on: { input: refresh } });
    pad = el('canvas', { 'aria-label': 'Signature pad. Draw your signature with your finger or mouse.' });
    errBox = el('div', { 'class': 'err', role: 'alert' });
    signBtn = el('button', { type: 'button', 'class': 'pri', text: 'Sign', on: { click: sign } });
    var gated = D.email_code && !D.code_ok;
    var box = el('section', { 'class': 'card answer' }, [
      codeStep(),
      el('h2', { text: D.email_code ? 'Step 2: sign' : 'Sign' }),
      el('label', { 'class': 'agree', 'for': 'agree' }, [agreeBox, el('span', { text: 'I agree to sign this electronically. My typed name and drawn signature count as my signature on this agreement.' })]),
      el('label', { 'for': 'fullName', text: 'Your full name' }), nameIn,
      el('label', { text: 'Your signature' }),
      el('div', { 'class': 'pad' }, [pad, el('div', { 'class': 'base' }), el('div', { 'class': 'ph', text: 'Draw your signature here' })]),
      el('div', { 'class': 'row', style: 'margin-top:8px' }, [el('button', { type: 'button', text: 'Clear the signature', on: { click: function () { pad.clearPad(); } } })]),
      errBox,
      el('div', { 'class': 'row', style: 'margin-top:12px' }, [signBtn]),
      el('p', { 'class': 'small', text: 'When you press Sign we keep your typed name, your signature, the time, your IP address, your browser name and the fingerprint of the file above. They go on a certificate page added to the signed PDF.' })]);
    if (gated) { agreeBox.disabled = true; nameIn.disabled = true; }
    setupPad(pad);
    return box;
  }
  function ready() { return pdfOk && agreeBox && agreeBox.checked && nameIn.value.trim().length >= 2 && inked > 60 && !(D.email_code && !D.code_ok); }
  function refresh() { if (signBtn) signBtn.disabled = busy || !ready(); }
  function sign() {
    if (busy || !ready()) return;
    busy = true; refresh(); errBox.textContent = ''; signBtn.textContent = 'Signing...';
    api('POST', '/sign', { agree: true, name: nameIn.value.trim(), signature: pad.toDataURL('image/jpeg', 0.85), sha256: seenHash })
      .then(function () { busy = false; window.scrollTo(0, 0); return load(); })
      .catch(function (e) { busy = false; signBtn.textContent = 'Sign'; if (e.status === 410) return load(); errBox.textContent = e.message; refresh(); });
  }

  function view() {
    app.textContent = '';
    app.appendChild(hero());
    app.appendChild(people());
    if (D.state === 'open') { app.appendChild(docCard || documentCard()); app.appendChild(signCard()); refresh(); }
    else app.appendChild(docCard || documentCard());
  }
  function load() {
    return api('GET', '').then(function (d) { D = d; view(); }).catch(function (e) {
      if (e.status === 410) message(e.state === 'expired' ? 'This link has expired' : e.state === 'revoked' ? 'This link was switched off' : 'This agreement was withdrawn', e.message);
      else if (e.status === 429) message('Too many tries', e.message);
      else if (e.status === 404) message('This link is not valid', 'Check that you copied the whole link, or ask us to send it again.');
      else message('We could not load this', e.message || 'Try again in a moment.');
    });
  }
  load();
})();
