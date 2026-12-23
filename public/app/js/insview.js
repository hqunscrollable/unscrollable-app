/* Inspiration rows (1.9.22): the rules behind the small visual on each row and the big LinkedIn-size view.
   Pure functions, no page access, unit tested (test/unit/insview.test.mjs). Builds no HTML. */
(function (W) {
  var N = {};
  function num(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }
  /* height over width of the first image, kept between a wide link card (0.5) and a tall portrait (1.35); 4:5 when unknown */
  N.thumbRatio = function (f) {
    var w = f ? num(f.w) : 0, h = f ? num(f.h) : 0;
    if (!w || !h) return 1.25;
    return Math.round(Math.min(Math.max(h / w, 0.5), 1.35) * 10000) / 10000;
  };
  N.badge = function (n) { return typeof n === 'number' && n > 1 ? n + ' images' : 'View'; };
  /* only what the feed card needs: id, size and that it is an image. Storage keys and the rest never reach it. */
  N.feedFiles = function (files) {
    return (Array.isArray(files) ? files : []).filter(function (f) { return f && typeof f.id === 'string' && f.id; })
      .map(function (f) { return { id: f.id, kind: 'image', w: num(f.w), h: num(f.h), name: '' }; });
  };
  N.fileUrl = function (iid, fid) { return '/app/api/inspiration/' + encodeURIComponent(iid) + '/files/' + encodeURIComponent(fid); };
  /* LinkedIn's feed is 555 pixels wide on a computer; under 640 we show the phone card */
  N.sizeFor = function (width) { return typeof width === 'number' && width < 640 ? 'phone' : 'desktop'; };
  /* 1.9.51: people, favourites and copy all. personKey is the same rule as src/inspiration.js. */
  N.personKey = function (name) { return typeof name === 'string' ? name.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase() : ''; };
  var PROFILE = /^https:\/\/www\.linkedin\.com\/(in|company)\/[A-Za-z0-9%_.~-]{2,100}\/$/;
  /* one card per person who has a saved post: favourites first, then most posts */
  N.people = function (items, favKeys) {
    var map = new Map(), favs = favKeys || [];
    (items || []).forEach(function (x) {
      var k = N.personKey(x.author); if (!k) return;
      var p = map.get(k);
      if (!p) { p = { key: k, name: x.author.replace(/\s+/g, ' ').trim(), count: 0, last: '', url: '', fav: favs.indexOf(k) >= 0 }; map.set(k, p); }
      p.count++;
      if (x.posted_at && x.posted_at > p.last) p.last = x.posted_at;
      if (!p.url && PROFILE.test(x.author_url || '')) p.url = x.author_url;
    });
    return Array.from(map.values()).sort(function (a, b) { return (b.fav - a.fav) || (b.count - a.count) || a.name.localeCompare(b.name); });
  };
  /* which posts show. o: view all | fav | people, person (a key), tag, who saved it */
  N.show = function (items, o) {
    return (items || []).filter(function (x) {
      if (o.view === 'fav' && !x.fav) return false;
      if (o.view === 'people' && N.personKey(x.author) !== o.person) return false;
      if (o.tag && o.tag !== 'all' && (o.tag === 'none' ? x.tag : x.tag !== o.tag)) return false;
      return !o.who || o.who === 'All' || x.saved_by === o.who;
    });
  };
  N.copyText = function (items) { return (items || []).map(function (x) { return (x.text || '').trim(); }).filter(Boolean).join('\n\n\n'); };
  /* 1.9.51: Download all. One plain text file that opens on any phone or computer. */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function date(iso) { var d = new Date(iso || ''); return isNaN(d) ? '' : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  N.downloadText = function (name, items) {
    var xs = (items || []).slice().sort(function (a, b) { return String(b.posted_at || '').localeCompare(String(a.posted_at || '')); });
    var head = String(name || '').replace(/\s+/g, ' ').trim() + ': ' + xs.length + (xs.length === 1 ? ' saved post' : ' saved posts');
    return [head].concat(xs.map(function (x) {
      var when = date(x.posted_at), imgs = (x.files || []).length;
      var body = (x.text || '').trim() || '(No text was saved.)';
      if (imgs) body += '\n(' + (imgs === 1 ? '1 image' : imgs + ' images') + ', not in this file. Open the link to see ' + (imgs === 1 ? 'it' : 'them') + '.)';
      return (when ? 'Posted ' + when + '\n\n' : '') + body + '\n\n' + (x.url || '');
    })).join('\n\n----------\n\n') + '\n';
  };
  /* only letters and numbers of any language, so a name can never become a path or an odd file type */
  N.fileName = function (name) {
    var s = String(name || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+/, '');
    s = Array.from(s).slice(0, 60).join('').replace(/-+$/, '');
    return 'uns-posts-' + (s || 'writer') + '.txt';
  };
  N.profileHref = function (p) {
    return PROFILE.test((p && p.url) || '') ? p.url : 'https://www.linkedin.com/search/results/all/?keywords=' + encodeURIComponent((p && p.name) || '');
  };
  W.UNSInsp = N;
})(window);
