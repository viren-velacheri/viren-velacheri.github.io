/* Explore the existing essay and published notes by topic, without duplicating them. */
(() => {
  'use strict';

  const essayTags = ['AI governance', 'Accountability', 'Policy'];
  const normalize = (value) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  function tags(value) {
    if (typeof value === 'string') {
      try { value = JSON.parse(value); } catch (_) { return []; }
    }
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value.filter((tag) => typeof tag === 'string').map((tag) => tag.trim())
      .filter((tag) => tag && tag.length <= 30 && !/[\r\n\u0000]/.test(tag))
      .filter((tag) => {
        const key = normalize(tag);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 8);
  }
  function topicURL(tag) {
    const url = new URL('/', window.location.href);
    url.searchParams.set('writing-tag', tag);
    url.hash = 'writing';
    return url.href;
  }
  function noteURL(slug) {
    const path = `/notes/${encodeURIComponent(slug)}`;
    return window.PortfolioBackend?.siteURL ? window.PortfolioBackend.siteURL(path) : new URL(path, window.location.origin).href;
  }
  function apiURL() {
    return window.PortfolioBackend?.url ? window.PortfolioBackend.url('/api/posts') : new URL('/api/posts', window.location.origin).href;
  }

  const section = document.getElementById('writing');
  const controls = section?.querySelector('[data-writing-explorer]');
  const search = controls?.querySelector('[data-writing-search]');
  const filterList = controls?.querySelector('[data-writing-filters]');
  const status = controls?.querySelector('[data-writing-status]');
  const empty = section?.querySelector('[data-writing-empty]');
  const resetButtons = [...(section?.querySelectorAll('[data-writing-reset]') || [])];

  if (section && controls && search && filterList && status && empty && resetButtons.length) {
    let rows = [];
    let selected = '';
    let timer;
    const staticEssay = section.querySelector(':scope > .writing-entry');
    const published = section.querySelector('[data-published-notes]');
    if (staticEssay) {
      staticEssay.id ||= 'writing-entry-static';
      if (!staticEssay.dataset.writingTags) staticEssay.dataset.writingTags = JSON.stringify(essayTags);
    }
    if (published) published.id ||= 'writing-notes';
    const targets = [staticEssay?.id, published?.id].filter(Boolean).join(' ');
    search.setAttribute('aria-controls', targets);

    function collect() {
      rows = [...section.querySelectorAll(':scope > .writing-entry, [data-note-list] > .published-note')].map((row) => {
        const topics = tags(row.dataset.writingTags);
        const copy = row.cloneNode(true);
        copy.querySelectorAll('.sr-only, .writing-tags, script, style').forEach((node) => node.remove());
        copy.querySelectorAll('br').forEach((node) => node.replaceWith(' '));
        return { row, topics, keys: topics.map(normalize), text: normalize(`${copy.textContent} ${topics.join(' ')}`.replace(/\s+/g, ' ')) };
      });
      if (staticEssay && !staticEssay.querySelector(':scope > .writing-tags, .writing-copy > .writing-tags')) {
        const group = element('div', 'writing-tags');
        essayTags.forEach((topic) => {
          const link = element('a', 'writing-tag', topic);
          link.href = topicURL(topic);
          link.dataset.writingTopic = topic;
          group.append(link);
        });
        (staticEssay.querySelector('.writing-copy') || staticEssay).append(group);
      }
      rebuildFilters();
    }

    function rebuildFilters() {
      const focusedKey = document.activeElement?.dataset?.writingFilter;
      const topics = new Map();
      rows.forEach((row) => row.topics.forEach((topic) => {
        const key = normalize(topic);
        if (!topics.has(key)) topics.set(key, topic);
      }));
      // A shared link can reference a topic before its notes have loaded.
      if (selected && !topics.has(normalize(selected))) topics.set(normalize(selected), selected);
      const fragment = document.createDocumentFragment();
      [['', 'All topics'], ...[...topics.entries()].sort((first, second) => first[1].localeCompare(second[1]))].forEach(([key, label]) => {
        const button = element('button', '', label);
        button.type = 'button';
        button.dataset.writingFilter = key;
        button.setAttribute('aria-controls', targets);
        button.setAttribute('aria-pressed', String(key === normalize(selected)));
        button.addEventListener('click', () => {
          window.clearTimeout(timer);
          selected = key ? label : '';
          render();
          writeLocation('pushState');
        });
        fragment.append(button);
      });
      filterList.replaceChildren(fragment);
      if (focusedKey !== undefined) {
        [...filterList.children].find((button) => button.dataset.writingFilter === focusedKey)?.focus({ preventScroll: true });
      }
    }

    function render() {
      const query = search.value.trim().slice(0, 120);
      const tokens = normalize(query).split(/\s+/).filter(Boolean);
      const key = normalize(selected);
      let count = 0;
      rows.forEach(({ row, keys, text }) => {
        const match = (!key || keys.includes(key)) && tokens.every((token) => text.includes(token));
        row.hidden = !match;
        if (match) count += 1;
      });
      if (published) published.hidden = !rows.some(({ row }) => published.contains(row) && !row.hidden);
      empty.hidden = count !== 0;
      resetButtons[0].hidden = !query && !selected;
      filterList.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.writingFilter === key)));
      status.textContent = query || selected
        ? `Showing ${count} of ${rows.length} ${rows.length === 1 ? 'piece' : 'pieces'} of writing.`
        : `${rows.length} ${rows.length === 1 ? 'piece' : 'pieces'} of writing. Explore by title or topic.`;
      document.dispatchEvent(new CustomEvent('portfolio:writing-filtered'));
    }

    function writeLocation(method) {
      try {
        const url = new URL(window.location.href);
        const query = search.value.trim().slice(0, 120);
        if (query) url.searchParams.set('writing-search', query);
        else url.searchParams.delete('writing-search');
        if (selected) url.searchParams.set('writing-tag', selected);
        else url.searchParams.delete('writing-tag');
        url.hash = 'writing';
        if (url.href !== window.location.href) window.history[method](window.history.state, '', url);
      } catch (_) { /* Search remains useful without history access. */ }
    }

    function readLocation() {
      window.clearTimeout(timer);
      try {
        const params = new URL(window.location.href).searchParams;
        search.value = (params.get('writing-search') || '').slice(0, 120);
        selected = (params.get('writing-tag') || '').trim().slice(0, 30).replace(/[\r\n\u0000]/g, '');
      } catch (_) { search.value = ''; selected = ''; }
      rebuildFilters();
      render();
    }

    search.addEventListener('input', () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { render(); writeLocation('replaceState'); }, 150);
    });
    search.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      window.clearTimeout(timer);
      render();
      writeLocation('replaceState');
    });
    resetButtons.forEach((button) => button.addEventListener('click', () => {
      window.clearTimeout(timer);
      search.value = '';
      selected = '';
      rebuildFilters();
      render();
      writeLocation('pushState');
      search.focus({ preventScroll: true });
    }));
    section.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-writing-topic]');
      if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      window.clearTimeout(timer);
      selected = link.dataset.writingTopic;
      rebuildFilters();
      render();
      writeLocation('pushState');
    });
    document.addEventListener('portfolio:writing-updated', () => { collect(); render(); });
    window.addEventListener('popstate', readLocation);
    collect();
    readLocation();
    controls.hidden = false;
  }

  const related = document.querySelector('[data-related-writing]');
  if (!related) return;
  const currentSlug = (related.dataset.currentSlug || '').slice(0, 80);
  const currentKind = window.location.pathname.startsWith('/notes/') ? 'note' : 'essay';
  const currentTopics = new Set(tags(related.dataset.currentTags).map(normalize));
  const essay = { kind: 'essay', slug: 'ai-accountability', title: 'Who Is Accountable When AI Fails?', excerpt: 'The case for one international standard.', tags: essayTags, url: new URL('/writing/ai-accountability/', window.location.origin).href };

  function renderRelated(posts = []) {
    const seen = new Set();
    const candidates = [essay, ...posts.filter((post) => post && typeof post.slug === 'string' && post.slug.length <= 80 && slugPattern.test(post.slug)
      && typeof post.title === 'string' && post.title.trim() && (!post.status || post.status === 'published'))
      .map((post) => ({ ...post, kind: 'note', tags: tags(post.tags), url: noteURL(post.slug) }))]
      .filter((post) => !(post.kind === currentKind && post.slug === currentSlug))
      .map((post) => ({ ...post, score: post.tags.filter((topic) => currentTopics.has(normalize(topic))).length }))
      .filter((post) => {
        const key = `${post.kind}:${post.slug}`;
        if (!post.score || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).sort((first, second) => second.score - first.score || (Date.parse(second.updated_at) || 0) - (Date.parse(first.updated_at) || 0)).slice(0, 3);
    related.replaceChildren();
    related.hidden = candidates.length === 0;
    if (!candidates.length) return;
    const heading = element('h2', '', 'Related writing');
    const list = element('div', 'related-writing-list');
    candidates.forEach((post) => {
      const card = element('a', 'related-writing-card');
      card.href = post.url;
      card.append(element('p', 'entry-date', post.kind === 'essay' ? 'Essay' : 'Note'));
      card.append(element('h3', '', post.title.slice(0, 120)));
      if (typeof post.excerpt === 'string' && post.excerpt.trim()) card.append(element('p', '', post.excerpt.slice(0, 300)));
      const group = element('div', 'writing-tags');
      post.tags.slice(0, 3).forEach((topic) => group.append(element('span', 'writing-tag', topic)));
      card.append(group);
      list.append(card);
    });
    related.append(heading, list);
  }
  renderRelated();
  if (!currentTopics.size || typeof window.fetch !== 'function') return;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  const url = new URL(apiURL(), window.location.href);
  fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal, credentials: url.origin === window.location.origin ? 'same-origin' : 'omit' })
    .then((response) => response.ok ? response.json() : null)
    .then((data) => { if (Array.isArray(data?.posts)) renderRelated(data.posts.slice(0, 30)); })
    .catch(() => { /* Related links are optional; the current writing remains readable. */ })
    .finally(() => window.clearTimeout(timeout));
})();
