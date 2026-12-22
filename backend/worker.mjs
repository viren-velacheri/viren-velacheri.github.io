/* Publishing uses D1; contact messages go directly to the owner's email. */
const PUBLIC_ORIGIN = 'https://viren-velacheri.github.io';
const HOUR = 60 * 60 * 1000;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const POST_COLUMNS = 'id, title, slug, excerpt, tags, body, status, created_at, updated_at, author_id';
const CONTACT_RECIPIENT = 'viren.velacheri@gmail.com';

class ApiError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

function identity(request, env) {
  const id = request.headers.get('oai-authenticated-user-id')?.trim() || '';
  const email = request.headers.get('oai-authenticated-user-email')?.trim() || '';
  const configured = typeof env.OWNER_EMAIL === 'string' ? env.OWNER_EMAIL.trim() : '';
  return { id, signedIn: Boolean(id && email), owner: Boolean(id && email && configured && email.toLowerCase() === configured.toLowerCase()) };
}

function owner(request, env) {
  const user = identity(request, env);
  if (!user.owner) throw new ApiError(403, 'Only the site owner can access this area.');
  return user;
}

function headers(request, extra = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const origin = request.headers.get('Origin');
  const values = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    Vary: 'Origin',
    ...extra
  });
  if (origin === url.origin || (origin === PUBLIC_ORIGIN && !path.startsWith('/api/admin') && path !== '/api/session')) {
    values.set('Access-Control-Allow-Origin', origin);
    if (origin === url.origin && (path.startsWith('/api/admin') || path === '/api/session')) {
      values.set('Access-Control-Allow-Credentials', 'true');
    }
  }
  return values;
}

function json(request, value, status = 200, extra = {}) {
  return new Response(JSON.stringify(value), { status, headers: headers(request, extra) });
}

function database(env) {
  if (!env.DB || typeof env.DB.prepare !== 'function') throw new ApiError(503, 'The service is temporarily unavailable. Please try again later.');
  return env.DB;
}

function checkOrigin(request, admin = false, required = false) {
  const origin = request.headers.get('Origin');
  const own = new URL(request.url).origin;
  if ((!origin && required) || (origin && origin !== own && (admin || origin !== PUBLIC_ORIGIN))) {
    throw new ApiError(403, 'This request is not allowed from that origin.');
  }
}

function requireMethod(request, methods) {
  if (!methods.includes(request.method)) throw new ApiError(405, 'That method is not supported.', { Allow: methods.join(', ') });
}

async function readJSON(request, limit) {
  if (!/^application\/json(?:\s*;.*)?$/i.test(request.headers.get('Content-Type') || '')) {
    throw new ApiError(415, 'Submit the form as JSON.');
  }
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > limit) throw new ApiError(413, 'The submitted content is too large.');
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, 'The request body is missing.');
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new ApiError(413, 'The submitted content is too large.');
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    chunks.forEach((chunk) => { bytes.set(chunk, offset); offset += chunk.byteLength; });
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected an object');
    return value;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'The submitted JSON is not valid.');
  } finally {
    reader.releaseLock();
  }
}

function field(body, name, maximum, { optional = false, multiline = false } = {}) {
  if (optional && (body[name] === undefined || body[name] === null)) return '';
  if (typeof body[name] !== 'string') throw new ApiError(400, `Enter a valid ${name}.`);
  const value = body[name].trim();
  if ((!optional && !value) || value.length > maximum || (!multiline && /[\r\n\u0000]/.test(value))) {
    throw new ApiError(400, `Enter a valid ${name} of up to ${maximum} characters.`);
  }
  return value;
}

