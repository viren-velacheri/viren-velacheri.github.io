// Apply the saved theme before styles paint, then keep every control in sync.
(() => {
  'use strict';
  const root = document.documentElement;
  const key = 'viren-theme';
  const options = new Set(['system', 'light', 'dark']);
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference = 'system';
  try {
    const saved = window.localStorage.getItem(key);
    if (options.has(saved)) preference = saved;
  } catch (_) { /* Theme selection still works when storage is unavailable. */ }

  function apply() {
    const theme = preference === 'system' ? (system.matches ? 'dark' : 'light') : preference;
    root.dataset.theme = theme;
    root.dataset.themePreference = preference;
    root.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#151c21' : '#faf8f3';
    document.querySelectorAll('[data-theme-select]').forEach((select) => {
      select.value = preference;
    });
    document.dispatchEvent(new CustomEvent('portfolio:themechange', { detail: { theme, preference } }));
  }

  function setPreference(value) {
    if (!options.has(value)) return false;
    preference = value;
    try { window.localStorage.setItem(key, value); } catch (_) { /* Keep an in-memory preference. */ }
    apply();
    return true;
  }

  window.PortfolioTheme = Object.freeze({
    setPreference,
    getPreference: () => preference,
    getTheme: () => root.dataset.theme,
  });
  apply();
  system.addEventListener('change', () => { if (preference === 'system') apply(); });
  window.addEventListener('storage', (event) => {
    if (event.key !== key && event.key !== null) return;
    preference = options.has(event.newValue) ? event.newValue : 'system';
    apply();
  });
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-theme-select]').forEach((select) => {
      select.value = preference;
      select.addEventListener('change', () => setPreference(select.value));
    });
    document.querySelectorAll('[data-theme-control]').forEach((control) => { control.hidden = false; });
  }, { once: true });
})();
