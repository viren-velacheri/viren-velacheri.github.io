/* Recent public work, requested only when this section comes into view. */
(() => {
  'use strict';

  const host = document.querySelector('[data-github-activity]');
  const list = host?.querySelector('[data-github-repositories]');
  const status = host?.querySelector('[data-github-status]');
  const refresh = host?.querySelector('[data-github-refresh]');
  if (!host || !list || !status || !refresh || typeof window.fetch !== 'function') return;

  const owner = 'viren-velacheri';
  const endpoint = `https://api.github.com/users/${owner}/repos?sort=pushed&direction=desc&per_page=12`;
  const cacheKey = 'viren-github-repositories-v1';
  const cacheAge = 30 * 60 * 1000;
  const dateFormat = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  let busy = false;
  let started = false;
  let snapshot = false;

  function validateRepository(value) {
    if (!value || typeof value !== 'object') return null;
    if (typeof value.name !== 'string' || !/^[a-zA-Z0-9._-]{1,100}$/.test(value.name)) return null;
    if (value.name.toLowerCase() === `${owner}.github.io`) return null;
    let url;
    try { url = new URL(value.url); } catch (_) { return null; }
    if (url.origin !== 'https://github.com' || url.username || url.password || url.search || url.hash) return null;
    if (url.pathname.toLowerCase() !== `/${owner}/${value.name.toLowerCase()}`) return null;
    if (typeof value.pushedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value.pushedAt)) return null;
    if (!Number.isFinite(Date.parse(value.pushedAt))) return null;
    if (value.description !== null && typeof value.description !== 'string') return null;
    if (value.language !== null && typeof value.language !== 'string') return null;
    return {
      name: value.name,
      url: `https://github.com/${owner}/${value.name}`,
      description: value.description?.trim().slice(0, 240) || '',
      language: value.language?.trim().slice(0, 48) || '',
      pushedAt: value.pushedAt
    };
  }

  function readCache() {
    try {
      const value = JSON.parse(window.localStorage.getItem(cacheKey));
      const age = Date.now() - value.checkedAt;
      if (!Number.isFinite(value.checkedAt) || age < 0 || age >= cacheAge) return null;
      if (!Array.isArray(value.repositories) || value.repositories.length < 1 || value.repositories.length > 3) return null;
      const repositories = value.repositories.map(validateRepository);
      if (repositories.some((repo) => !repo)) return null;
      return { repositories, checkedAt: value.checkedAt };
    } catch (_) { return null; }
  }

  function writeCache(repositories, checkedAt) {
    try { window.localStorage.setItem(cacheKey, JSON.stringify({ repositories, checkedAt })); }
    catch (_) { /* Storage is optional; live content still works when it is unavailable. */ }
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function render(repositories, checkedAt, cached = false) {
    const fragment = document.createDocumentFragment();
    repositories.forEach((repo) => {
      const row = element('li', 'github-repository');
      const heading = element('h3');
      const link = element('a', '', repo.name);
      link.href = repo.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.append(element('span', 'sr-only', ' (opens in a new tab)'));
      heading.append(link);
      const description = element('p', 'github-description', repo.description || 'Explore this public repository.');
      const metadata = element('p', 'github-metadata');
      if (repo.language) metadata.append(element('span', 'github-language', repo.language));
      const time = element('time', '', `Last push ${dateFormat.format(new Date(repo.pushedAt))}`);
      time.dateTime = repo.pushedAt;
      metadata.append(time);
      row.append(heading, description, metadata);
      fragment.append(row);
    });
    list.replaceChildren(fragment);
    snapshot = true;
    const checked = new Date(checkedAt).toLocaleString(undefined, {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
    });
    status.textContent = `${cached ? 'Saved GitHub snapshot' : 'Public GitHub projects'}, checked ${checked}.`;
  }

  async function load(force = false) {
    if (busy) return;
    started = true;
    if (!force) {
      const cached = readCache();
      if (cached) {
        render(cached.repositories, cached.checkedAt, true);
        return;
      }
    }
    busy = true;
    refresh.disabled = true;
    refresh.textContent = 'Refreshing…';
    status.textContent = 'Checking GitHub for the latest public projects…';
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await window.fetch(endpoint, {
        headers: { Accept: 'application/vnd.github+json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('GitHub is unavailable.');
      const values = await response.json();
      if (!Array.isArray(values) || values.length > 100) throw new Error('Unexpected GitHub response.');
      const seen = new Set();
      const repositories = values
        .filter((repo) => repo && repo.owner?.login?.toLowerCase() === owner && repo.private === false && repo.fork === false && repo.archived === false)
        .map((repo) => validateRepository({ name: repo.name, url: repo.html_url, description: repo.description, language: repo.language, pushedAt: repo.pushed_at }))
        .filter((repo) => {
          if (!repo || seen.has(repo.name.toLowerCase())) return false;
          seen.add(repo.name.toLowerCase());
          return true;
        })
        .sort((first, second) => Date.parse(second.pushedAt) - Date.parse(first.pushedAt))
        .slice(0, 3);
      if (!repositories.length) throw new Error('No public repositories returned.');
      const checkedAt = Date.now();
      render(repositories, checkedAt);
      writeCache(repositories, checkedAt);
    } catch (_) {
      status.textContent = snapshot
        ? 'Live updates are unavailable right now. Showing the last GitHub snapshot.'
        : 'Live updates are unavailable right now. Showing selected public projects instead.';
    } finally {
      window.clearTimeout(timeout);
      busy = false;
      refresh.disabled = false;
      refresh.textContent = 'Refresh';
    }
  }

  refresh.addEventListener('click', () => load(true));
  refresh.hidden = false;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      if (!started) load();
    }, { rootMargin: '240px 0px' });
    observer.observe(host);
  } else load();
})();
