/* The owner workspace uses the Site's authenticated, same-origin API. */
(() => {
  'use strict';
  if (!document.body.classList.contains('editor-page')) return;
  const access = document.getElementById('editor-access');
  const gate = document.querySelector('[data-editor-gate]');
  const workspace = document.querySelector('[data-editor-workspace]');
  const signIn = document.querySelector('[data-editor-signin]');
  const signOut = document.querySelector('[data-editor-signout]');
  const form = document.querySelector('[data-note-form]');
  const fields = document.querySelector('[data-note-fields]');
  const newButton = document.querySelector('[data-new-note]');
  const postList = document.querySelector('[data-post-list]');
  const postListStatus = document.querySelector('[data-post-list-status]');
  const noteStatus = document.querySelector('[data-note-status]');
  const viewNote = document.querySelector('[data-view-note]');
  if (!access || !gate || !workspace || !form || !fields) return;

  let posts = [];
  let currentId = null;
  let currentStatus = 'draft';
  let busy = false;
  let dirty = false;
  let slugEdited = false;
  const control = (name) => form.elements.namedItem(name);
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  function feedback(target, text, error = false) {
    target.textContent = text;
    target.dataset.error = String(error);
  }
  function dateText(value) {
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? '' : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  async function api(path, options = {}) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(path, {
        ...options, credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = typeof data.error === 'string' ? data.error.slice(0, 240) : '';
        throw new Error(detail || (response.status === 401 || response.status === 403
          ? 'Your owner session could not be verified. Sign in again and retry.'
          : 'The request could not be completed. Please try again.'));
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('The request took too long. Your changes are still here; please retry.');
      throw error;
    } finally { window.clearTimeout(timeout); }
  }
  function publicNoteURL(slug) {
    const path = `/notes/${encodeURIComponent(slug)}`;
    return window.PortfolioBackend?.siteURL ? window.PortfolioBackend.siteURL(path) : path;
  }
  function updatePublishedLink() {
    viewNote.hidden = currentStatus !== 'published' || !currentId;
    if (!viewNote.hidden) viewNote.href = publicNoteURL(control('slug').value);
  }
  function preview() {
    document.querySelector('[data-preview-title]').textContent = control('title').value.trim() || 'Untitled note';
    document.querySelector('[data-preview-excerpt]').textContent = control('excerpt').value.trim();
    document.querySelector('[data-preview-tags]').textContent = control('tags').value.split(',').map((tag) => tag.trim()).filter(Boolean).join(' · ');
    const content = document.querySelector('[data-preview-body]');
    content.replaceChildren(...control('body').value.split(/\n\s*\n/).filter((paragraph) => paragraph.trim())
      .map((paragraph) => node('p', '', paragraph.trim())));
  }
  function renderPosts() {
    postList.replaceChildren();
    posts.forEach((post) => {
      const item = node('li');
      const button = node('button', '', post.title || 'Untitled note');
      button.type = 'button';
      button.disabled = busy;
      button.setAttribute('aria-current', String(post.id === currentId));
      button.append(node('small', '', `${post.status === 'published' ? 'Published' : 'Draft'}${dateText(post.updated_at) ? ` · ${dateText(post.updated_at)}` : ''}`));
      button.addEventListener('click', () => {
        if (busy || (dirty && !window.confirm('Discard your unsaved changes and open this note?'))) return;
        loadPost(post);
      });
      item.append(button);
      postList.append(item);
    });
    postListStatus.textContent = posts.length ? `${posts.length} ${posts.length === 1 ? 'note' : 'notes'}` : 'No notes yet. Start with a new note.';
  }
  function loadPost(post) {
    currentId = post?.id || null;
    currentStatus = post?.status || 'draft';
    ['title', 'slug', 'excerpt', 'body'].forEach((name) => { control(name).value = typeof post?.[name] === 'string' ? post[name] : ''; });
    control('tags').value = Array.isArray(post?.tags) ? post.tags.filter((tag) => typeof tag === 'string').join(', ') : '';
    control('tags').setCustomValidity('');
    dirty = false;
    slugEdited = Boolean(currentId);
    feedback(noteStatus, currentId ? `Editing ${currentStatus === 'published' ? 'a published note' : 'a draft'}.` : 'Your new note is ready to write.');
    updatePublishedLink();
    preview();
    renderPosts();
  }
  function setBusy(value) {
    busy = value;
    fields.disabled = value;
    newButton.disabled = value;
    postList.querySelectorAll('button').forEach((button) => { button.disabled = value; });
  }
  function makeSlug(value) {
    return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '');
  }
  form.addEventListener('input', (event) => {
    dirty = true;
    if (event.target === control('tags')) control('tags').setCustomValidity('');
    if (event.target === control('slug')) slugEdited = true;
    if (event.target === control('title') && !currentId && !slugEdited) control('slug').value = makeSlug(control('title').value);
    preview();
  });
  newButton.addEventListener('click', () => {
    if (busy || (dirty && !window.confirm('Discard your unsaved changes and start a new note?'))) return;
    loadPost(null);
    control('title').focus();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !form.reportValidity()) return;
    const status = event.submitter?.dataset.saveStatus;
    if (!['draft', 'published'].includes(status)) return;
    const payload = Object.fromEntries(['title', 'slug', 'excerpt', 'body'].map((name) => [name, control(name).value.trim()]));
    const topics = control('tags').value.split(',').map((tag) => tag.trim()).filter(Boolean);
    const seen = new Set();
    payload.tags = topics.filter((tag) => { const key = tag.toLocaleLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; });
    if (payload.tags.length > 8 || payload.tags.some((tag) => tag.length > 30 || /[\r\n\u0000]/.test(tag))) {
      control('tags').setCustomValidity('Use up to 8 tags, with no more than 30 characters each.');
      control('tags').reportValidity();
      return;
    }
    payload.status = status;
    setBusy(true);
    feedback(noteStatus, status === 'published' ? 'Publishing your note…' : 'Saving your draft…');
    try {
      const result = await api(currentId ? `/api/admin/posts/${encodeURIComponent(currentId)}` : '/api/admin/posts', {
        method: currentId ? 'PUT' : 'POST', body: JSON.stringify(payload)
      });
      if (!result.post || typeof result.post.id !== 'string') throw new Error('The server did not confirm the save. Your text is still here; please retry.');
      posts = [result.post, ...posts.filter((post) => post.id !== result.post.id)];
      loadPost(result.post);
      feedback(noteStatus, status === 'published' ? 'Your note is published.' : 'Your draft is saved. It is visible only in this editor.');
    } catch (error) {
      feedback(noteStatus, error.message || 'The note could not be saved. Your text is still here; please retry.', true);
    } finally { setBusy(false); }
  });
  window.addEventListener('beforeunload', (event) => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });
  async function initialize() {
    try {
      const session = await api('/api/session');
      signOut.hidden = !session.signedIn;
      if (!session.owner) {
        feedback(access, session.signedIn ? 'This signed-in account does not have access to the editor.' : 'Sign in with the portfolio owner’s account to continue.');
        gate.hidden = false;
        if (typeof session.signIn === 'string' && session.signIn.startsWith('/signin-with-chatgpt?')) signIn.href = session.signIn;
        return;
      }
      feedback(access, 'You are signed in as the portfolio owner.');
      workspace.hidden = false;
      loadPost(null);
      const postTask = api('/api/admin/posts').then((data) => {
        if (!Array.isArray(data.posts)) throw new Error('Notes could not be loaded. Please reload to retry.');
        posts = data.posts.filter((post) => post && typeof post.id === 'string');
        renderPosts();
      }).catch((error) => { feedback(postListStatus, error.message || 'Notes could not be loaded. Please reload to retry.', true); });
      await postTask;
    } catch (error) {
      feedback(access, error.message || 'Access could not be checked. Please reload to retry.', true);
      gate.hidden = false;
    }
  }
  initialize();
})();
