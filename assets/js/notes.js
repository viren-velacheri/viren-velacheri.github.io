/* Published notes come from the portfolio backend; the existing essay stays in place. */
(() => {
  'use strict';
  const mount = document.querySelector('[data-published-notes]');
  const list = mount?.querySelector('[data-note-list]');
  if (!mount || !list) return;
  const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  let fetching = false;
  let lastAttempt = 0;
  function backendURL(path) {
    if (window.PortfolioBackend?.url) return window.PortfolioBackend.url(path);
    return new URL(path, window.PortfolioBackendOrigin || window.location.origin).href;
  }
  function noteURL(slug) {
    const path = `/notes/${encodeURIComponent(slug)}`;
    return window.PortfolioBackend?.siteURL ? window.PortfolioBackend.siteURL(path) : backendURL(path);
  }
  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  function safePosts(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value.filter((post) => {
      if (!post || typeof post.title !== 'string' || !post.title.trim() || typeof post.slug !== 'string'
        || post.slug.length > 80 || !slugPattern.test(post.slug) || (post.status && post.status !== 'published') || seen.has(post.slug)) return false;
      seen.add(post.slug);
      return true;
    }).slice(0, 30);
  }
  function cleanTags(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value.filter((tag) => typeof tag === 'string').map((tag) => tag.trim())
      .filter((tag) => tag && tag.length <= 30 && !/[\r\n\u0000]/.test(tag))
      .filter((tag) => { const key = tag.toLocaleLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 8);
  }
  function render(posts) {
    const cards = posts.map((post) => {
      const card = element('article', 'research-entry published-note');
      const topics = cleanTags(post.tags);
      card.dataset.writingTags = JSON.stringify(topics);
      card.dataset.writingSlug = post.slug;
      const date = new Date(post.updated_at || post.created_at);
      if (!Number.isNaN(date.valueOf())) {
        const meta = element('p', 'entry-date');
        const time = element('time', '', `Updated ${date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`);
        time.dateTime = date.toISOString();
        meta.append(time);
        card.append(meta);
      }
      const heading = element('h3');
      const link = element('a', '', post.title.slice(0, 120));
      link.href = noteURL(post.slug);
      heading.append(link);
      card.append(heading);
      if (typeof post.excerpt === 'string' && post.excerpt.trim()) card.append(element('p', 'published-note-excerpt', post.excerpt.slice(0, 300)));
      if (topics.length) {
        const group = element('div', 'writing-tags');
        topics.forEach((topic) => {
          const link = element('a', 'writing-tag', topic);
          const url = new URL('/', window.location.href);
          url.searchParams.set('writing-tag', topic);
          url.hash = 'writing';
          link.href = url.href;
          link.dataset.writingTopic = topic;
          group.append(link);
        });
        card.append(group);
      }
      const links = element('div', 'project-links');
      const read = element('a', '', 'Read the note');
      read.href = link.href;
      links.append(read);
      card.append(links);
      return card;
    });
    list.replaceChildren(...cards);
    mount.hidden = cards.length === 0;
    document.dispatchEvent(new CustomEvent('portfolio:writing-updated'));
  }
  async function refresh() {
    if (fetching) return;
    fetching = true;
    lastAttempt = Date.now();
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const url = new URL(backendURL('/api/posts'), window.location.href);
      const response = await fetch(url, {
        headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
        credentials: url.origin === window.location.origin ? 'same-origin' : 'omit'
      });
      if (!response.ok) return;
      const data = await response.json();
      if (Array.isArray(data.posts)) render(safePosts(data.posts));
    } catch (_) { /* The static essay and its links remain available when notes cannot load. */ }
    finally { window.clearTimeout(timeout); fetching = false; }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastAttempt > 60000) refresh();
  });
  refresh();
})();
