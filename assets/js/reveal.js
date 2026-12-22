/* A small, optional reveal for content reached by scrolling. */
(() => {
  'use strict';

  if (!document.body.classList.contains('home-page')) return;
  window.PortfolioReveal?.destroy?.();

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  function motionPaused() {
    if (reduced?.matches) return true;
    try {
      if (typeof window.PortfolioMotion?.isPaused === 'function') return window.PortfolioMotion.isPaused();
      return window.localStorage.getItem('viren-motion') === 'paused';
    } catch (_) { return true; }
  }

  // Direct section links should land on readable content immediately.
  if (motionPaused() || window.location.hash || typeof window.IntersectionObserver !== 'function') return;

  const candidates = [...document.querySelectorAll([
    '.featured-section > .section-intro',
    '.featured-section .feature-card',
    '.article-section > h2',
    '.article-section > .section-heading',
    '#about .prose',
    '#about .portrait',
    '#research > .research-grid > .research-entry',
    '#writing > .writing-entry',
    '#projects .project-row',
    '.terminal-feature-heading'
  ].join(', '))];
  const pending = new Set();
  const styled = new Set();
  const cleanups = [];
  let observer;
  let watchdog;
  let receivedCallback = false;
  let stopped = false;

  function listen(target, type, listener, options) {
    target.addEventListener(type, listener, options);
    cleanups.push(() => target.removeEventListener(type, listener, options));
  }

  function reveal(target, immediate = false) {
    const waiting = pending.delete(target);
    if (immediate) target.removeAttribute('data-scroll-reveal');
    else if (waiting) target.setAttribute('data-scroll-reveal', 'shown');
    if (waiting) observer?.unobserve(target);
    if (!pending.size) {
      observer?.disconnect();
      window.clearTimeout(watchdog);
    }
  }

  function revealAll() {
    stopped = true;
    observer?.disconnect();
    window.clearTimeout(watchdog);
    pending.clear();
    // Removing the style hook also stops any reveal already in progress.
    styled.forEach((target) => target.removeAttribute('data-scroll-reveal'));
  }

  function revealRegion(region) {
    styled.forEach((target) => {
      if (target === region || region.contains(target)) reveal(target, true);
    });
  }

  try {
    observer = new IntersectionObserver((entries) => {
      if (entries.length) {
        receivedCallback = true;
        window.clearTimeout(watchdog);
      }
      if (stopped) return;
      if (motionPaused()) { revealAll(); return; }
      entries.forEach((entry) => {
        if (entry.isIntersecting) reveal(entry.target);
      });
    }, { rootMargin: '0px 0px 36px 0px', threshold: 0 });

    candidates.forEach((target) => {
      if (target.closest('[hidden], details:not([open]), dialog')) return;
      const rect = target.getBoundingClientRect();
      // Visible, nearby, and already-read content never fades out on startup.
      if (!rect.width || !rect.height || rect.top <= window.innerHeight + 60) return;
      pending.add(target);
      styled.add(target);
      observer.observe(target);
      if (pending.has(target)) target.setAttribute('data-scroll-reveal', 'pending');
    });
    if (!pending.size) observer.disconnect();
    // A broken or unavailable observer must never leave content hidden.
    else if (!receivedCallback) watchdog = window.setTimeout(revealAll, 1800);
  } catch (_) {
    revealAll();
  }

  listen(document, 'portfolio:motionchange', (event) => {
    if (event.detail?.paused || motionPaused()) revealAll();
  });
  if (reduced?.addEventListener) listen(reduced, 'change', () => {
    if (reduced.matches) revealAll();
  });
  else if (reduced?.addListener) {
    const changed = () => { if (reduced.matches) revealAll(); };
    reduced.addListener(changed);
    cleanups.push(() => reduced.removeListener(changed));
  }

  // Keyboard navigation, filtering, and direct navigation take priority over motion.
  listen(document, 'focusin', (event) => {
    const region = event.target.closest?.('.article-section, .featured-section, .terminal-feature');
    if (region) revealRegion(region);
  });
  const interacted = (event) => {
    const region = event.target.closest?.('#projects, #writing');
    if (region) revealRegion(region);
  };
  listen(document, 'input', interacted);
  listen(document, 'change', interacted);
  listen(document, 'click', (event) => {
    if (event.target.closest?.('a[href^="#"]')) revealAll();
    else interacted(event);
  });
  listen(document, 'toggle', (event) => {
    if (event.target.open) revealRegion(event.target);
  }, true);
  listen(document, 'beforematch', revealAll);
  listen(document, 'keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') revealAll();
  });
  listen(window, 'hashchange', revealAll);
  listen(window, 'popstate', revealAll);
  listen(window, 'beforeprint', revealAll);
  listen(window, 'pageshow', (event) => { if (event.persisted) revealAll(); });

  window.PortfolioReveal = {
    revealAll,
    destroy() {
      revealAll();
      cleanups.forEach((cleanup) => cleanup());
    }
  };
})();
