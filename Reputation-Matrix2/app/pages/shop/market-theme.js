/* Custom shops wear the reader's own Waluipedia theme and skin (same storage
   keys as index.html). Loaded in <head>, before paint, so nothing flashes. */
(function () {
  var html = document.documentElement;
  var read = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var set = function (mode) {
    html.setAttribute('data-theme', mode);
    html.style.colorScheme = mode;
    var b = document.getElementById('theme');
    if (b) { b.textContent = mode === 'dark' ? '🌙' : '☀️'; b.setAttribute('aria-label', mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); }
  };
  set(read('waluipedia-theme') === 'light' ? 'light' : 'dark');
  var skin = read('waluipedia-skin');
  if (skin && skin !== 'default') html.setAttribute('data-skin', skin);
  document.addEventListener('DOMContentLoaded', function () {
    set(html.getAttribute('data-theme'));
    document.getElementById('theme').addEventListener('click', function () {
      var mode = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      set(mode);
      try { localStorage.setItem('waluipedia-theme', mode); } catch (e) { /* private window */ }
    });
  });
})();
