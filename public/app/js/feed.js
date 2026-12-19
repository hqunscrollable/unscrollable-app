/* LinkedIn feed card (1.8.5, one image keeps its real shape since 1.9.1.1, phone card edge to edge and Both since 1.9.1.2). One renderer for the editor preview and the client approval page, so both show the same thing.
   Builds the card with DOM calls only (no HTML from text), so nothing a person typed can run as code.
   Text is cut at 3 lines like the LinkedIn feed, with a working "...see more" and "see less".
   Images use LinkedIn's layouts for 1, 2, 3 and 4+ images. A PDF shows as a swipeable carousel of its pages (pdf.js, served from this site). */
(function () {
  if (window.UNSFeed) return;
  var css = document.createElement('style');
  css.textContent = ''
    + '.uf-card{background:#fff;color:#191919;border:1px solid #e0dfdc;border-radius:10px;overflow:hidden;font:14px/20px -apple-system,system-ui,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;text-align:left;margin:0 auto;width:100%}'
    + '.uf-card.desktop{max-width:555px}.uf-card.phone{max-width:375px;border-left:0;border-right:0;border-radius:0}'
    + '.uf-pair{display:grid;gap:14px}.uf-lab{font-size:12px;font-weight:600;color:var(--muted,#666);margin:0 0 6px}'
    + '.uf-card button.uf-arr{min-height:0;padding:0}.uf-hd{display:flex;gap:8px;padding:12px 16px 8px;align-items:center}.uf-av{width:48px;height:48px;border-radius:50%;background:#dce6f1;color:#0a66c2;display:grid;place-items:center;font-weight:700;font-size:18px;flex:0 0 48px}'
    + '.uf-nm{font-weight:600;font-size:14px;line-height:18px}.uf-sub{color:#666;font-size:12px;line-height:16px;display:flex;align-items:center;gap:0}.uf-sub svg{width:14px;height:14px;flex:0 0 14px}'
    /* 1.9.32: the real photo, the headline, the reaction badges, the feed view */
    + '.uf-av{overflow:hidden}.uf-av img{width:100%;height:100%;object-fit:cover;display:block}.uf-hd>div:last-child{min-width:0;flex:1 1 auto}'
    + '.uf-hl{color:#666;font-size:12px;line-height:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.uf-card.desktop .uf-hl{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}'
    + '.uf-rx{width:18px;height:18px;border-radius:50%;display:inline-grid;place-items:center;border:1.5px solid #fff;box-sizing:border-box;margin-left:-5px}.uf-rx:first-child{margin-left:0}.uf-rx svg{width:10px;height:10px}.uf-rx.like{background:#378fe9}.uf-rx.clap{background:#5f9b41}.uf-rx.love{background:#df704d}.uf-cnt .uf-n{margin-left:4px}'
    + '.uf-feed{background:#f4f2ee;padding:12px 0;display:flex;flex-direction:column;gap:8px;margin:0 auto;width:100%}.uf-feed.phone{max-width:390px}.uf-feed.desktop{max-width:580px;padding:16px 12px}'
    + '.uf-ghost{background:#fff;border:1px solid #e0dfdc;border-radius:10px;padding:14px 16px;display:flex;flex-direction:column;gap:8px}.uf-feed.phone .uf-ghost{border-radius:0;border-left:0;border-right:0}.uf-ghost i{display:block;height:10px;border-radius:5px;background:#e6e4e0}.uf-ghost .g-hd{display:flex;gap:8px;align-items:center}.uf-ghost .g-av{width:40px;height:40px;border-radius:50%;background:#e6e4e0;flex:0 0 40px}.uf-ghost .g-img{height:120px;border-radius:6px;background:#eceae6}'
    + '.uf-ov{position:fixed;inset:0;z-index:1000;background:rgba(15,17,21,.6);display:flex;flex-direction:column}.uf-ov-top{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;background:#fff;color:#191919;border-bottom:1px solid #e0dfdc}.uf-ov-top b{font-size:15px}.uf-ov-seg{display:flex;border:1px solid #d0d0d0;border-radius:999px;overflow:hidden}.uf-ov-seg button{border:0;background:#fff;color:#444;font:600 13px/1 inherit;padding:10px 14px;min-height:40px;cursor:pointer}.uf-ov-seg button[aria-pressed="true"]{background:#191919;color:#fff}.uf-ov-x{width:40px;height:40px;border:0;background:none;font-size:22px;cursor:pointer;color:#191919;border-radius:8px}.uf-ov-body{flex:1 1 auto;overflow:auto;background:#f4f2ee}'
    + '.uf-tw{position:relative;padding:0 16px 8px}.uf-tx{white-space:pre-wrap;overflow-wrap:anywhere}'
    + '.uf-tx.clamp{max-height:60px;overflow:hidden}'
    + '.uf-tx mark{background:#fff1a8;color:inherit;border-radius:2px}.uf-tx .uf-men{color:#0a66c2;font-weight:600}'
    + '.uf-more{position:absolute;right:16px;bottom:8px;height:20px;line-height:20px;min-height:0;border:0;border-radius:0;padding:0 0 0 36px;font:inherit;color:#666;cursor:pointer;background:linear-gradient(90deg,rgba(255,255,255,0),#fff 32px)}.uf-more:hover{color:#0a66c2;text-decoration:underline}'
    + '.uf-less{border:0;background:none;padding:0;min-height:0;margin-top:2px;font:inherit;color:#666;cursor:pointer}.uf-less:hover{color:#0a66c2;text-decoration:underline}'
    + '.uf-media{background:#f3f2ef;border-top:1px solid #e0dfdc;border-bottom:1px solid #e0dfdc}'
    + '.uf-media img{display:block;width:100%;height:100%;object-fit:cover}'
    + '.uf-g{display:grid;gap:2px}.uf-t{position:relative;overflow:hidden;background:#e9e5df}.uf-plus{position:absolute;inset:0;background:rgba(0,0,0,.55);color:#fff;display:grid;place-items:center;font-size:28px;font-weight:600}'
    + '.uf-doc-h{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#fff;font-size:12px;color:#666;border-bottom:1px solid #e0dfdc}.uf-doc-h b{color:#191919;font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:70%}'
    + '.uf-track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none}.uf-track::-webkit-scrollbar{display:none}'
    + '.uf-page{flex:0 0 100%;scroll-snap-align:start;display:grid;place-items:center;background:#f3f2ef;min-height:120px}.uf-page img{width:100%;height:auto;object-fit:contain}'
    + '.uf-doc{position:relative}.uf-arr{position:absolute;top:50%;transform:translateY(-50%);width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;font-size:20px;line-height:36px;cursor:pointer}.uf-arr.l{left:8px}.uf-arr.r{right:8px}'
    + '.uf-note{padding:24px 16px;color:#666;font-size:13px;text-align:center}'
    + '.uf-bar{display:flex;justify-content:space-around;padding:4px 8px;color:#666;font-weight:600;font-size:14px;border-top:1px solid #e8e8e8}.uf-bar span{padding:10px 8px;display:flex;align-items:center;gap:6px}.uf-bar svg{width:20px;height:20px;flex:0 0 20px}'
    + '.uf-card.phone .uf-bar span{flex-direction:column;gap:2px;font-size:12px;padding:8px 4px}'
    + '.uf-cnt{display:flex;justify-content:space-between;align-items:center;padding:6px 16px;color:#666;font-size:12px}.uf-cnt .uf-r{display:flex;align-items:center;gap:4px}.uf-cnt i{display:inline-block;width:16px;height:16px;border-radius:50%;background:#378fe9;border:1px solid #fff}'
    + '.uf-fc{display:flex;gap:8px;padding:4px 16px 14px}.uf-fc .uf-av{width:32px;height:32px;flex:0 0 32px;font-size:13px}.uf-fcb{background:#f2f2f2;border-radius:0 8px 8px 8px;padding:8px 12px;flex:1 1 auto;min-width:0}.uf-fcb .uf-tx{font-size:13px;line-height:18px}'
    /* 1.9.28: all the planned comments, one slide each */
    + '.uf-when{color:#666;font-size:12px;margin-bottom:2px}.uf-track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.uf-track::-webkit-scrollbar{display:none}.uf-track .uf-fc{flex:0 0 100%;box-sizing:border-box;scroll-snap-align:start;padding-bottom:6px}'
    + '.uf-nav{display:flex;align-items:center;justify-content:center;gap:14px;padding:0 16px 12px;color:#666;font-size:13px;font-weight:600}.uf-card .uf-arrow{width:36px;height:36px;min-height:0;padding:0;margin:0;border-radius:50%;border:1px solid #d0d0d0;background:#fff;color:#333;font-size:18px;line-height:1;cursor:pointer}';
  document.head.appendChild(css);

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function initial(name) { return (String(name || '?').trim().charAt(0) || '?').toUpperCase(); }

  /* 1.9.48: the saved @Names (set by the post editor) show in blue, like a LinkedIn tag */
  var mentionNames = [];
  function setMentions(names) { mentionNames = Array.isArray(names) ? names.filter(function (n) { return typeof n === 'string'; }) : []; }
  /* text with the highlighted words of open comments marked, and @Names in blue */
  function fillText(box, text, marks) {
    box.textContent = '';
    var spans = [];
    (marks || []).forEach(function (q) { var i = q ? text.indexOf(q) : -1; if (i >= 0) spans.push([i, i + q.length, 'mark']); });
    if (mentionNames.length && window.UNSMention) window.UNSMention.spans(text, mentionNames).forEach(function (s) { spans.push([s[0], s[1], 'men']); });
    spans.sort(function (a, b) { return a[0] - b[0]; });
    var pos = 0;
    spans.forEach(function (s) {
      if (s[0] < pos) return;
      if (s[0] > pos) box.appendChild(document.createTextNode(text.slice(pos, s[0])));
      box.appendChild(s[2] === 'mark' ? el('mark', '', text.slice(s[0], s[1])) : el('span', 'uf-men', text.slice(s[0], s[1])));
      pos = s[1];
    });
    if (pos < text.length) box.appendChild(document.createTextNode(text.slice(pos)));
  }
  /* cut at 3 lines; show "...see more" only when the text really is longer */
  function fold(wrap) {
    var tx = wrap.querySelector('.uf-tx'), more = wrap.querySelector('.uf-more'), less = wrap.querySelector('.uf-less');
    if (!tx || !more) return;
    if (wrap.getAttribute('data-open') === '1') { tx.classList.remove('clamp'); more.style.display = 'none'; less.style.display = tx.scrollHeight > 64 ? '' : 'none'; return; }
    tx.classList.add('clamp'); less.style.display = 'none';
    more.style.display = tx.scrollHeight > tx.clientHeight + 2 ? '' : 'none';
  }
  function textBlock(text, marks, id) {
    var wrap = el('div', 'uf-tw'), tx = el('div', 'uf-tx clamp'), more = el('button', 'uf-more', '...see more'), less = el('button', 'uf-less', 'see less');
    if (id) tx.id = id;
    more.type = less.type = 'button';
    fillText(tx, text, marks);
    more.addEventListener('click', function () { wrap.setAttribute('data-open', '1'); fold(wrap); });
    less.addEventListener('click', function () { wrap.setAttribute('data-open', '0'); fold(wrap); });
    wrap.appendChild(tx); wrap.appendChild(more); wrap.appendChild(less);
    var tries = 0; (function check() { if (wrap.isConnected) fold(wrap); else if (tries++ < 30) requestAnimationFrame(check); })();
    return wrap;
  }

  function img(src, alt) { var i = el('img'); i.src = src; i.alt = alt || ''; i.loading = 'lazy'; i.decoding = 'async'; return i; }
  /* one image keeps its shape: portrait down to 3:4, landscape up to 1.91:1. An unknown size is null, never a guess. */
  function ratio(f) {
    var w = f && +f.w, h = f && +f.h;
    if (!(w > 0) || !(h > 0)) return null;
    return Math.max(0.75, Math.min(1.91, w / h));
  }
  function single(f, urlOf) {
    var t = el('div', 'uf-t'), i = img(urlOf(f), f.name), r = ratio(f);
    t.style.aspectRatio = String(r || 1);   // square while an unknown size loads
    /* the real image always wins, so a missing or wrong saved size still shows the right shape */
    i.addEventListener('load', function () { var real = ratio({ w: i.naturalWidth, h: i.naturalHeight }); if (real) t.style.aspectRatio = String(real); });
    t.appendChild(i); return t;
  }
  function images(files, urlOf) {
    var n = files.length, box = el('div', 'uf-media');
    if (n === 1) { box.appendChild(single(files[0], urlOf)); return box; }
    var g = el('div', 'uf-g'); box.appendChild(g);
    if (n === 2) { g.style.gridTemplateColumns = '1fr 1fr'; files.forEach(function (f) { var t = el('div', 'uf-t'); t.style.aspectRatio = '1'; t.appendChild(img(urlOf(f), f.name)); g.appendChild(t); }); return box; }
    if (n === 3) {
      g.style.gridTemplateColumns = '2fr 1fr'; g.style.gridTemplateRows = '1fr 1fr'; g.style.aspectRatio = '3 / 2';
      files.forEach(function (f, i) { var t = el('div', 'uf-t'); if (i === 0) t.style.gridRow = 'span 2'; t.appendChild(img(urlOf(f), f.name)); g.appendChild(t); });
      return box;
    }
    g.style.gridTemplateColumns = 'repeat(3, 1fr)';
    files.slice(0, 4).forEach(function (f, i) {
      var t = el('div', 'uf-t'); t.style.aspectRatio = i === 0 ? '16 / 9' : '1'; if (i === 0) t.style.gridColumn = 'span 3';
      t.appendChild(img(urlOf(f), f.name));
      if (i === 3 && n > 4) t.appendChild(el('div', 'uf-plus', '+' + (n - 4)));
      g.appendChild(t);
    });
    return box;
  }

  /* PDF pages are rendered once per file and kept, so typing in the editor does not redraw them */
  var pdfCache = {}, pdfLib = null;
  function loadPdfLib() {
    if (!pdfLib) pdfLib = import('/app/vendor/pdfjs/pdf.min.mjs').then(function (m) { m.GlobalWorkerOptions.workerSrc = '/app/vendor/pdfjs/pdf.worker.min.mjs'; return m; });
    return pdfLib;
  }
  function pdfPages(url) {
    if (!pdfCache[url]) pdfCache[url] = loadPdfLib().then(function (lib) {
      var src = { url: url, isEvalSupported: false };
      if (url.indexOf('data:') === 0) {   // the client door hands over the file as data, so its token never sits in an address
        var bin = atob(url.split(',')[1] || ''), bytes = new Uint8Array(bin.length);
        for (var j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
        src = { data: bytes, isEvalSupported: false };
      }
      return lib.getDocument(src).promise.then(function (doc) {
        var n = Math.min(doc.numPages, 30), out = [], chain = Promise.resolve();
        for (var i = 1; i <= n; i++) (function (k) {
          chain = chain.then(function () { return doc.getPage(k); }).then(function (page) {
            var v1 = page.getViewport({ scale: 1 }), scale = Math.min(2.5, 1100 / v1.width), vp = page.getViewport({ scale: scale });
            var c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
            return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { out.push({ src: c.toDataURL('image/jpeg', 0.86), r: v1.width / v1.height }); });
          });
        })(i);
        return chain.then(function () { return { pages: out, total: doc.numPages }; });
      });
    });
    return pdfCache[url];
  }
  function pdfDoc(f, url) {
    var box = el('div', 'uf-media'), head = el('div', 'uf-doc-h'), count = el('span', '', 'Loading pages...');
    head.appendChild(el('b', '', f.name || 'Document')); head.appendChild(count); box.appendChild(head);
    var doc = el('div', 'uf-doc'), track = el('div', 'uf-track'); doc.appendChild(track); box.appendChild(doc);
    var wait = el('div', 'uf-page'); wait.appendChild(el('div', 'uf-note', 'Loading the PDF...')); track.appendChild(wait);
    pdfPages(url).then(function (res) {
      track.textContent = '';
      res.pages.forEach(function (p, i) { var pg = el('div', 'uf-page'); pg.style.aspectRatio = String(p.r); pg.appendChild(img(p.src, 'Page ' + (i + 1))); track.appendChild(pg); });
      var total = res.pages.length, cur = 0;
      function show() { count.textContent = (cur + 1) + ' / ' + res.total + ' pages'; }
      function go(d) { cur = Math.max(0, Math.min(total - 1, cur + d)); track.scrollTo({ left: cur * track.clientWidth, behavior: 'smooth' }); show(); }
      track.addEventListener('scroll', function () { var c = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); if (c !== cur) { cur = c; show(); } });
      if (total > 1) { var l = el('button', 'uf-arr l', '‹'), r = el('button', 'uf-arr r', '›'); l.type = r.type = 'button'; l.setAttribute('aria-label', 'Previous page'); r.setAttribute('aria-label', 'Next page'); l.addEventListener('click', function () { go(-1); }); r.addEventListener('click', function () { go(1); }); doc.appendChild(l); doc.appendChild(r); }
      show();
    }).catch(function () { track.textContent = ''; var p = el('div', 'uf-page'); p.appendChild(el('div', 'uf-note', 'The PDF could not be shown here. It will still be attached.')); track.appendChild(p); count.textContent = ''; });
    return box;
  }

  /* 1.9.9: simple line icons we drew ourselves (thumb, speech bubble, two arrows, paper plane), built with DOM calls */
  /* 1.9.32: our own line icons in LinkedIn's style (not LinkedIn's files) */
  var ICONS = [['Like', 'M7.5 10.5V20H4.5a1 1 0 0 1-1-1v-7.5a1 1 0 0 1 1-1h3zM7.5 10.5l3.6-6.3a1.6 1.6 0 0 1 2.9 1.2l-.8 3.6h5.2a2 2 0 0 1 1.9 2.5l-1.7 6.8a2.3 2.3 0 0 1-2.2 1.7H7.5'],
    ['Comment', 'M20 12.5c0 3.9-3.6 7-8 7-1.2 0-2.3-.2-3.3-.6L4 20l1.2-3.6C4.4 15.3 4 13.9 4 12.5c0-3.9 3.6-7 8-7s8 3.1 8 7zM8.5 11h7M8.5 14h4.5'],
    ['Repost', 'M17 3.5l3 3-3 3M20 6.5H8.5A4.5 4.5 0 0 0 4 11v1M7 20.5l-3-3 3-3M4 17.5h11.5A4.5 4.5 0 0 0 20 13v-1'],
    ['Send', 'M21 3L10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5 21 3z']];
  var GLOBE = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.6 5.6 3.6 9s-1.1 6.4-3.6 9c-2.5-2.6-3.6-5.6-3.6-9S9.5 5.6 12 3z';
  var RX = [['like', 'M7 10.5V19H5V10.5h2zm2 8.5v-8.5l3-5.3c1 0 1.7.8 1.5 1.8l-.6 3h4.3c1 0 1.6.9 1.4 1.8l-1.3 5.6c-.2.9-.9 1.6-1.9 1.6H9z'], ['clap', 'M8 13l3-6 2 1-2 5 4-6 2 1-3 6 3-3 1.5 1.3-4.5 5.2c-1.3 1.5-3.6 1.8-5.2.6-1.4-1-1.9-3-1-4.6z'], ['love', 'M12 19s-7-4.4-7-9.3C5 7.4 6.8 6 8.7 6c1.4 0 2.6.8 3.3 2 .7-1.2 1.9-2 3.3-2C17.2 6 19 7.4 19 9.7 19 14.6 12 19 12 19z']];
  function badge(kind, d) {
    var b = el('span', 'uf-rx ' + kind), NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); p.setAttribute('fill', '#fff'); s.appendChild(p); b.appendChild(s); return b;
  }
  /* only our own photo links, or a plain image data link (the client pages get the photo inline) */
  function photoOk(u) {
    if (typeof u !== 'string' || u.length > 140000) return false;
    return /^\/app\/api\/avatar\/(user|client|lead|watch)\/\w+(\?v=\d+)?$/.test(u) || /^\/app\/people\/(tabish|ali|mehak)\.png$/.test(u) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/]+=*$/.test(u);
  }
  function avatar(name, photo) {
    var a = el('div', 'uf-av');
    if (photoOk(photo)) { var i = el('img'); i.src = photo; i.alt = ''; i.decoding = 'async'; a.appendChild(i); i.addEventListener('error', function () { a.textContent = initial(name); }); }
    else a.textContent = initial(name);
    return a;
  }
  function icon(d) {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('stroke-linecap', 'round');
    p.setAttribute('d', d); s.appendChild(p); return s;
  }
  function fmtNum(v) { return Number(v).toLocaleString('en-US'); }
  /* 1.9.28: every comment that goes under the post. The plan wins; with no plan it is the single first comment. */
  function whenText(c) {
    var m = c.after_min;
    var t = m == null ? '' : m === 0 ? 'As it goes live' : m < 60 ? m + ' min after' : (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min after' : (m / 60) + ' h after');
    return t + (c.pin ? (t ? ' · pinned' : 'Pinned') : '');
  }
  function commentList(first, plan) {
    var l = (plan || []).filter(function (c) { return c && c.text; }).map(function (c) { return { text: String(c.text), when: whenText(c) }; });
    return l.length ? l : first ? [{ text: String(first), when: '' }] : [];
  }
  function oneComment(name, c, photo) {
    var fc = el('div', 'uf-fc'), b = el('div', 'uf-fcb');
    fc.appendChild(avatar(name, photo));
    b.appendChild(el('div', 'uf-nm', name || '')); if (c.when) b.appendChild(el('div', 'uf-when', c.when));
    var t = el('div', 'uf-tx'); t.textContent = c.text; b.appendChild(t);
    fc.appendChild(b); return fc;
  }
  function slider(name, list, photo) {
    var box = el('div', 'uf-fcs'), track = el('div', 'uf-track'), nav = el('div', 'uf-nav'), count = el('span', 'uf-count', '1 of ' + list.length), at = 0;
    count.setAttribute('aria-live', 'polite');
    list.forEach(function (c) { track.appendChild(oneComment(name, c, photo)); });
    function show(i) { at = Math.max(0, Math.min(list.length - 1, i)); count.textContent = (at + 1) + ' of ' + list.length; }
    function arrow(sign, label, step) {
      var b = el('button', 'uf-arrow', sign); b.setAttribute('type', 'button'); b.setAttribute('aria-label', label);
      b.addEventListener('click', function () { show(at + step); var x = at * track.clientWidth; if (track.scrollTo) track.scrollTo({ left: x, behavior: 'smooth' }); else track.scrollLeft = x; });
      return b;
    }
    /* a swipe moves the track by itself; only the counter follows */
    track.addEventListener('scroll', function () { if (track.clientWidth) show(Math.round(track.scrollLeft / track.clientWidth)); });
    nav.appendChild(arrow('‹', 'Previous comment', -1)); nav.appendChild(count); nav.appendChild(arrow('›', 'Next comment', 1));
    box.appendChild(track); box.appendChild(nav); return box;
  }
  /* opts: name, sub, body, marks (array of quotes), textId, files [{id,kind,w,h,name}], urlOf(file), firstComment or comments [{text, when}], size ('desktop' or 'phone'), counts {reactions, comments, reposts} */
  function card(opts) {
    var c = el('div', 'uf-card ' + (opts.size === 'phone' ? 'phone' : 'desktop'));
    var hd = el('div', 'uf-hd'), who = el('div');
    hd.appendChild(avatar(opts.name, opts.photo));
    who.appendChild(el('div', 'uf-nm', opts.name || 'Choose whose post it is'));
    if (opts.headline) who.appendChild(el('div', 'uf-hl', String(opts.headline)));
    var sub = el('div', 'uf-sub'); sub.appendChild(document.createTextNode((opts.sub && opts.sub !== 'Now' ? opts.sub : '1h') + ' • ')); sub.appendChild(icon(GLOBE)); who.appendChild(sub);
    hd.appendChild(who); c.appendChild(hd);
    c.appendChild(textBlock(String(opts.body || ''), opts.marks, opts.textId));
    var files = (opts.files || []).filter(function (f) { return f && f.id; });
    var pdf = files.filter(function (f) { return f.kind === 'pdf'; })[0], ims = files.filter(function (f) { return f.kind === 'image'; });
    if (pdf) c.appendChild(pdfDoc(pdf, opts.urlOf(pdf)));
    else if (ims.length) c.appendChild(images(ims, opts.urlOf));
    /* 1.9.9: the reactions and comments line, from the post's numbers when it has them */
    var n = opts.counts || null;
    if (n && (n.reactions || n.comments || n.reposts)) {
      var cnt = el('div', 'uf-cnt'), l = el('span', 'uf-r'), parts = [];
      if (n.reactions) { RX.forEach(function (x) { l.appendChild(badge(x[0], x[1])); }); l.appendChild(el('span', 'uf-n', fmtNum(n.reactions))); }
      if (n.comments) parts.push(fmtNum(n.comments) + (n.comments === 1 ? ' comment' : ' comments'));
      if (n.reposts) parts.push(fmtNum(n.reposts) + (n.reposts === 1 ? ' repost' : ' reposts'));
      cnt.appendChild(l); cnt.appendChild(el('span', '', parts.join(' · '))); c.appendChild(cnt);
    }
    var bar = el('div', 'uf-bar'); ICONS.forEach(function (x) { var s = el('span'); s.appendChild(icon(x[1])); s.appendChild(document.createTextNode(x[0])); bar.appendChild(s); }); c.appendChild(bar);
    var cms = opts.comments || commentList(opts.firstComment, null);
    if (cms.length === 1) c.appendChild(oneComment(opts.name, cms[0], opts.photo));
    else if (cms.length > 1) c.appendChild(slider(opts.name, cms, opts.photo));
    return c;
  }
  /* 1.9.32: See it in the feed. The post between two grey placeholder posts, so you see how it stops the scroll. */
  function ghost(img) {
    var g = el('div', 'uf-ghost'), hd = el('div', 'g-hd'), lines = el('div');
    hd.appendChild(el('span', 'g-av')); lines.style.flex = '1'; [60, 40].forEach(function (w) { var i = el('i'); i.style.width = w + '%'; i.style.marginBottom = '6px'; lines.appendChild(i); }); hd.appendChild(lines); g.appendChild(hd);
    [92, 84, 70].forEach(function (w) { var i = el('i'); i.style.width = w + '%'; g.appendChild(i); });
    if (img) g.appendChild(el('div', 'g-img'));
    g.setAttribute('aria-hidden', 'true'); return g;
  }
  function feedView(opts, size) {
    var s = size === 'desktop' ? 'desktop' : 'phone', f = el('div', 'uf-feed ' + s);
    f.appendChild(ghost(true)); f.appendChild(card(Object.assign({}, opts, { size: s, textId: null }))); f.appendChild(ghost(false));
    return f;
  }
  /* the full-screen view with a Phone / Computer switch. Escape or the cross closes it. */
  function openFeed(opts, size) {
    var old = document.querySelector('.uf-ov'); if (old) old.remove();
    var back = document.activeElement, ov = el('div', 'uf-ov'), top = el('div', 'uf-ov-top'), seg = el('div', 'uf-ov-seg'), body = el('div', 'uf-ov-body'), x = el('button', 'uf-ov-x', '×'), cur = size === 'desktop' ? 'desktop' : 'phone';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'The post in the feed');
    top.appendChild(el('b', '', 'In the feed'));
    var btns = [['phone', 'Phone'], ['desktop', 'Computer']].map(function (v) {
      var b = el('button', '', v[1]); b.type = 'button'; b.addEventListener('click', function () { cur = v[0]; draw(); }); seg.appendChild(b); return [v[0], b];
    });
    function draw() { btns.forEach(function (b) { b[1].setAttribute('aria-pressed', String(b[0] === cur)); }); body.textContent = ''; body.appendChild(feedView(opts, cur)); }
    function close() { document.removeEventListener('keydown', key); ov.remove(); if (back && back.focus) back.focus(); }
    function key(e) { if (e.key === 'Escape') close(); }
    x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', close);
    top.appendChild(seg); top.appendChild(x); ov.appendChild(top); ov.appendChild(body);
    document.addEventListener('keydown', key); document.body.appendChild(ov); draw(); x.focus();
    return ov;
  }
  /* update only the words of a card already on screen (used while typing) */
  function setText(cardEl, text, marks) {
    var wrap = cardEl && cardEl.querySelector('.uf-tw'); if (!wrap) return;
    fillText(wrap.querySelector('.uf-tx'), String(text || ''), marks); fold(wrap);
  }
  /* Both (editor only): the phone card and the desktop card of one post, one above the other, each with its own see more */
  function pair(opts) {
    var box = el('div', 'uf-pair');
    [['phone', 'Phone'], ['desktop', 'Desktop']].forEach(function (s) {
      var one = el('div'); one.appendChild(el('div', 'uf-lab', s[1]));
      one.appendChild(card(Object.assign({}, opts, { size: s[0], textId: null }))); box.appendChild(one);
    });
    return box;
  }
  /* the preview size a person picked, remembered per device. Only known sizes are used or saved, and blocked storage never breaks the page. */
  var SIZES = ['phone', 'desktop', 'both'];
  function pickSize(v, fallback, allowed) { return typeof v === 'string' && (allowed || SIZES).indexOf(v) >= 0 ? v : fallback; }
  function loadSize(st, key, fallback, allowed) { try { return pickSize(st ? st.getItem(key) : null, fallback, allowed); } catch (e) { return fallback; } }
  function saveSize(st, key, v, allowed) { if (pickSize(v, null, allowed) !== v || !st) return; try { st.setItem(key, v); } catch (e) { /* private mode: this visit only */ } }
  window.addEventListener('resize', function () { [].forEach.call(document.querySelectorAll('.uf-tw'), fold); });
  window.UNSFeed = { photoOk: photoOk, feedView: feedView, openFeed: openFeed, commentList: commentList, card: card, pair: pair, setText: setText, setMentions: setMentions, ratio: ratio, pickSize: pickSize, loadSize: loadSize, saveSize: saveSize };
})();
