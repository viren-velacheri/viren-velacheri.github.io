/* The hosted backend supplies publishing and the contact inbox. */
(() => {
  'use strict';
  const origin = 'https://viren-velacheri-portfolio.vvelache.chatgpt.site';
  function siteURL(path) {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
      throw new TypeError('A relative backend path is required.');
    }
    const url = new URL(path, origin);
    if (url.origin !== origin) throw new TypeError('A same-origin backend path is required.');
    return url.href;
  }
  window.PortfolioBackend = Object.freeze({
    url: siteURL,
    siteURL,
    isBackendHost: window.location.origin === origin
  });
  if (/^\/admin\/?$/.test(window.location.pathname) && window.location.origin !== origin) {
    window.location.replace(siteURL('/admin/'));
  }
})();
