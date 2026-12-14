/* A local, keyboard-accessible guide to the portfolio's existing content. */
(() => {
  'use strict';

  const mount = document.querySelector('[data-portfolio-terminal]');
  if (!mount) return;

  const COMMANDS = [
    'about', 'cd', 'clear', 'community', 'contact', 'education', 'experience',
    'go', 'help', 'ls', 'motion', 'neofetch', 'projects', 'research', 'resume',
    'skills', 'theme', 'whoami', 'writing'
  ];
  const sectionNames = [...document.querySelectorAll('.article-section[id]')]
    .map((section) => section.id);
  const aliases = { work: 'projects', cv: 'resume', home: 'intro', top: 'intro' };
  const history = [];
  let historyIndex = 0;
  let draft = '';
  let lastLauncher = null;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function readText(node) {
    if (!node) return '';
    const copy = node.cloneNode(true);
    copy.querySelectorAll('.sr-only, [aria-hidden="true"], script, style')
      .forEach((child) => child.remove());
    copy.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }

  const panel = element('details', 'terminal-panel');
  panel.open = true;
  const chrome = element('summary', 'terminal-chrome');
  chrome.append(element('span', 'terminal-title', 'viren@portfolio'));
  chrome.append(element('span', 'terminal-note', 'Explore with commands'));

  const output = element('div', 'terminal-output');
  output.setAttribute('role', 'log');
  output.setAttribute('aria-live', 'polite');
  output.setAttribute('aria-relevant', 'additions');
  output.setAttribute('aria-label', 'Terminal output');
  output.tabIndex = 0;

  const form = element('form', 'terminal-form');
  const label = element('label', 'sr-only', 'Terminal command');
  label.htmlFor = 'portfolio-terminal-command';
  const prompt = element('span', 'terminal-prompt', 'viren:~$');
  prompt.setAttribute('aria-hidden', 'true');
  const input = element('input', 'terminal-input');
  input.id = 'portfolio-terminal-command';
  input.name = 'command';
  input.type = 'text';
  input.autocomplete = 'off';
  input.setAttribute('autocapitalize', 'off');
  input.spellcheck = false;
  input.maxLength = 160;
  input.placeholder = 'Type help';
  input.setAttribute('aria-describedby', 'portfolio-terminal-hint');
  const submit = element('button', 'terminal-submit', 'Run');
  submit.type = 'submit';
  form.append(label, prompt, input, submit);

  const suggestions = element('div', 'terminal-suggestions');
  suggestions.setAttribute('aria-label', 'Suggested terminal commands');
  ['help', 'research', 'projects', 'writing', 'resume', 'contact'].forEach((command) => {
    const button = element('button', 'terminal-chip', command);
    button.type = 'button';
    button.addEventListener('click', () => {
      execute(command);
      input.focus({ preventScroll: true });
    });
    suggestions.append(button);
  });
  const hint = element('p', 'terminal-note', 'Ctrl / ⌘ K to focus. Tab completes; arrow keys recall history.');
  hint.id = 'portfolio-terminal-hint';
  panel.append(chrome, output, form, suggestions, hint);
  mount.replaceChildren(panel);

  function line(content, className = '') {
    const row = element('div', `terminal-line${className ? ` ${className}` : ''}`);
    if (Array.isArray(content)) row.append(...content);
    else row.textContent = content;
    output.append(row);
    // Keep repeated exploration from growing the page indefinitely.
    while (output.children.length > 120) output.firstElementChild.remove();
    output.scrollTop = output.scrollHeight;
  }

  function navigate(id) {
    const target = document.getElementById(aliases[id] || id);
    if (!target) return false;
    for (let parent = target.parentElement; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS') parent.open = true;
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    const heading = target.querySelector('h2, h1') || target;
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
    try { window.history.pushState(null, '', `#${target.id}`); } catch (_) { /* Scrolling remains useful without history access. */ }
    return true;
  }

  function link(href, labelText) {
    let url;
    try { url = new URL(href, window.location.href); } catch (_) { return document.createTextNode(labelText); }
    if (!['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) {
      return document.createTextNode(labelText);
    }
    const anchor = element('a', '', labelText);
    anchor.href = href;
    if (href.startsWith('#')) {
      anchor.addEventListener('click', (event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(href.slice(1));
      });
    } else if (url.origin !== window.location.origin || /\.pdf$/i.test(url.pathname)) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    return anchor;
  }

  function sectionLink(id) {
    const section = document.getElementById(id);
    const labelText = readText(section?.querySelector('h2')) || id;
    return link(`#${id}`, `View ${labelText.toLowerCase()}`);
  }

  function listEntries(id) {
    const section = document.getElementById(id);
    if (!section) {
      line('That section is not on this page. Type ls to see the available sections.');
      return;
    }
    const entries = [...section.querySelectorAll('article')];
    if (id === 'skills') {
      section.querySelectorAll('.skill-categories > div').forEach((row) => {
        line(`${readText(row.querySelector('dt'))}: ${readText(row.querySelector('dd'))}`);
      });
    } else {
      entries.forEach((entry) => {
        const title = readText(entry.querySelector('h3'));
        if (!title) return;
        const source = entry.querySelector('.project-links a, h3 a');
        const company = readText(entry.querySelector('.company-name'));
        const date = readText(entry.querySelector('.entry-date, .experience-date, .project-category, .education-gpa'));
        const parts = source ? [link(source.getAttribute('href'), title)] : [title];
        if (company) parts.push(` · ${company}`);
        line(parts);
        if (date) line(date, 'terminal-note');
      });
    }
    line([sectionLink(id)]);
  }

  function profile() {
    line(readText(document.querySelector('h1')));
    line(readText(document.querySelector('.masthead-description')));
    const topics = readText(document.querySelector('.masthead-topics'));
    if (topics) line(topics, 'terminal-note');
  }

  function help() {
    line('Explore: about, research, writing, projects, experience, education, skills, community.');
    line('Quick links: resume, contact. Profile: whoami or neofetch.');
    line('Navigate: go <section> or cd <section>. List sections: ls.');
    line('Appearance: theme system|light|dark; motion pause|resume.');
    line('Terminal: help, clear. Use the arrow keys for command history.');
  }

  function run(command, args) {
    if (!COMMANDS.includes(command) && !sectionNames.includes(command)) {
      line(`Command not found: ${command}. Type help to see the available commands.`);
      return;
    }
    if (command === 'clear') {
      if (args.length) return line('Usage: clear');
      output.replaceChildren();
      return;
    }
    if (command === 'theme') {
      const api = window.PortfolioTheme;
      if (!api?.setPreference) return line('Use the theme control at the top of the page.');
      if (!args.length) {
        line(`Theme preference: ${api.getPreference ? api.getPreference() : 'system'}. Use theme light, theme dark, or theme system.`);
      } else if (args.length === 1 && ['system', 'light', 'dark'].includes(args[0])) {
        api.setPreference(args[0]);
        line(`Theme set to ${args[0]}.`);
      } else line('Usage: theme system|light|dark');
      return;
    }
    if (command === 'motion') {
      const api = window.PortfolioMotion;
      if (!api?.setPaused) return line('Use the motion control beside the animated graphic.');
      if (!args.length) {
        line(`Motion is ${api.isPaused?.() ? 'paused' : 'enabled'}. Use motion pause or motion resume.`);
      } else if (args.length === 1 && ['pause', 'resume'].includes(args[0])) {
        api.setPaused(args[0] === 'pause');
        line(api.isPaused?.() ? 'Motion is paused.' : 'Motion is enabled.');
      } else line('Usage: motion pause|resume');
      return;
    }
    if (command === 'go' || command === 'cd') {
      if (args.length !== 1 || !['intro', 'home', 'top', 'work', ...sectionNames].includes(args[0])) {
        line(`Usage: ${command} ${sectionNames.join('|')}`);
      } else {
        line(`Opening ${args[0]}.`);
        navigate(args[0]);
      }
      return;
    }
    if (args.length) return line(`Use ${command} without arguments. Type help for the command list.`);
    switch (command) {
      case 'help': help(); break;
      case 'ls': sectionNames.forEach((id) => line([link(`#${id}`, id)])); break;
      case 'whoami':
      case 'neofetch': profile(); break;
      case 'about':
        document.querySelectorAll('#about .prose > p').forEach((p) => line(readText(p)));
        line([sectionLink('about')]);
        break;
      case 'resume': {
        const resume = document.querySelector('a[href*=".pdf"]');
        if (resume) line([link(resume.getAttribute('href'), 'Open the one-page resume (PDF)')]);
        else line('The resume link is available in the main navigation.');
        break;
      }
      case 'contact': {
        const email = document.querySelector('.contact-email');
        const gmail = document.querySelector('a[href^="https://mail.google.com/"]');
        if (email) line([link(email.getAttribute('href'), readText(email))]);
        if (gmail) line([link(gmail.getAttribute('href'), 'Compose in Gmail')]);
        line([sectionLink('contact')]);
        break;
      }
      default:
        if (sectionNames.includes(command)) listEntries(command);
        else line(`Command not found: ${command}. Type help to see the available commands.`);
    }
  }

  function execute(raw) {
    const value = raw.trim().slice(0, 160);
    if (!value) return;
    if (history[history.length - 1] !== value) history.push(value);
    if (history.length > 50) history.shift();
    historyIndex = history.length;
    draft = '';
    input.value = '';
    line(`$ ${value}`, 'terminal-command');
    const [typed, ...args] = value.toLowerCase().split(/\s+/);
    const command = typed === 'work' ? 'projects' : typed === 'cv' ? 'resume' : typed;
    try { run(command, args); } catch (_) { line('That command could not complete. The regular page links are still available.'); }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    execute(input.value);
  });

  function placeCaret(value) {
    input.value = value;
    input.setSelectionRange(value.length, value.length);
  }

  input.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (event.key === 'ArrowUp' && history.length) {
      event.preventDefault();
      if (historyIndex === history.length) draft = input.value;
      historyIndex = Math.max(0, historyIndex - 1);
      placeCaret(history[historyIndex]);
    } else if (event.key === 'ArrowDown' && historyIndex < history.length) {
      event.preventDefault();
      historyIndex += 1;
      placeCaret(historyIndex === history.length ? draft : history[historyIndex]);
    } else if (event.key === 'Tab' && !event.shiftKey && input.value.trim()
      && input.selectionStart === input.value.length && input.selectionEnd === input.value.length) {
      const value = input.value.toLowerCase().trimStart();
      const tokens = value.split(/\s+/);
      let options = COMMANDS;
      let prefix = tokens[0];
      let base = '';
      if (tokens.length === 2) {
        base = `${tokens[0]} `;
        prefix = tokens[1];
        if (tokens[0] === 'theme') options = ['system', 'light', 'dark'];
        else if (tokens[0] === 'motion') options = ['pause', 'resume'];
        else if (tokens[0] === 'go' || tokens[0] === 'cd') options = ['home', ...sectionNames];
        else return;
      } else if (tokens.length > 2) return;
      const matches = options.filter((option) => option.startsWith(prefix));
      // Ambiguous prefixes and empty inputs retain ordinary keyboard focus movement.
      if (matches.length !== 1) return;
      event.preventDefault();
      placeCaret(`${base}${matches[0]}${base ? '' : ' '}`);
    }
  });

  function focusTerminal(launcher) {
    if (launcher) lastLauncher = launcher;
    panel.open = true;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    mount.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    input.focus({ preventScroll: true });
  }

  document.querySelectorAll('[data-terminal-launch]').forEach((launcher) => {
    launcher.hidden = false;
    launcher.addEventListener('click', (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      focusTerminal(launcher);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.isComposing) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      lastLauncher = document.activeElement;
      focusTerminal();
    } else if (event.key === 'Escape' && panel.open && mount.contains(event.target)) {
      event.preventDefault();
      panel.open = false;
      const restore = lastLauncher?.isConnected && !mount.contains(lastLauncher) ? lastLauncher : chrome;
      restore.focus({ preventScroll: true });
    }
  });

  line('Welcome. Explore the work, research, and writing of Viren Velacheri.');
  line('Type help, or choose a command below.', 'terminal-note');
  mount.hidden = false;
})();
