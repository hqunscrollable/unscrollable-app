/* Save to UNS (1.9.10, Inspiration since 1.9.12): the part that talks to the app. It only listens to our own script on LinkedIn pages,
   only downloads images from LinkedIn's image server, and sends only the button key (no cookies) to the app. */
var IMG_OK = /^https:\/\/media\.licdn\.com\//, MAX = 15 * 1024 * 1024;
function settings() { return chrome.storage.local.get(['base', 'key']).then(function (s) { return { base: (s.base || 'https://unscrollable.studio').replace(/\/+$/, ''), key: s.key || '' }; }); }
function okBase(b) { return b === 'https://unscrollable.studio' || /^http:\/\/localhost(:\d{1,5})?$/.test(b); }
function call(s, method, path, body, type) {
  var h = { authorization: 'Bearer ' + s.key };
  if (body && !type) h['content-type'] = 'application/json';
  if (type) h['content-type'] = 'application/octet-stream';
  return fetch(s.base + '/app/api' + path, { method: method, headers: h, body: type ? body : body ? JSON.stringify(body) : undefined, credentials: 'omit' })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._s = r.status; return j; }); });
}
/* the post's images, one by one, to the saved post or idea. Only LinkedIn's image server. */
function images(s, post, path) {
  var imgs = (post.images || []).filter(function (u) { return IMG_OK.test(u); }), done = 0, missed = 0;
  return imgs.reduce(function (p, u) {
    return p.then(function () {
      return fetch(u, { credentials: 'omit' }).then(function (ir) { if (!ir.ok) throw new Error('image'); return ir.blob(); })
        .then(function (b) { if (!b.size || b.size > MAX || !/^image\//.test(b.type)) throw new Error('image'); return call(s, 'POST', path, b, b.type); })
        .then(function (x) { if (x._s === 200) done++; else missed++; }).catch(function () { missed++; });
    });
  }, Promise.resolve()).then(function () { return { images: done, missed: missed }; });
}
function ready() {
  return settings().then(function (s) {
    if (!s.key) throw { error: 'Open the Save to UNS settings (the puzzle icon in Chrome) and paste your button key.' };
    if (!okBase(s.base)) throw { error: 'The app address in the settings is not the UNS app.' };
    return s;
  });
}
/* Inspiration: a post we like from anyone */
function inspire(s, post, extra) {
  return call(s, 'POST', '/save/inspiration', { url: post.url, text: post.text || '', author: post.author || '', author_url: post.author_url || '' }).then(function (r) {
    if (r._s !== 200) return { error: r.error || 'The app said no (' + r._s + ').' };
    var base = Object.assign({ ok: true, inspiration: true, created: r.created, images: 0, missed: 0 }, extra || {});
    if (r.has_files) return base;
    return images(s, post, '/save/inspiration/' + r.id + '/image').then(function (x) { return Object.assign(base, x); });
  });
}
/* Save to UNS: one of our posts or a client's. A post by someone else goes to Inspiration instead, and the button offers "It is ours". */
/* 1.9.27: numbers from the Post analytics page. The app reads the page text, finds the post (or makes it) and keeps a reading. */
function numbers(s, msg) {
  var body = { url: msg.url, text: String(msg.text || '').slice(0, 40000) };
  if (msg.whose && msg.whose.for_founder) body.for_founder = msg.whose.for_founder;
  if (msg.whose && msg.whose.client_id) body.client_id = msg.whose.client_id;
  return call(s, 'POST', '/save/numbers', body).then(function (r) {
    if (r._s === 400 && r.needs_whose) return call(s, 'GET', '/save/whose').then(function (w) { return { needs_whose: true, people: w }; });
    if (r._s !== 200) return { error: r.error || 'The app said no (' + r._s + ').' };
    return { ok: true, created: r.created, numbers: r.numbers };
  });
}
/* 1.9.37: one group of rows of the Post performance table (up to 25). The app finds each post by its link and never makes posts. */
function bulkNumbers(s, msg) {
  return call(s, 'POST', '/save/numbers-bulk', { head: msg.head, rows: msg.rows }).then(function (r) {
    if (r._s !== 200) return { error: r.error || 'The app said no (' + r._s + ').' };
    return { ok: true, updated: r.updated, not_found: r.not_found, not_live: r.not_live, bad: r.bad, empty: r.empty };
  });
}
/* 1.9.27: one post of "Save all on this page". Never goes to Inspiration: a post that is not theirs is skipped. */
function saveOne(s, post, whose) {
  var body = { url: post.url, text: post.text || '', author: post.author || '', author_url: post.author_url || '', format: post.format || null };
  if (whose && whose.for_founder) body.for_founder = whose.for_founder;
  if (whose && whose.client_id) body.client_id = whose.client_id;
  return call(s, 'POST', '/save/linkedin', body).then(function (r) {
    if (r._s === 400 && r.needs_whose) return call(s, 'GET', '/save/whose').then(function (w) { return { needs_whose: true, people: w }; });
    if (r._s !== 200) return { error: r.error || 'The app said no (' + r._s + ').' };
    if (r.has_files) return { ok: true, created: r.created, images: 0, missed: 0 };
    return images(s, post, '/save/linkedin/' + r.id + '/image').then(function (x) { return Object.assign({ ok: true, created: r.created }, x); });
  });
}
function save(s, post, whose) {
  var body = { url: post.url, text: post.text || '', author: post.author || '', author_url: post.author_url || '', format: post.format || null };
  if (whose && whose.for_founder) body.for_founder = whose.for_founder;
  if (whose && whose.client_id) body.client_id = whose.client_id;
  return call(s, 'POST', '/save/linkedin', body).then(function (r) {
    if (r._s === 400 && r.needs_whose) return call(s, 'GET', '/save/whose').then(function (w) { return inspire(s, post, { stranger: true, people: w }); });
    if (r._s !== 200) return { error: r.error || 'The app said no (' + r._s + ').' };
    if (r.has_files) return { ok: true, created: r.created, images: 0, missed: 0, had: true };
    return images(s, post, '/save/linkedin/' + r.id + '/image').then(function (x) { return Object.assign({ ok: true, created: r.created }, x); });
  });
}
chrome.runtime.onMessage.addListener(function (msg, sender, reply) {
  if (sender.id !== chrome.runtime.id || !sender.url || sender.url.indexOf('https://www.linkedin.com/') !== 0) return false;
  if (!msg) return false;
  if (msg.type === 'numbers') {   // 1.9.27
    if (typeof msg.url !== 'string' || typeof msg.text !== 'string') return false;
    ready().then(function (s) { return numbers(s, msg); })
      .catch(function (e) { return e && e.error ? e : { error: 'Could not reach the UNS app. Check your internet and try again.' }; })
      .then(reply);
    return true;
  }
  if (msg.type === 'bulknumbers') {   // 1.9.37
    if (!Array.isArray(msg.head) || msg.head.length > 30 || !Array.isArray(msg.rows) || msg.rows.length > 25) return false;
    ready().then(function (s) { return bulkNumbers(s, msg); })
      .catch(function (e) { return e && e.error ? e : { error: 'Could not reach the UNS app. Check your internet and try again.' }; })
      .then(reply);
    return true;
  }
  if ((msg.type !== 'save' && msg.type !== 'inspire' && msg.type !== 'saveone') || !msg.post || typeof msg.post.url !== 'string') return false;
  ready().then(function (s) { return msg.type === 'inspire' ? inspire(s, msg.post) : msg.type === 'saveone' ? saveOne(s, msg.post, msg.whose) : save(s, msg.post, msg.whose); })
    .catch(function (e) { return e && e.error ? e : { error: 'Could not reach the UNS app. Check your internet and try again.' }; })
    .then(reply);
  return true;   // the answer comes later
});
