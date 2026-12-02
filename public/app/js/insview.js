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
  W.UNSInsp = N;
})(window);
