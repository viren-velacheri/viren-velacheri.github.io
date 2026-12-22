/* Project details reuse the portfolio's existing writing, images, and links. */
(() => {
  'use strict';
  const section = document.getElementById('projects');
  if (!section || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return;
  const rows = [...section.querySelectorAll('.project-row')];
  if (!rows.length) return;

  // These summaries reorganize facts already present in the corresponding project cards.
  const studies = {
    Crucible: [
      ['Challenge', 'Evaluate deception, oversight subversion, and self-preservation in a live agent environment.'],
      ['My contribution', 'Built the evaluation environment in under four hours, combining an LLM agent, an interactive guard, and a judge. Added streaming, recording, replay, and offline operation.'],
      ['Result', 'Won Best HACK + CREATE at the Uncanny Valley Fest AI filmmaking hackathon. The project is backed by 33 tests.']
    ],
    Mealee: [
      ['Challenge', 'Turn a photographed meal into a game fighter whose stats reflect its nutrients.'],
      ['My contribution', 'Built a native iOS game with a YOLO segmentation pipeline to identify foods, estimate portions, and map them to USDA nutrition data. Aligned Swift and Python fight logs through a shared deterministic simulation.'],
      ['Result', 'The food and nutrition pipeline works within a four-second budget, with live multiplayer battles.']
    ],
    'SiliconMCP, formerly LoopCell': [
      ['Challenge', 'Support AI driven chip design with generation and simulation-based evaluation of SystemVerilog.'],
      ['My contribution', 'Architected Model Context Protocol infrastructure, including evaluation-as-a-service for LLM-generated SystemVerilog and agentic RTL and testbench generation. Led technical direction and simulation-based evaluation workflows.'],
      ['Result', 'Supported a pilot with a leading frontier model company. The team placed in the top 10% of Y Combinator applicants.']
    ],
    'Resume-Bot': [
      ['Challenge', 'Make a candidate’s experience and skills available through real-time questions.'],
      ['My contribution', 'Built a platform that turns static resumes into personalized, shareable chatbots.'],
      ['Result', 'Filed a provisional patent application for distributing customized large language model chatbots.']
    ],
    HireBot: [
      ['Challenge', 'Match candidates to job descriptions using information from their resumes.'],
      ['My contribution', 'Built an AI hiring application that parses resumes, extracts skills, and ranks candidates against job descriptions.'],
      ['Result', 'Produces recruiter-ready summaries and match scores, with a single-link submission workflow for applicants.']
    ]
  };

  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  function readText(node) {
    if (!node) return '';
    const copy = node.cloneNode(true);
    copy.querySelectorAll('.sr-only, [aria-hidden="true"]').forEach((child) => child.remove());
    copy.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }
  function safeURL(value, image = false) {
    try {
      const url = new URL(value, window.location.href);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
      if (image && (url.origin !== window.location.origin || !url.pathname.includes('/assets/img/'))) return null;
      return url.href;
    } catch (_) { return null; }
  }
  const slug = (value) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const projects = rows.map((row) => {
    const title = readText(row.querySelector('h3'));
    const image = row.querySelector('.project-image img');
    return {
      row, title, slug: slug(title),
      category: readText(row.querySelector('.project-category')),
      description: [...row.querySelectorAll('.project-copy > p:not([class])')].map(readText).filter(Boolean),
      tools: readText(row.querySelector('.project-tools')),
      image: image ? safeURL(image.getAttribute('src'), true) : null,
      alt: image?.getAttribute('alt') || '',
      caption: readText(row.querySelector('.project-figure figcaption')),
      links: [...row.querySelectorAll('.project-links a')].map((link) => ({
        url: safeURL(link.getAttribute('href')), label: readText(link)
      })).filter((link) => link.url),
      button: null
    };
  }).filter((project) => project.title && project.slug);
  if (!projects.length) return;
  const bySlug = new Map(projects.map((project) => [project.slug, project]));

  const dialog = element('dialog', 'case-study-dialog');
  dialog.id = 'project-case-study';
  dialog.setAttribute('aria-labelledby', 'case-study-title');
  const shell = element('div', 'case-study-shell');
  const toolbar = element('div', 'case-study-toolbar');
  toolbar.append(element('p', 'case-study-kicker', 'Project details'));
  const close = element('button', 'case-study-close', 'Close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close project details');
  close.autofocus = true;
  toolbar.append(close);
  const content = element('div', 'case-study-content');
  shell.append(toolbar, content);
  dialog.append(shell);
  document.body.append(dialog);
  let active = null;
  let launcher = null;
  let outsidePointer = false;
  let pendingRestore = null;
  let focusSequence = 0;

  function render(project) {
    const fragment = document.createDocumentFragment();
    const header = element('header', 'case-study-heading');
    if (project.category) header.append(element('p', 'case-study-category', project.category));
    const heading = element('h2', '', project.title);
    heading.id = 'case-study-title';
    header.append(heading);
    fragment.append(header);
    if (project.image) {
      const figure = element('figure', 'case-study-figure');
      const fullImage = element('a', 'case-study-image');
      fullImage.href = project.image;
      fullImage.target = '_blank';
      fullImage.rel = 'noopener noreferrer';
      fullImage.setAttribute('aria-label', `View full-size image for ${project.title} (opens in a new tab)`);
      const image = element('img');
      image.src = project.image;
      image.alt = project.alt;
      image.decoding = 'async';
      fullImage.append(image);
      figure.append(fullImage);
      const caption = element('figcaption');
      caption.append(document.createTextNode(project.caption ? `${project.caption}. ` : ''));
      const imageLink = element('a', '', 'View full-size image');
      imageLink.href = project.image;
      imageLink.target = '_blank';
      imageLink.rel = 'noopener noreferrer';
      imageLink.append(element('span', 'sr-only', ' (opens in a new tab)'));
      caption.append(imageLink);
      figure.append(caption);
      fragment.append(figure);
    }
    const story = element('div', 'case-study-story');
    const parts = Object.hasOwn(studies, project.title)
      ? studies[project.title] : [['My contribution', project.description.join(' ')]];
    parts.forEach(([label, text]) => {
      if (!text) return;
      const part = element('section', 'case-study-part');
      part.append(element('h3', '', label), element('p', '', text));
      story.append(part);
    });
    fragment.append(story);
    if (project.tools) {
      const tools = element('section', 'case-study-tools');
      tools.append(element('h3', '', 'Tools & technologies'), element('p', '', project.tools));
      fragment.append(tools);
    }
    if (project.links.length) {
      const links = element('div', 'case-study-links');
      links.setAttribute('aria-label', 'Project links');
      project.links.forEach((source) => {
        const link = element('a', '', source.label);
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.append(element('span', 'sr-only', ' (opens in a new tab)'));
        links.append(link);
      });
      fragment.append(links);
    }
    content.replaceChildren(fragment);
  }
  function setLocation(project, method) {
    try {
      const url = new URL(window.location.href);
      const state = window.history.state && typeof window.history.state === 'object' ? { ...window.history.state } : {};
      if (project) {
        url.searchParams.set('case-study', project.slug);
        url.hash = 'projects';
        state.portfolioCaseStudy = project.slug;
      } else {
        url.searchParams.delete('case-study');
        delete state.portfolioCaseStudy;
      }
      if (url.href !== window.location.href) window.history[method](state, '', url);
    } catch (_) { /* Project details remain usable without history access. */ }
  }
  function openProject(project, source, updateLocation = false) {
    pendingRestore = null;
    focusSequence += 1;
    if (active === project && dialog.open) return;
    render(project);
    active = project;
    launcher = source || project.button;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    document.body.classList.add('case-study-active');
    close.focus({ preventScroll: true });
    if (updateLocation) setLocation(project, 'pushState');
  }
  function restoreFocus(source) {
    const sequence = ++focusSequence;
    // History restores its own focus after popstate. Wait for that traversal to finish.
    window.requestAnimationFrame(() => {
      if (sequence !== focusSequence || dialog.open) return;
      const target = source?.isConnected && source.getClientRects().length ? source : section.querySelector('h2');
      const focused = document.activeElement;
      // Preserve any deliberate focus change made while the history traversal was pending.
      if (focused && focused !== document.body && focused !== document.documentElement
        && focused !== source && focused !== target && !dialog.contains(focused)) return;
      if (target) {
        if (!target.hasAttribute('tabindex') && target.tagName !== 'BUTTON') target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      }
    });
  }
  function closeProject(updateLocation = false) {
    if (!active && !dialog.open) return;
    const previous = active;
    const source = launcher;
    const ownsEntry = previous && window.history.state?.portfolioCaseStudy === previous.slug;
    active = null;
    if (dialog.open) dialog.close();
    document.body.classList.remove('case-study-active');
    if (updateLocation && ownsEntry) {
      focusSequence += 1;
      pendingRestore = source;
      try { window.history.back(); } catch (_) {
        pendingRestore = null;
        setLocation(null, 'replaceState');
        restoreFocus(source);
      }
    } else {
      if (updateLocation) setLocation(null, 'replaceState');
      restoreFocus(source);
    }
  }
  function syncLocation() {
    let project;
    try { project = bySlug.get(new URL(window.location.href).searchParams.get('case-study')); } catch (_) { return; }
    if (project) openProject(project);
    else {
      const source = pendingRestore;
      pendingRestore = null;
      if (active || dialog.open) closeProject();
      else if (source) restoreFocus(source);
    }
  }
  close.addEventListener('click', () => closeProject(true));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeProject(true);
  });
  dialog.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      event.stopPropagation();
    }
    if (event.key === 'Tab') {
      const targets = [...dialog.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
        .filter((node) => node.getClientRects().length);
      const first = targets[0];
      const last = targets[targets.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  });
  function isOutside(event) {
    const bounds = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom);
  }
  dialog.addEventListener('pointerdown', (event) => { outsidePointer = isOutside(event); });
  dialog.addEventListener('click', (event) => {
    if (outsidePointer && isOutside(event)) closeProject(true);
    outsidePointer = false;
  });
  window.addEventListener('popstate', syncLocation);
  projects.forEach((project) => {
    const mount = project.row.querySelector('.project-links');
    if (!mount) return;
    const button = element('button', 'case-study-open', 'Explore project');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', dialog.id);
    button.setAttribute('aria-label', `Explore ${project.title}`);
    button.addEventListener('click', () => openProject(project, button, true));
    project.button = button;
    mount.append(button);
  });
  syncLocation();
})();
