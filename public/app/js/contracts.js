/* UNS Sign (1.9.25): real agreements to sign, on the Contracts screen, above the sample cards.
   Upload a PDF, name the signers, make one private link each, see sent, viewed and signed, download the signed PDF.
   Every value from the server goes through esc() before it is put in the page. */
(function () {
  var U = window.U, esc = U.esc, pill = U.pill;
  var D = null, ERR = null, busy = false, saving = false, links = {}, addOpen = {};
  var demo = U.screens.contracts;
  var live0 = U.isLive; U.isLive = function (k) { return k === 'contracts' || live0(k); };   // real agreements now, the sample cards below say they are not real

  var css = document.createElement('style');
  css.textContent = '.sg-doc{display:flex;flex-direction:column;gap:10px}.sg-top{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap}'
    + '.sg-top h3{overflow-wrap:anywhere}.sg-fp{font:12px/1.4 ui-monospace,Consolas,monospace;color:var(--muted);overflow-wrap:anywhere}'
    + '.sg-s{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1.5fr) auto;gap:8px 12px;align-items:center;padding:8px 0;border-top:1px solid var(--line)}'
    + '.sg-s:first-child{border-top:0}.sg-s .nm{font-weight:600;overflow-wrap:anywhere}.sg-s .em{font-size:13px;color:var(--muted);overflow-wrap:anywhere}'
    + '.sg-s .ac{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.sg-link{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap}.sg-link input{flex:1;min-width:200px;font-size:13px}'
    + '.sg-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.sg-form .w{grid-column:1/-1}'
    + '@media(max-width:620px){.sg-s{grid-template-columns:minmax(0,1fr)}.sg-s .ac{justify-content:flex-start}.sg-form{grid-template-columns:minmax(0,1fr)}}';
  document.head.appendChild(css);

  function api(method, path, body, raw, headers) {
    var h = { 'x-uns': '1' }; if (!raw) h['content-type'] = 'application/json';
    Object.keys(headers || {}).forEach(function (k) { h[k] = headers[k]; });
    return fetch('/app/api' + path, { method: method, credentials: 'same-origin', headers: h, body: raw || (body === undefined ? undefined : JSON.stringify(body)) })
      .catch(function () { throw new Error('No connection. Try again when you are back online.'); })
      .then(function (r) { if (r.status === 401) { location.replace('/app/login.html'); throw new Error('auth'); } return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Failed'); return j; }); });
  }
  function load() {
    busy = true;
    return api('GET', '/sign-docs').then(function (d) { D = d; ERR = null; busy = false; U.render(); }).catch(function (e) { busy = false; ERR = e.message; U.render(); });
  }
  function fail(e) { saving = false; if (e.message !== 'auth') U.toast('<b>Not saved.</b> ' + esc(e.message)); U.render(); }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function when(iso) { return iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; }
  function docOf(id) { return D && D.docs.filter(function (d) { return d.id === id; })[0]; }
  var ST = { 'not sent': ['Not sent', ''], sent: ['Sent', 'warn'], viewed: ['Viewed', 'warn'], signed: ['Signed', 'good'], 'link off': ['Link off', 'mut'], 'link expired': ['Link expired', 'mut'] };
  var DS = { out: ['Out for signing', 'warn'], completed: ['Signed by everyone', 'good'], void: ['Withdrawn', 'mut'] };

  function newCard() {
    return '<div class="card"><h3 style="margin-bottom:8px">New agreement to sign</h3>'
      + '<p class="mut sm" style="margin:0 0 10px">Upload the final PDF. Nobody can change it after this: each signer sees this exact file, and the signed copy gets a certificate page at the end.</p>'
      + '<div class="sg-form"><label class="f w">Title<input id="sg_title" maxlength="200" placeholder="LinkedIn access agreement"></label>'
      + '<label class="f w">PDF (up to 10 MB)<input id="sg_file" type="file" accept="application/pdf,.pdf"></label>'
      + '<label class="cl-chk w"><input type="checkbox" id="sg_code" checked> Ask each signer for a code sent to their email before they sign</label></div>'
      + '<div class="row" style="margin-top:10px"><button type="button" class="btn pri sm" data-act="sgup"' + (saving ? ' disabled' : '') + '>Upload</button></div></div>';
  }
  function signerRow(d, s) {
    var st = ST[s.status] || [s.status, ''], acts = '';
    if (d.status === 'out' && !s.signed_at) {
      acts += '<button type="button" class="btn sm' + (s.status === 'not sent' ? ' pri' : '') + '" data-act="sglink" data-id="' + esc(d.id) + '" data-s="' + esc(s.id) + '">' + (s.status === 'not sent' ? 'Make the link' : 'New link') + '</button>';
      if (s.status === 'sent' || s.status === 'viewed') acts += '<button type="button" class="btn sm" data-act="sgoff" data-id="' + esc(d.id) + '" data-s="' + esc(s.id) + '">Switch off</button>';
      if (!d.signers.some(function (x) { return x.signed_at; })) acts += '<button type="button" class="btn sm" data-act="sgrm" data-id="' + esc(d.id) + '" data-s="' + esc(s.id) + '">Remove</button>';
    }
    var sub = s.signed_at ? 'Signed ' + when(s.signed_at) : s.first_opened_at ? 'Opened ' + when(s.first_opened_at) : s.expires_at ? 'Link works until ' + when(s.expires_at) : '';
    var h = '<div class="sg-s"><div><div class="nm">' + esc(s.name) + '</div><div class="em">' + esc(s.email) + '</div></div><div>' + pill(st[0], st[1]) + (sub ? ' <span class="mut sm">' + esc(sub) + '</span>' : '') + '</div><div class="ac">' + acts + '</div>';
    if (links[s.id]) h += '<div class="sg-link"><input readonly value="' + esc(links[s.id]) + '" aria-label="Signing link for ' + esc(s.name) + '"><button type="button" class="btn pri sm" data-act="sgcopy" data-s="' + esc(s.id) + '">Copy link</button></div>';
    return h + '</div>';
  }
  function docCard(d) {
    var ds = DS[d.status] || [d.status, ''], signed = d.signers.some(function (x) { return x.signed_at; });
    var h = '<div class="card sg-doc"><div class="sg-top"><div><h3 class="priv">' + esc(d.title) + '</h3><div class="mut sm">' + esc(d.file_name) + ', ' + d.pages + ' page' + (d.pages === 1 ? '' : 's') + '. Uploaded by ' + esc(d.created_by || '') + ' ' + esc(when(d.created_at)) + (d.email_code ? '. Email code on' : '. No email code') + '.</div></div>' + pill(ds[0], ds[1]) + '</div>';
    h += '<div class="sg-fp">Fingerprint (SHA-256): ' + esc(d.sha256) + '</div>';
    h += '<div>' + (d.signers.length ? d.signers.map(function (s) { return signerRow(d, s); }).join('') : '<p class="mut sm">No signers yet. Add each person who signs, UNS included.</p>') + '</div>';
    if (d.status === 'out' && !signed && d.signers.length < 6) {
      h += addOpen[d.id]
        ? '<div class="sg-form"><label class="f">Full name<input id="sg_n_' + esc(d.id) + '" maxlength="100" autocomplete="off"></label><label class="f">Email<input id="sg_e_' + esc(d.id) + '" type="email" maxlength="254" autocomplete="off"></label></div><div class="row"><button type="button" class="btn pri sm" data-act="sgadd" data-id="' + esc(d.id) + '">Add signer</button><button type="button" class="btn sm" data-act="sgaddx" data-id="' + esc(d.id) + '">Cancel</button></div>'
        : '<div class="row"><button type="button" class="btn sm" data-act="sgaddo" data-id="' + esc(d.id) + '">Add a signer</button></div>';
    }
    h += '<div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn sm" href="/app/api/sign-docs/' + esc(d.id) + '/pdf" download>Open the PDF</a>';
    if (d.status === 'completed') h += '<a class="btn pri sm" href="/app/api/sign-docs/' + esc(d.id) + '/final" download>Download the signed PDF</a>';
    if (d.status === 'out') h += '<button type="button" class="btn sm" data-act="sgvoid" data-id="' + esc(d.id) + '">Withdraw</button>';
    if (!signed && d.status !== 'completed') h += '<button type="button" class="btn sm" data-act="sgdel" data-id="' + esc(d.id) + '">Delete</button>';
    h += '</div>';
    if (d.status === 'completed') h += '<div class="sg-fp">Signed ' + esc(when(d.completed_at)) + '. Signed file fingerprint: ' + esc(d.final_sha256 || '') + '</div>';
    return h + '</div>';
  }
  function real() {
    var h = '<div class="head"><div><h1>Contracts</h1><div class="sub">Agreements to sign on a phone. Upload the PDF, add the signers, send each one their private link. The signed PDF gets a certificate page.</div></div></div>';
    if (!D && !ERR && !busy) load();
    if (ERR) return h + '<div class="banner warn">Could not load the agreements: ' + esc(ERR) + ' <button type="button" class="btn sm" data-act="sgreload">Try again</button></div>';
    if (!D) return h + '<p class="mut">Loading the agreements...</p>';
    h += newCard();
    h += D.docs.length ? '<div class="stack">' + D.docs.map(docCard).join('') + '</div>' : '<p class="mut">No agreements yet. Upload the first one above.</p>';
    return h;
  }
  U.screens.contracts = function () {
    var sample = demo().replace(/<div class="head">[\s\S]*?<\/div><\/div><\/div>/, '');
    return '<div class="stack">' + real() + '<h2 style="margin-top:18px">Sample cards (prototype data, not real)</h2>' + sample + '</div>';
  };

  U.acts.sgreload = function () { ERR = null; load(); };
  U.acts.sgup = function () {
    var f = document.getElementById('sg_file'), file = f && f.files && f.files[0], title = val('sg_title');
    if (!title) { U.toast('Give the agreement a title.'); return; }
    if (!file) { U.toast('Pick the PDF first.'); return; }
    if (file.size > 10 * 1024 * 1024) { U.toast('Agreements can be up to 10 MB.'); return; }
    saving = true; U.render();
    api('POST', '/sign-docs', undefined, file, { 'content-type': 'application/pdf', 'x-title': encodeURIComponent(title), 'x-file-name': encodeURIComponent(file.name), 'x-email-code': document.getElementById('sg_code').checked ? '1' : '0' })
      .then(function (d) { saving = false; addOpen[d.id] = true; U.toast('Uploaded. Now add the signers.'); return load(); }).catch(fail);
  };
  U.acts.sgaddo = function (el) { addOpen[el.getAttribute('data-id')] = true; U.render(); };
  U.acts.sgaddx = function (el) { addOpen[el.getAttribute('data-id')] = false; U.render(); };
  U.acts.sgadd = function (el) {
    var id = el.getAttribute('data-id');
    if (saving) return; saving = true;
    api('POST', '/sign-docs/' + id + '/signers', { name: val('sg_n_' + id), email: val('sg_e_' + id) }).then(function () { saving = false; U.toast('Signer added.'); return load(); }).catch(fail);
  };
  U.acts.sglink = function (el) {
    var id = el.getAttribute('data-id'), sid = el.getAttribute('data-s'), d = docOf(id), s = d && d.signers.filter(function (x) { return x.id === sid; })[0];
    if (s && s.status !== 'not sent' && !confirm('Make a new link for ' + s.name + '? The old link stops working.')) return;
    api('POST', '/sign-docs/' + id + '/signers/' + sid + '/link', {}).then(function (j) { links[sid] = j.url; U.toast('Link made. It works for 7 days. Copy it and send it to this person only.'); return load(); }).catch(fail);
  };
  U.acts.sgcopy = function (el) {
    var u = links[el.getAttribute('data-s')]; if (!u) return;
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { U.toast('Link copied.'); }, function () { U.toast('Select the link and copy it.'); });
  };
  U.acts.sgoff = function (el) {
    if (!confirm('Switch this link off? The person cannot open it any more. You can make a new one.')) return;
    var sid = el.getAttribute('data-s'); delete links[sid];
    api('POST', '/sign-docs/' + el.getAttribute('data-id') + '/signers/' + sid + '/revoke', {}).then(function () { U.toast('Link switched off.'); return load(); }).catch(fail);
  };
  U.acts.sgrm = function (el) {
    if (!confirm('Remove this signer?')) return;
    api('DELETE', '/sign-docs/' + el.getAttribute('data-id') + '/signers/' + el.getAttribute('data-s')).then(function () { return load(); }).catch(fail);
  };
  U.acts.sgvoid = function (el) {
    if (!confirm('Withdraw this agreement? Every link stops working and nobody else can sign. Signatures already made are kept.')) return;
    api('POST', '/sign-docs/' + el.getAttribute('data-id') + '/void', {}).then(function () { U.toast('Withdrawn.'); return load(); }).catch(fail);
  };
  U.acts.sgdel = function (el) {
    if (!confirm('Delete this agreement and its PDF? This cannot be undone.')) return;
    api('DELETE', '/sign-docs/' + el.getAttribute('data-id')).then(function () { U.toast('Deleted.'); return load(); }).catch(fail);
  };
})();
