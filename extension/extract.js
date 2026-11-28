/* Save to UNS (1.9.10): reading a LinkedIn post from the page you are looking at.
   LinkedIn changes its page often, so every part has fallbacks, and a post is still saved by its link when nothing else can be read. */
(function () {
  var W = typeof window !== 'undefined' ? window : globalThis;
  if (W.UNSExtract) return;
  var ID = /urn:li:(activity|ugcPost|share):(\d{15,22})/, SLUG = /[-_](activity|ugcPost|share)-(\d{15,22})/;
  function postIdFrom(s) {
    if (typeof s !== 'string') return null;
    var m = ID.exec(s) || SLUG.exec(s);
    return m ? { kind: m[1], id: m[2] } : null;
  }
  function postUrl(ref) { return 'https://www.linkedin.com/feed/update/urn:li:' + ref.kind + ':' + ref.id + '/'; }
  function isPostImage(src) {
    if (typeof src !== 'string' || src.indexOf('https://media.licdn.com/') !== 0) return false;
    if (!/\/dms\/image\//.test(src)) return false;
    return !/profile-displayphoto|profile-framedphoto|company-logo|ghost|background-image|profile-originalphoto/.test(src);
  }
  function cleanText(s) {
    if (typeof s !== 'string') return '';
    return s.replace(/\r\n/g, '\n').replace(/^hashtag\n/gm, '').replace(/\s*(…|\.\.\.)\s*see more\s*$/i, '').replace(/\n{3,}/g, '\n\n').trim();
  }
  /* --- reading the page (browser only) --- */
  var TEXT = ['.update-components-text', '.feed-shared-update-v2__description', '.feed-shared-inline-show-more-text', '[data-test-id="main-feed-activity-card__commentary"]', '.attributed-text-segment-list__content'];
  var AUTHOR = ['.update-components-actor__title span[aria-hidden="true"]', '.update-components-actor__name span[aria-hidden="true"]', '.update-components-actor__name', '.feed-shared-actor__name', '.update-components-actor__title'];
  var ACTOR = '.update-components-actor, .feed-shared-actor, .update-components-header';
  function first(el, sels) { for (var i = 0; i < sels.length; i++) { var x = el.querySelector(sels[i]); if (x && (x.innerText || x.textContent || '').trim()) return x; } return null; }
  function refOf(el) {
    var attrs = ['data-urn', 'data-id', 'data-activity-urn'];
    for (var i = 0; i < attrs.length; i++) { var r = postIdFrom(el.getAttribute(attrs[i]) || ''); if (r) return r; }
    return null;
  }
  /* the posts on the page: the outermost element that names a post, so a reshare inside a post is not a second post */
  function findPosts(root) {
    var all = Array.prototype.slice.call(root.querySelectorAll('[data-urn*="urn:li:activity:"],[data-id*="urn:li:activity:"],[data-urn*="urn:li:ugcPost:"],[data-id*="urn:li:ugcPost:"],[data-urn*="urn:li:share:"]'));
    return all.filter(function (el) { var p = el.parentElement; while (p) { if (all.indexOf(p) >= 0) return false; p = p.parentElement; } return !!refOf(el); });
  }
  function readPost(el) {
    var ref = refOf(el) || postIdFrom(location.href);
    if (!ref) return null;
    var t = first(el, TEXT), a = first(el, AUTHOR), seen = {}, images = [];
    Array.prototype.slice.call(el.querySelectorAll('img')).forEach(function (im) {
      var src = im.currentSrc || im.src || '';
      if (!isPostImage(src) || seen[src] || im.closest(ACTOR)) return;
      if (im.naturalWidth && im.naturalWidth < 160) return;   // icons and avatars
      seen[src] = 1; images.push(src);
    });
    var v = el.querySelector('video[poster]');
    if (v && isPostImage(v.getAttribute('poster'))) images.push(v.getAttribute('poster'));   // a video post keeps its cover
    return { url: postUrl(ref), text: cleanText(t ? (t.innerText || t.textContent) : ''), author: a ? (a.innerText || a.textContent || '').split('\n')[0].trim() : '', images: images.slice(0, 20) };
  }
  W.UNSExtract = { postIdFrom: postIdFrom, postUrl: postUrl, isPostImage: isPostImage, cleanText: cleanText, findPosts: findPosts, readPost: readPost };
})();
