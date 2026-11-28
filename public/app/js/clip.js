/* Pasting images into a post (1.9.9.1). Copy an image anywhere (LinkedIn gives WebP or PNG) and paste it into the post editor.
   Pure helper: picks the images we accept from what was pasted and gives each a clear name. The server still checks the real bytes. */
(function () {
  if (window.UNSClip) return;
  var OK = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }, MAX = 15 * 1024 * 1024;
  function stamp(ms) {
    var d = new Date(ms || 0), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + '-' + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds());
  }
  /* files: a FileList or list of Blobs/Files. Returns [{ blob, type, name }] */
  function images(files, now) {
    var out = [], list = files && typeof files.length === 'number' ? Array.prototype.slice.call(files) : [];
    list.forEach(function (f) {
      if (!f || typeof f !== 'object' || !OK[f.type] || !(f.size > 0) || f.size > MAX) return;
      out.push({ blob: f, type: f.type, name: 'pasted-' + stamp(now) + '-' + (out.length + 1) + '.' + OK[f.type] });
    });
    return out;
  }
  window.UNSClip = { images: images };
})();
