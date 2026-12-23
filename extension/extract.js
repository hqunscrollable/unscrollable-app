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
    return s.replace(/\r\n/g, '\n').replace(/^hashtag\n/gm, '').replace(/\s*(…|\.\.\.)\s*(see\s+)?more\s*$/i, '').replace(/\n{3,}/g, '\n\n').trim();
  }
  /* 1.9.27: which page we are on, the post of an analytics page, the profile of an activity page */
  function hostOk(u) { return /^https:\/\/www\.linkedin\.com\//.test(String(u)); }
  function pageKind(href) {
    if (!hostOk(href)) return null;
    var path = String(href).replace(/^https:\/\/www\.linkedin\.com/, '');
    if (/^\/analytics\/post-summary\//.test(path)) return 'analytics';
    if (/^\/analytics\/post-performance\//.test(path)) return 'performance';
    if (/^\/in\/[^/?#]+\/recent-activity\//.test(path)) return 'activity';
    if (/^\/company\/[^/?#]+\/posts(\/|\?|$)/.test(path)) return 'company';
    return null;
  }
  function isLoadMore(text) { return /^load more$/i.test(String(text || '').replace(/\s+/g, ' ').trim()); }
  function analyticsPostUrl(href) { var r = postIdFrom(String(href || '')); return r ? postUrl(r) : null; }
  /* 1.9.37: bulk numbers on the Post performance page. Press Load more until the table stops growing (3 presses with nothing new), never more than 60 presses. */
  function nextLoad(st, count, hasButton) {
    var still = count > st.last ? 0 : st.still + 1, press = !!hasButton && still < 3 && st.presses < 60;
    return { press: press, st: { presses: st.presses + (press ? 1 : 0), still: still, last: count } };
  }
  /* one table row: the post link and each cell's text, clipped. A row with no post link is no row. */
  function rowFrom(href, cells) {
    var url = analyticsPostUrl(href); if (!url) return null;
    return { url: url, cells: (Array.isArray(cells) ? cells : []).slice(0, 30).map(function (c) { return String(c == null ? '' : c).slice(0, 40); }) };
  }
  /* 1.9.37: what the page itself says the post is. Pictures and GIFs are left to the app, which sees the files. */
  function formatOf(f) {
    if (!f || typeof f !== 'object') return null;
    if (f.video) return 'video';
    if (f.doc) return 'carousel';
    if ((f.images || 0) >= 2) return 'carousel';
    if (f.article && !f.images) return 'link';
    return null;
  }
  function chunk(list, n) { var out = []; for (var i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; }
  function addUp(answers) {
    var t = { updated: 0, not_found: 0, not_live: 0, bad: 0, empty: 0, failed: 0 };
    (answers || []).forEach(function (a) {
      if (!a || a.error) { t.failed++; return; }
      ['updated', 'not_found', 'not_live', 'bad', 'empty'].forEach(function (k) { t[k] += Number(a[k]) || 0; });
    });
    return t;
  }
  function profileOf(href) {
    if (typeof href !== 'string') return null;
    var m = /linkedin\.com\/in\/([^/?#]{2,100})/i.exec(href) || /^\/in\/([^/?#]{2,100})/.exec(href);
    if (!m) return null;
    try { return decodeURIComponent(m[1]).toLowerCase(); } catch (e) { return null; }
  }
  /* 1.9.51: on a person's Activity page, what they shared from others is not theirs */
  function byPageOwner(post, href) {
    var me = profileOf(href);
    return !(me && post && post.author_url && profileOf(post.author_url) !== me);
  }
  /* --- reading the page (browser only) --- */
  var TEXT = ['[data-testid="expandable-text-box"]', '.update-components-text', '.feed-shared-update-v2__description', '.feed-shared-inline-show-more-text', '[data-test-id="main-feed-activity-card__commentary"]', '.attributed-text-segment-list__content'];
  var AUTHOR = ['.update-components-actor__title span[aria-hidden="true"]', '.update-components-actor__name span[aria-hidden="true"]', '.update-components-actor__name', '.feed-shared-actor__name', '.update-components-actor__title'];
  var ACTOR = '.update-components-actor, .feed-shared-actor, .update-components-header';
  function first(el, sels) { for (var i = 0; i < sels.length; i++) { var x = el.querySelector(sels[i]); if (x && (x.innerText || x.textContent || '').trim()) return x; } return null; }
  function refOf(el) {
    var attrs = ['data-uns-urn', 'data-urn', 'data-id', 'data-activity-urn'];   // data-uns-urn: set by page.js on LinkedIn's new feed
    for (var i = 0; i < attrs.length; i++) { var r = postIdFrom(el.getAttribute(attrs[i]) || ''); if (r) return r; }
    return null;
  }
  /* the posts on the page: the outermost element that names a post, so a reshare inside a post is not a second post */
  function findPosts(root) {
    var all = Array.prototype.slice.call(root.querySelectorAll('[data-uns-urn],[data-urn*="urn:li:activity:"],[data-id*="urn:li:activity:"],[data-urn*="urn:li:ugcPost:"],[data-id*="urn:li:ugcPost:"],[data-urn*="urn:li:share:"]'));
    return all.filter(function (el) { var p = el.parentElement; while (p) { if (all.indexOf(p) >= 0) return false; p = p.parentElement; } return !!refOf(el); });
  }
  /* the author: the old named block, or on the new feed the last named profile link before the post text (not a "liked this" line above it) */
  function authorOf(el, textEl) {
    var a = first(el, AUTHOR); if (a) return (a.innerText || a.textContent || '').split('\n')[0].trim();
    var links = Array.prototype.slice.call(el.querySelectorAll('a[href*="/in/"], a[href*="/company/"]')).filter(function (x) { return (x.innerText || '').trim(); });
    var before = textEl ? links.filter(function (x) { return x.compareDocumentPosition(textEl) & 4; }) : links;
    var pick = before.length ? before[before.length - 1] : links[0];
    return pick ? (pick.innerText || '').trim().split('\n')[0].trim() : '';
  }
  /* LinkedIn cuts long text until "more" is pressed, so press it first. Only that button, only inside this post. */
  var MORE = /^(…|\.\.\.)?\s*(see\s+)?more$/i;
  function openMore(el) {
    var b = Array.prototype.slice.call(el.querySelectorAll('button')).filter(function (x) { return MORE.test((x.innerText || x.textContent || '').trim()); })[0];
    if (!b) return Promise.resolve();
    try { b.click(); } catch (e) { return Promise.resolve(); }
    return new Promise(function (r) { setTimeout(r, 450); });
  }
  /* 1.9.27: the author's profile link, so a client is found even when their LinkedIn name differs from the app */
  function authorUrlOf(el, textEl) {
    var actor = el.querySelector(ACTOR), a = actor && actor.querySelector('a[href*="/in/"]');
    if (!a) {
      var links = Array.prototype.slice.call(el.querySelectorAll('a[href*="/in/"]'));
      var before = textEl ? links.filter(function (x) { return x.compareDocumentPosition(textEl) & 4; }) : links;
      a = before.length ? before[before.length - 1] : null;
    }
    var slug = a ? profileOf(a.getAttribute('href') || '') : null;
    return slug ? 'https://www.linkedin.com/in/' + encodeURIComponent(slug) + '/' : '';
  }
  function readPost(el) {
    var ref = refOf(el) || postIdFrom(location.href);
    if (!ref) return null;
    var t = first(el, TEXT), seen = {}, images = [], author = authorOf(el, t), authorUrl = authorUrlOf(el, t);
    Array.prototype.slice.call(el.querySelectorAll('img')).forEach(function (im) {
      var src = im.currentSrc || im.src || '';
      if (!isPostImage(src) || seen[src] || im.closest(ACTOR)) return;
      if (im.naturalWidth && im.naturalWidth < 160) return;   // icons and avatars
      seen[src] = 1; images.push(src);
    });
    var hasVideo = !!el.querySelector('video, [class*="update-components-linkedin-video"]'), hasDoc = !!el.querySelector('[class*="update-components-document"]'), hasArticle = !!el.querySelector('[class*="update-components-article"]');
    var v = el.querySelector('video[poster]');
    if (v && isPostImage(v.getAttribute('poster'))) images.push(v.getAttribute('poster'));   // a video post keeps its cover
    return { url: postUrl(ref), text: cleanText(t ? (t.innerText || t.textContent) : ''), author: author, author_url: authorUrl, images: images.slice(0, 20), format: formatOf({ video: hasVideo, doc: hasDoc, article: hasArticle, images: images.length }) };
  }
  /* The Like and Repost buttons of a post's action row, by text (old feed) or by aria-label (new feed: icon only, "Reaction button state: ..."). */
  function isLikeButton(text, label) { var t = String(text || '').trim(), a = String(label || '').trim(); return /^like$/i.test(t) || /^like$/i.test(a) || /^reaction button state\b/i.test(a); }
  function isRepostButton(text, label) { return /^repost$/i.test(String(text || '').trim()) || /^repost$/i.test(String(label || '').trim()); }
  /* the whole post, with its long text opened first */
  function readFull(el) { return openMore(el).then(function () { return readPost(el); }); }
  W.UNSExtract = { postIdFrom: postIdFrom, postUrl: postUrl, isPostImage: isPostImage, cleanText: cleanText, findPosts: findPosts, readPost: readPost, readFull: readFull,
    isLikeButton: isLikeButton, isRepostButton: isRepostButton, pageKind: pageKind, isLoadMore: isLoadMore, analyticsPostUrl: analyticsPostUrl, profileOf: profileOf, byPageOwner: byPageOwner, nextLoad: nextLoad, formatOf: formatOf, rowFrom: rowFrom, chunk: chunk, addUp: addUp };
})();
