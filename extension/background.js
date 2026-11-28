/* Save to UNS (1.9.10): the part that talks to the app. It only listens to our own script on LinkedIn pages,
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
function save(post, whose) {
  return settings().then(function (s) {
    if (!s.key) return { error: 'Open the Save to UNS settings (the puzzle icon in Chrome) and paste your button key.' };
    if (!okBase(s.base)) return { error: 'The app address in the settings is not the UNS app.' };
    var body = { url: post.url, text: post.text || '', author: post.author || '' };
    if (whose && whose.for_founder) body.for_founder = whose.for_founder;
    if (whose && whose.client_id) body.client_id = whose.client_id;
    return call(s, 'POST', '/save/linkedin', body).then(function (r) {
      if (r._s === 400 && r.needs_whose) return call(s, 'GET', '/save/whose').then(function (w) { return { needs_whose: true, people: w }; });
      if (r._s !== 200) return { error: r.error || 'The app said no (' + r._s + ').' };
      var imgs = (post.images || []).filter(function (u) { return IMG_OK.test(u); });
      if (r.has_files || !imgs.length) return { ok: true, created: r.created, images: 0, missed: 0, had: !!r.has_files, base: s.base };
      var done = 0, missed = 0;
      return imgs.reduce(function (p, u) {
        return p.then(function () {
          return fetch(u, { credentials: 'omit' }).then(function (ir) { if (!ir.ok) throw new Error('image'); return ir.blob(); })
            .then(function (b) { if (!b.size || b.size > MAX || !/^image\//.test(b.type)) throw new Error('image'); return call(s, 'POST', '/save/linkedin/' + r.id + '/image', b, b.type); })
            .then(function (x) { if (x._s === 200) done++; else missed++; }).catch(function () { missed++; });
        });
      }, Promise.resolve()).then(function () { return { ok: true, created: r.created, images: done, missed: missed, base: s.base }; });
    });
  }).catch(function () { return { error: 'Could not reach the UNS app. Check your internet and try again.' }; });
}
chrome.runtime.onMessage.addListener(function (msg, sender, reply) {
  if (sender.id !== chrome.runtime.id || !sender.url || sender.url.indexOf('https://www.linkedin.com/') !== 0) return false;
  if (!msg || msg.type !== 'save' || !msg.post || typeof msg.post.url !== 'string') return false;
  save(msg.post, msg.whose).then(reply);
  return true;   // the answer comes later
});
