/* A chronological view of the existing experience and research entries. */
(() => {
  'use strict';

  const section = document.getElementById('experience');
  const mount = section?.querySelector('[data-career-explorer]');
  const detailed = section?.querySelector('.experience-list');
  if (!mount || !detailed || mount.dataset.timelineReady === 'true') return;

  function text(node) {
    if (!node) return '';
    const copy = node.cloneNode(true);
    copy.querySelectorAll('.sr-only, [aria-hidden="true"], script, style').forEach((child) => child.remove());
    copy.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function startDate(value) {
    const year = value.match(/\b(?:19|20)\d{2}\b/);
    const month = value.match(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i);
    return year && month ? Number(year[0]) * 12 + months.indexOf(month[0].toLowerCase()) : null;
  }

  function safeURL(value) {
    if (!value) return null;
    try {
      const url = new URL(value, window.location.href);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch (_) { return null; }
  }

  const sources = [
    ...document.querySelectorAll('#research article.research-entry'),
    ...section.querySelectorAll('article.experience-entry')
  ];
  const detailedBlocks = [...new Set([...section.querySelectorAll('article.experience-entry')].map((entry) => {
    let block = entry;
    while (block.parentElement && block.parentElement !== section) block = block.parentElement;
    return block;
  }))].map((node) => ({ node, hidden: node.hidden }));
  const entries = sources.map((source, index) => {
    const research = source.matches('.research-entry');
    const title = text(source.querySelector('h3'));
    const date = text(source.querySelector(research ? '.entry-date' : '.experience-date'));
    const affiliation = text(source.querySelector(research ? '.entry-affiliation' : '.company-name'));
    const paragraphs = [...source.querySelectorAll(research ? ':scope > p:not([class])' : '.experience-copy > p:not(.experience-tools)')]
      .map(text).filter(Boolean);
    const tools = text(source.querySelector(research ? '.entry-tags' : '.experience-tools'));
    const companyLink = source.querySelector('.company-name a, .entry-affiliation a');
    const logo = source.querySelector('.company-logo, .entry-logo');
    return {
      title, date, affiliation, paragraphs, tools, index,
      focus: research ? 'research' : 'industry',
      start: startDate(date),
      link: safeURL(companyLink?.getAttribute('href')),
      logo: safeURL(logo?.getAttribute('src'))
    };
  }).filter((entry) => entry.title);
  if (!entries.length) return;
  entries.sort((first, second) => {
    if (first.start === null && second.start === null) return first.index - second.index;
    if (first.start === null) return 1;
    if (second.start === null) return -1;
    return second.start - first.start || first.index - second.index;
  });

  let focus = 'all';
  let expanded = false;
  let view = 'timeline';

  const toolbar = element('div', 'career-toolbar');
  const intro = element('p', 'career-intro', 'A chronological view of my work and research.');
  const views = element('div', 'career-view-controls');
  views.setAttribute('role', 'group');
  views.setAttribute('aria-label', 'Experience view');
  const viewButtons = ['timeline', 'detailed'].map((value) => {
    const button = element('button', 'career-control', value === 'timeline' ? 'Timeline' : 'Detailed experience');
    button.type = 'button';
    button.dataset.careerView = value;
    button.setAttribute('aria-pressed', String(value === view));
    button.setAttribute('aria-controls', value === 'timeline' ? 'career-timeline-panel' : 'career-detailed-experience');
    views.append(button);
    return button;
  });
  toolbar.append(intro, views);

  const panel = element('div', 'career-timeline-panel');
  panel.id = 'career-timeline-panel';
  const filters = element('div', 'career-filters');
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', 'Filter timeline by focus');
  const filterButtons = [['all', 'All'], ['industry', 'Industry'], ['research', 'Research']].map(([value, label]) => {
    const button = element('button', 'career-filter', label);
    button.type = 'button';
    button.dataset.careerFilter = value;
    button.setAttribute('aria-pressed', String(value === focus));
    button.setAttribute('aria-controls', 'career-milestones');
    filters.append(button);
    return button;
  });
  const status = element('p', 'career-result-count');
  status.dataset.careerStatus = '';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  const list = element('ol', 'career-timeline');
  list.id = 'career-milestones';
  const more = element('button', 'career-more');
  more.type = 'button';
  more.dataset.careerMore = '';
  more.setAttribute('aria-controls', list.id);
  panel.append(filters, status, list, more);

  function milestone(entry) {
    const item = element('li', 'career-milestone');
    item.dataset.careerFocus = entry.focus;
    const details = element('details', 'career-milestone-detail');
    const summary = element('summary', 'career-milestone-summary');
    const date = element('span', 'career-date', entry.date);
    const identity = element('span', 'career-identity');
    if (entry.logo) {
      const logo = element('img', 'career-logo');
      logo.src = entry.logo;
      logo.alt = '';
      logo.width = 40;
      logo.height = 40;
      logo.loading = 'lazy';
      logo.decoding = 'async';
      identity.append(logo);
    }
    const heading = element('span', 'career-heading');
    heading.append(element('span', 'career-role', entry.title));
    if (entry.affiliation) heading.append(element('span', 'career-affiliation', entry.affiliation));
    heading.append(element('span', 'career-focus-label', entry.focus === 'research' ? 'Research' : 'Industry'));
    identity.append(heading);
    const cue = element('span', 'career-expand', '+');
    cue.setAttribute('aria-hidden', 'true');
    summary.append(date, identity, cue);
    const body = element('div', 'career-milestone-body');
    entry.paragraphs.forEach((paragraph) => body.append(element('p', 'career-description', paragraph)));
    if (entry.tools) body.append(element('p', 'career-tools', entry.tools));
    if (entry.link) {
      const link = element('a', 'career-organization-link', `Visit ${entry.affiliation}`);
      link.href = entry.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.append(element('span', 'sr-only', ' (opens in a new tab)'));
      body.append(link);
    }
    details.append(summary, body);
    details.addEventListener('toggle', () => {
      cue.textContent = details.open ? '−' : '+';
      if (details.open) {
        list.querySelectorAll('details[open]').forEach((other) => {
          if (other !== details) other.open = false;
        });
      }
    });
    item.append(details);
    return item;
  }

  function render() {
    const matches = entries.filter((entry) => focus === 'all' || entry.focus === focus);
    const visible = expanded ? matches : matches.slice(0, 6);
    list.replaceChildren(...visible.map(milestone));
    filterButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.careerFilter === focus)));
    more.hidden = matches.length <= 6;
    more.textContent = expanded ? 'Show fewer milestones' : 'Show earlier milestones';
    more.setAttribute('aria-expanded', String(expanded));
    status.textContent = visible.length === matches.length
      ? `${matches.length} ${focus === 'all' ? 'roles' : `${focus} roles`}. Select a role to explore it.`
      : `Showing ${visible.length} of ${matches.length} ${focus === 'all' ? 'roles' : `${focus} roles`}. Select a role to explore it.`;
  }

  function setView(value) {
    view = value;
    const timeline = value === 'timeline';
    panel.hidden = !timeline;
    detailedBlocks.forEach((block) => { block.node.hidden = timeline || block.hidden; });
    viewButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.careerView === value)));
  }

  filterButtons.forEach((button) => button.addEventListener('click', () => {
    focus = button.dataset.careerFilter;
    expanded = false;
    render();
  }));
  viewButtons.forEach((button) => button.addEventListener('click', () => setView(button.dataset.careerView)));
  more.addEventListener('click', () => {
    expanded = !expanded;
    render();
    if (expanded) {
      const firstNew = list.children[6]?.querySelector('summary');
      if (firstNew) firstNew.focus();
    }
  });

  detailedBlocks.forEach((block, index) => {
    if (!block.node.id) block.node.id = index ? `career-detailed-archive-${index}` : 'career-detailed-experience';
  });
  viewButtons[1].setAttribute('aria-controls', detailedBlocks.map((block) => block.node.id).join(' '));
  render();
  mount.replaceChildren(toolbar, panel);
  setView('timeline');
  mount.hidden = false;
  mount.dataset.timelineReady = 'true';
})();
