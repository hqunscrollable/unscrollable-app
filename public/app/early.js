/* Starts the two data requests while the page is still loading, so they run alongside the script downloads. boot.js picks them up. */
(function () {
  // Creator mode (1.9.1): switched on before anything draws, so a reload never shows real data.
  try { if (localStorage.getItem('uns_creator') === '1') document.documentElement.classList.add('creator'); } catch (e) {}
  try {
    var o = { credentials: 'same-origin' };
    window.UNS_EARLY = { '/app/api/me': fetch('/app/api/me', o), '/app/api/data': fetch('/app/api/data', o) };
  } catch (e) {}
})();
