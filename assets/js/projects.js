/* Search the existing project collection without duplicating its content. */
(() => {
  'use strict';

  const section = document.getElementById('projects');
  const controls = section?.querySelector('[data-project-explorer]');
  const search = controls?.querySelector('[data-project-search]');
  const status = controls?.querySelector('[data-project-status]');
  const filters = [...(controls?.querySelectorAll('[data-project-filter]') || [])];
  const resetButtons = [...(section?.querySelectorAll('[data-project-reset]') || [])];
  const recent = section?.querySelector(':scope > .project-list');
  const archive = section?.querySelector('.project-archive');
  const empty = section?.querySelector('[data-project-empty]');
  const rows = [...(section?.querySelectorAll('.project-row') || [])];
  if (!controls || !search || !status || !recent || !archive || !empty || !rows.length || !filters.length || !resetButtons.length) return;

  const allowed = new Set(filters.map((button) => button.dataset.projectFilter));
  const normalize = (value) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const projects = rows.map((row) => ({
    row,
    text: normalize(row.textContent.replace(/\s+/g, ' ')),
    categories: new Set((row.dataset.projectCategories || '').split(/\s+/)),
    archived: archive.contains(row)
  }));
  let focus = 'all';
  let active = false;
  let archiveWasOpen = archive.open;
  let searchTimer;

  function render() {
    const query = search.value.trim().slice(0, 120);
    const tokens = normalize(query).split(/\s+/).filter(Boolean);
    const filtering = Boolean(query) || focus !== 'all';
    if (filtering && !active) archiveWasOpen = archive.open;
    let matches = 0;
    let archivedMatches = 0;
    projects.forEach((project) => {
      const match = (focus === 'all' || project.categories.has(focus))
        && tokens.every((token) => project.text.includes(token));
      project.row.hidden = !match;
      if (match) {
        matches += 1;
        if (project.archived) archivedMatches += 1;
      }
    });
    recent.hidden = matches === archivedMatches;
    archive.hidden = archivedMatches === 0;
    if (filtering && archivedMatches) archive.open = true;
    if (!filtering && active) archive.open = archiveWasOpen;
    active = filtering;
    empty.hidden = matches !== 0;
    filters.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.projectFilter === focus));
    });
    resetButtons[0].hidden = !filtering;
    status.textContent = filtering
      ? `Showing ${matches} of ${projects.length} projects.${archivedMatches ? ` Includes ${archivedMatches} from earlier projects.` : ''}`
      : `${projects.length} projects. Search by name, topic, or technology.`;
  }

  function writeLocation(method) {
    try {
      const url = new URL(window.location.href);
      const query = search.value.trim().slice(0, 120);
      if (query) url.searchParams.set('project-search', query);
      else url.searchParams.delete('project-search');
      if (focus !== 'all') url.searchParams.set('project-focus', focus);
      else url.searchParams.delete('project-focus');
      url.hash = 'projects';
      if (url.href !== window.location.href) {
        window.history[method](window.history.state, '', url);
      }
    } catch (_) { /* Filtering remains available when browser history is restricted. */ }
  }

  function readLocation() {
    window.clearTimeout(searchTimer);
    try {
      const params = new URL(window.location.href).searchParams;
      search.value = (params.get('project-search') || '').slice(0, 120);
      const value = params.get('project-focus');
      focus = allowed.has(value) ? value : 'all';
    } catch (_) {
      search.value = '';
      focus = 'all';
    }
    render();
  }

  search.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      render();
      writeLocation('replaceState');
    }, 150);
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      window.clearTimeout(searchTimer);
      render();
      writeLocation('replaceState');
    }
  });
  filters.forEach((button) => button.addEventListener('click', () => {
    window.clearTimeout(searchTimer);
    focus = button.dataset.projectFilter;
    render();
    writeLocation('pushState');
  }));
  resetButtons.forEach((button) => button.addEventListener('click', () => {
    window.clearTimeout(searchTimer);
    search.value = '';
    focus = 'all';
    render();
    writeLocation('pushState');
    search.focus({ preventScroll: true });
  }));
  window.addEventListener('popstate', readLocation);

  readLocation();
  controls.hidden = false;
})();
