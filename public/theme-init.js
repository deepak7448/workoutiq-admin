/* Sets data-theme on <html> before the first paint (a blocking same-origin script in <head>: no inline code, so the
   CSP stays 'self'). Mirrors src/shared/lib/theme.ts: the saved choice (localStorage "wiq-admin.theme", JSON) is
   untrusted, anything but "light" or "dark" means System, and System follows prefers-color-scheme, live. */
(function () {
  var KEY = 'wiq-admin.theme';
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  function choice() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY));
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch (e) {
      return 'system';
    }
  }
  function apply() {
    var c = choice();
    document.documentElement.setAttribute('data-theme', c === 'system' ? (media && media.matches ? 'light' : 'dark') : c);
  }
  apply();
  if (media && media.addEventListener) media.addEventListener('change', apply);
  // another tab changed the choice
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });
})();