function validateTags(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 8) throw new ApiError(400, 'Use up to 8 tags of 30 characters each.');
  const seen = new Set();
  return value.map((tag) => {
    if (typeof tag !== 'string' || !tag.trim() || tag.trim().length > 30 || /[,\r\n\u0000]/.test(tag)) {
      throw new ApiError(400, 'Use up to 8 tags of 30 characters each.');
    }
    return tag.trim();
  }).filter((tag) => {
    const key = tag.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function postRecord(row) {
  if (!row) return null;
  let tags = [];
  try { tags = validateTags(JSON.parse(row.tags || '[]')); } catch (_) { /* Older notes need no tags. */ }
  return { ...row, tags };
}

function validatePost(body) {
  const post = {
    title: field(body, 'title', 120),
    slug: field(body, 'slug', 80),
    excerpt: field(body, 'excerpt', 300, { optional: true, multiline: true }),
    tags: validateTags(body.tags),
    body: field(body, 'body', 30000, { multiline: true }),
    status: body.status
  };
  if (!SLUG.test(post.slug)) throw new ApiError(400, 'Use lowercase letters, numbers, and single hyphens for the note URL.');
  if (!['draft', 'published'].includes(post.status)) throw new ApiError(400, 'Choose draft or published.');
  return post;
}

function validateContact(body) {
  if (body.website !== undefined && (typeof body.website !== 'string' || body.website.trim())) {
    throw new ApiError(400, 'The form could not be accepted.');
  }
  const age = Date.now() - body.startedAt;
  if (typeof body.startedAt !== 'number' || !Number.isFinite(age) || age < 2000 || age > 24 * HOUR) {
    throw new ApiError(400, 'Please take a moment to complete the form and try again.');
  }
  const contact = {
    name: field(body, 'name', 120),
    email: field(body, 'email', 254),
    subject: field(body, 'subject', 160, { optional: true }),
    message: field(body, 'message', 5000, { multiline: true })
  };
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact.email)) throw new ApiError(400, 'Enter a valid email address.');
  return contact;
}

async function sendContactEmail(contact) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let stage = 'request';
  let providerStatus = null;
  let providerType = null;
  let providerAccepted = null;
  try {
    const response = await fetch(`https://formsubmit.co/ajax/${CONTACT_RECIPIENT}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Origin: PUBLIC_ORIGIN, Referer: PUBLIC_ORIGIN + '/', 'User-Agent': 'Mozilla/5.0' },
      body: JSON.stringify({
        name: contact.name, email: contact.email, subject: contact.subject, message: contact.message,
        _subject: contact.subject ? `Portfolio message: ${contact.subject}` : 'A message from your portfolio',
        _replyto: contact.email, _template: 'table', _captcha: 'false', _url: PUBLIC_ORIGIN + '/'
      }),
      signal: controller.signal,
      redirect: 'error'
    });
    providerStatus = response.status;
    providerType = response.headers.get('Content-Type');
    stage = 'http-response';
    if (!response.ok) throw new Error('Email service rejected the request.');
    stage = 'json-response';
    const result = await response.json();
    stage = 'acceptance';
    providerAccepted = result?.success === true || result?.success === 'true';
    if (result?.success !== true && result?.success !== 'true') throw new Error('Email service did not confirm acceptance.');
  } catch (error) {
    // Only transport metadata is logged; names, addresses, and message text are excluded.
    const delivery = { stage, providerStatus, providerType, providerAccepted, errorType: error?.name || 'Error' };
    console.error('contact_delivery_unavailable', JSON.stringify(delivery));
    const failure = new ApiError(502, 'Email delivery is unavailable right now. Please try again or use the email link below.');
    failure.delivery = delivery;
    throw failure;
  } finally { clearTimeout(timeout); }
}

async function contactLimit(request, db) {
  const address = request.headers.get('CF-Connecting-IP');
  let bucket = 'contact:global';
  let limit = 20;
  if (address) {
    const bytes = new TextEncoder().encode(`${new URL(request.url).origin}|${address}`);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    bucket = 'contact:ip:' + Array.from(hash, (value) => value.toString(16).padStart(2, '0')).join('');
    limit = 5;
  }
  const period = Math.floor(Date.now() / HOUR) * HOUR;
  const row = await db.prepare(`INSERT INTO rate_limits (bucket, window_start, count) VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET count = CASE WHEN rate_limits.window_start < excluded.window_start THEN 1 ELSE rate_limits.count + 1 END,
    window_start = excluded.window_start
    WHERE rate_limits.window_start < excluded.window_start OR rate_limits.count < ? RETURNING count`)
    .bind(bucket, period, limit).first();
  if (!row) {
    const retry = Math.max(1, Math.ceil((period + HOUR - Date.now()) / 1000));
    throw new ApiError(429, 'Too many messages. Please try again later or use the email link.', { 'Retry-After': String(retry) });
  }
}

function preflight(request, path) {
  const admin = path.startsWith('/api/admin') || path === '/api/session';
  checkOrigin(request, admin, true);
  let methods;
  if (path === '/api/contact') methods = ['POST'];
  else if (path === '/api/admin/posts') methods = ['GET', 'POST'];
  else if (/^\/api\/admin\/posts\/[^/]+$/.test(path)) methods = ['PUT'];
  else if (['/api/health', '/api/session', '/api/posts'].includes(path) || /^\/api\/posts\/[^/]+$/.test(path)) methods = ['GET'];
  else throw new ApiError(404, 'That endpoint does not exist.');
  const method = request.headers.get('Access-Control-Request-Method');
  if (!method || !methods.includes(method)) throw new ApiError(405, 'That method is not supported.', { Allow: methods.join(', ') });
  const requested = (request.headers.get('Access-Control-Request-Headers') || '').split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  if (requested.some((name) => name !== 'content-type')) throw new ApiError(403, 'Those request headers are not allowed.');
  return new Response(null, { status: 204, headers: headers(request, {
    'Access-Control-Allow-Methods': methods.join(', '),
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600'
  }) });
}

async function routeAPI(request, env, path) {
  if (request.method === 'OPTIONS') return preflight(request, path);
  const admin = path.startsWith('/api/admin') || path === '/api/session';
  checkOrigin(request, admin);
  if (path === '/api/session') {
    requireMethod(request, ['GET']);
    const user = identity(request, env);
    return json(request, { owner: user.owner, signedIn: user.signedIn, signIn: '/signin-with-chatgpt?return_to=%2Fadmin%2F' });
  }
  if (path === '/api/health') {
    requireMethod(request, ['GET']);
    database(env);
    return json(request, { ok: true, features: { contact: env.CONTACT_EMAIL_VERIFIED === 'true', publishing: true } });
  }
  if (path === '/api/posts') {
    requireMethod(request, ['GET']);
    const result = await database(env).prepare("SELECT id, title, slug, excerpt, tags, created_at, updated_at FROM posts WHERE status = 'published' ORDER BY updated_at DESC, id DESC LIMIT 30").all();
    return json(request, { posts: (result.results || []).map(postRecord) });
  }
  const publicNote = path.match(/^\/api\/posts\/([^/]+)$/);
  if (publicNote) {
    requireMethod(request, ['GET']);
    const slug = decodeSlug(publicNote[1]);
    const post = await database(env).prepare("SELECT id, title, slug, excerpt, tags, body, created_at, updated_at FROM posts WHERE slug = ? AND status = 'published'").bind(slug).first();
    if (!post) throw new ApiError(404, 'That note is not published.');
    return json(request, { post: postRecord(post) });
  }
  if (path === '/api/contact') {
    requireMethod(request, ['POST']);
    checkOrigin(request, false, true);
    const contact = validateContact(await readJSON(request, 16 * 1024));
    if (env.CONTACT_EMAIL_VERIFIED !== 'true') throw new ApiError(503, 'The contact form is temporarily unavailable. Please use the email link below.');
    const db = database(env);
    await contactLimit(request, db);
    await sendContactEmail(contact);
    return json(request, { ok: true, message: 'Your message was sent by email. Thank you.' }, 201);
  }
  if (path.startsWith('/api/admin/')) {
    const user = owner(request, env);
    const db = database(env);
    if (path === '/api/admin/posts') {
      requireMethod(request, ['GET', 'POST']);
      if (request.method === 'GET') {
        const result = await db.prepare(`SELECT ${POST_COLUMNS} FROM posts ORDER BY updated_at DESC, id DESC LIMIT 100`).all();
        return json(request, { posts: (result.results || []).map(postRecord) });
      }
      checkOrigin(request, true, true);
      const post = validatePost(await readJSON(request, 128 * 1024));
      const now = new Date().toISOString();
      const saved = await db.prepare(`INSERT INTO posts (${POST_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${POST_COLUMNS}`)
        .bind(crypto.randomUUID(), post.title, post.slug, post.excerpt, JSON.stringify(post.tags), post.body, post.status, now, now, user.id).first();
      return json(request, { post: postRecord(saved) }, 201);
    }
    const noteID = path.match(/^\/api\/admin\/posts\/([^/]+)$/);
    if (noteID) {
      requireMethod(request, ['PUT']);
      checkOrigin(request, true, true);
      if (!ID.test(noteID[1])) throw new ApiError(404, 'That note does not exist.');
      const post = validatePost(await readJSON(request, 128 * 1024));
      const saved = await db.prepare(`UPDATE posts SET title = ?, slug = ?, excerpt = ?, tags = ?, body = ?, status = ?, updated_at = ? WHERE id = ? RETURNING ${POST_COLUMNS}`)
        .bind(post.title, post.slug, post.excerpt, JSON.stringify(post.tags), post.body, post.status, new Date().toISOString(), noteID[1]).first();
      if (!saved) throw new ApiError(404, 'That note does not exist.');
      return json(request, { post: postRecord(saved) });
    }
  }
  throw new ApiError(404, 'That endpoint does not exist.');
}

export async function handleApi(request, env = {}) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
  if (path !== '/api' && !path.startsWith('/api/')) return null;
  try {
    return await routeAPI(request, env, path);
  } catch (error) {
    if (error instanceof ApiError) return json(request, { error: error.message, ...(error.delivery ? { delivery: error.delivery } : {}) }, error.status, error.headers);
    if (/UNIQUE constraint failed:\s*posts\.slug/i.test(error?.message || '')) {
      return json(request, { error: 'That note URL is already in use. Choose another one.' }, 409);
    }
    return json(request, { error: 'The service is temporarily unavailable. Please try again later.' }, 503);
  }
}

function decodeSlug(value) {
  let slug;
  try { slug = decodeURIComponent(value); } catch (_) { throw new ApiError(404, 'That note does not exist.'); }
  if (slug.length > 80 || !SLUG.test(slug)) throw new ApiError(404, 'That note does not exist.');
  return slug;
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function notePage(post) {
  const title = post ? post.title : 'Note not found';
  const paragraphs = post
    ? post.body.split(/\n\s*\n/).map((paragraph) => `<p>${escapeHTML(paragraph).replace(/\n/g, '<br>')}</p>`).join('')
    : '<p>This note is not published. You can explore the rest of my writing below.</p>';
  const date = post && Number.isFinite(Date.parse(post.updated_at))
    ? new Date(post.updated_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '';
  const tags = post?.tags || [];
  const tagLinks = tags.length ? `<div class="writing-tags">${tags.map((tag) => `<a class="writing-tag" href="https://viren-velacheri.github.io/?writing-tag=${encodeURIComponent(tag)}#writing">${escapeHTML(tag)}</a>`).join('')}</div>` : '';
  const related = post ? `<aside class="related-writing" data-related-writing data-current-slug="${escapeHTML(post.slug)}" data-current-tags="${escapeHTML(JSON.stringify(tags))}" hidden></aside>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHTML(title)} | Viren Velacheri</title><meta name="description" content="${escapeHTML(post?.excerpt || 'Notes by Viren Velacheri.')}"><meta name="theme-color" content="#faf8f3"><script src="/assets/js/theme.js"></script><link rel="stylesheet" href="/assets/css/style.css"><link rel="stylesheet" href="/assets/css/interactive.css"><link rel="stylesheet" href="/assets/css/microsoft.css"><link rel="stylesheet" href="/assets/css/notes.css"><link rel="stylesheet" href="/assets/css/writing.css"><script src="/assets/js/backend.js" defer></script><script src="/assets/js/writing.js" defer></script></head><body class="essay-page note-page"><a class="skip-link" href="#main-content">Skip to content</a><header class="site-header"><div class="header-inner"><a class="wordmark" href="/">Viren Velacheri</a><div class="site-tools"><a href="/#writing">All writing</a><label class="theme-control" data-theme-control hidden><span class="sr-only">Color theme</span><select data-theme-select aria-label="Color theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label></div></div></header><main id="main-content" class="page-width"><section class="masthead essay-masthead" aria-labelledby="note-title"><div class="masthead-side"><span class="small-label">Note${date ? ` · ${escapeHTML(date)}` : ''}</span></div><div class="masthead-copy"><h1 id="note-title">${escapeHTML(title)}</h1>${post?.excerpt ? `<p class="masthead-description">${escapeHTML(post.excerpt)}</p>` : ''}${tagLinks}</div></section><article class="article-section"><div class="prose">${paragraphs}<p><a href="/#writing">Explore all writing</a></p></div></article>${related}</main></body></html>`;
}

export async function renderNote(request, env = {}) {
  const path = new URL(request.url).pathname;
  const match = path.match(/^\/notes\/([^/]+)\/?$/);
  if (!match) return null;
  const pageHeaders = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=60',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"
  };
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response('Method not allowed', { status: 405, headers: { ...pageHeaders, Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
  }
  try {
    const slug = decodeSlug(match[1]);
    const post = await database(env).prepare("SELECT title, slug, excerpt, tags, body, updated_at FROM posts WHERE slug = ? AND status = 'published'").bind(slug).first();
    return new Response(request.method === 'HEAD' ? null : notePage(postRecord(post)), { status: post ? 200 : 404, headers: pageHeaders });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 503;
    return new Response(request.method === 'HEAD' ? null : notePage(null), { status, headers: { ...pageHeaders, 'Cache-Control': 'no-store' } });
  }
}

export default {
  async fetch(request, env) {
    return await handleApi(request, env) || await renderNote(request, env) || new Response('Not found', { status: 404 });
  }
};
