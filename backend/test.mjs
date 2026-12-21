import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { handleApi, renderNote } from './worker.mjs';

const BASE = 'https://portfolio.example';
const OWNER = 'owner@example.test';
const PUBLIC = 'https://viren-velacheri.github.io';

function environment() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('drizzle/', import.meta.url)).sort()) {
    sqlite.exec(readFileSync(new URL('drizzle/' + file, import.meta.url), 'utf8'));
  }
  const db = { prepare(sql) {
    const statement = sqlite.prepare(sql);
    function bound(values) {
      return {
        bind: (...args) => bound(args),
        async first() { return statement.get(...values) || null; },
        async all() { return { results: statement.all(...values) }; },
        async run() { const result = statement.run(...values); return { success: true, meta: { changes: Number(result.changes) } }; }
      };
    }
    return bound([]);
  } };
  return { DB: db, OWNER_EMAIL: OWNER, sqlite };
}

function request(path, { method = 'GET', data, auth = false, origin = BASE, headers = {} } = {}) {
  const values = new Headers(headers);
  if (origin !== null) values.set('Origin', origin);
  if (auth) {
    values.set('oai-authenticated-user-id', 'site-owner-stable-id');
    values.set('oai-authenticated-user-email', auth === true ? OWNER : auth);
  }
  if (data !== undefined) values.set('Content-Type', 'application/json');
  return new Request(BASE + path, { method, headers: values, body: data === undefined ? undefined : JSON.stringify(data) });
}

const draft = (extra = {}) => ({ title: 'A useful note', slug: 'a-useful-note', excerpt: 'A short summary.', body: 'One paragraph.\n\nAnother paragraph.', status: 'draft', ...extra });
const contact = (extra = {}) => ({ name: 'Local QA', email: 'local-qa@example.test', subject: 'Local test', message: 'This stays in an in-memory test database.', website: '', startedAt: Date.now() - 3000, ...extra });
const call = async (env, path, options) => {
  const response = await handleApi(request(path, options), env);
  const value = response.status === 204 ? null : await response.json();
  return { response, value };
};
const create = async (env, data = draft()) => (await call(env, '/api/admin/posts', { method: 'POST', data, auth: true })).value.post;

test('health reports enabled features only with a bound database', async () => {
  const env = environment();
  const healthy = await call(env, '/api/health');
  assert.equal(healthy.response.status, 200);
  assert.deepEqual(healthy.value, { ok: true, features: { contact: true, publishing: true } });
  const absent = await call({}, '/api/health');
  assert.equal(absent.response.status, 503);
});

test('owner sessions require both trusted identity fields and configured owner email', async () => {
  const env = environment();
  assert.equal((await call(env, '/api/session')).value.owner, false);
  assert.equal((await call(env, '/api/session', { auth: true })).value.owner, true);
  assert.equal((await call(env, '/api/session', { auth: 'OWNER@EXAMPLE.TEST' })).value.owner, true);
  assert.equal((await call(env, '/api/session', { auth: 'visitor@example.test' })).value.owner, false);
  assert.equal((await call(env, '/api/session', { headers: { 'oai-authenticated-user-email': OWNER } })).value.owner, false);
  delete env.OWNER_EMAIL;
  assert.equal((await call(env, '/api/session', { auth: true })).value.owner, false);
});

test('private routes deny anonymous and non-owner visitors without leaking records', async () => {
  const env = environment();
  for (const path of ['/api/admin/posts', '/api/admin/messages']) {
    assert.equal((await call(env, path)).response.status, 403);
    assert.equal((await call(env, path, { auth: 'visitor@example.test' })).response.status, 403);
    assert.equal((await call(env, path, { auth: true })).response.headers.get('Cache-Control'), 'no-store');
  }
});

test('draft creation, publication, update and return to draft preserve privacy and stable author ID', async () => {
  const env = environment();
  const first = await call(env, '/api/admin/posts', { method: 'POST', data: draft(), auth: true });
  assert.equal(first.response.status, 201);
  const post = first.value.post;
  assert.equal(post.author_id, 'site-owner-stable-id');
  assert.equal((await call(env, '/api/posts')).value.posts.length, 0);
  assert.equal((await call(env, '/api/posts/' + post.slug)).response.status, 404);
  const update = await call(env, '/api/admin/posts/' + post.id, { method: 'PUT', auth: true, data: draft({ status: 'published' }) });
  assert.equal(update.response.status, 200);
  const summaries = (await call(env, '/api/posts')).value.posts;
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].body, undefined);
  assert.equal(summaries[0].author_id, undefined);
  const full = (await call(env, '/api/posts/' + post.slug)).value.post;
  assert.equal(full.body, draft().body);
  assert.equal(full.author_id, undefined);
  assert.equal((await call(env, '/api/admin/posts', { auth: true })).value.posts.length, 1);
  await call(env, '/api/admin/posts/' + post.id, { method: 'PUT', auth: true, data: draft({ status: 'draft' }) });
  assert.equal((await call(env, '/api/posts')).value.posts.length, 0);
  assert.equal((await call(env, '/api/posts/' + post.slug)).response.status, 404);
});

test('slug conflicts return a helpful409 and missing updates return404', async () => {
  const env = environment();
  await create(env);
  assert.equal((await call(env, '/api/admin/posts', { method: 'POST', auth: true, data: draft() })).response.status, 409);
  assert.equal((await call(env, '/api/admin/posts/00000000-0000-4000-8000-000000000000', { method: 'PUT', auth: true, data: draft() })).response.status, 404);
});

test('post validation rejects bad slugs, missing fields, excessive values and unexpected status', async () => {
  const env = environment();
  for (const data of [draft({ slug: '../bad' }), draft({ slug: 'A-title' }), draft({ title: '' }), draft({ title: 'a'.repeat(121) }), draft({ excerpt: 'a'.repeat(301) }), draft({ body: '' }), draft({ body: 'a'.repeat(30001) }), draft({ status: 'public' }), draft({ title: null })]) {
    assert.equal((await call(env, '/api/admin/posts', { method: 'POST', auth: true, data })).response.status, 400);
  }
  assert.equal((await call(env, '/api/admin/posts', { method: 'POST', auth: true, data: draft({ body: 'a'.repeat(30000) }) })).response.status, 201);
});

test('all admin mutations require same-origin JSON even for the owner', async () => {
  const env = environment();
  for (const origin of [PUBLIC, 'https://evil.example', null]) {
    assert.equal((await call(env, '/api/admin/posts', { method: 'POST', auth: true, origin, data: draft() })).response.status, 403);
  }
  const raw = request('/api/admin/posts', { method: 'POST', auth: true, data: draft() });
  raw.headers.set('Content-Type', 'text/plain');
  assert.equal((await handleApi(raw, env)).status, 415);
});

test('public and private CORS use exact allowed origins and never a wildcard', async () => {
  const env = environment();
  const publicRead = await call(env, '/api/posts', { origin: PUBLIC });
  assert.equal(publicRead.response.status, 200);
  assert.equal(publicRead.response.headers.get('Access-Control-Allow-Origin'), PUBLIC);
  assert.equal(publicRead.response.headers.get('Access-Control-Allow-Credentials'), null);
  const denied = await call(env, '/api/posts', { origin: 'https://evil.example' });
  assert.equal(denied.response.status, 403);
  assert.equal(denied.response.headers.get('Access-Control-Allow-Origin'), null);
  const privateRead = await call(env, '/api/admin/posts', { auth: true });
  assert.equal(privateRead.response.headers.get('Access-Control-Allow-Origin'), BASE);
  assert.equal(privateRead.response.headers.get('Access-Control-Allow-Credentials'), 'true');
  const deniedSession = await call(env, '/api/session/', { auth: true, origin: PUBLIC });
  assert.equal(deniedSession.response.status, 403);
  assert.equal(deniedSession.response.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal((await call(env, '/api/posts', { origin: null })).response.status, 200);
});

test('preflight permits only the route-specific method and content-type header', async () => {
  const env = environment();
  const valid = await handleApi(request('/api/contact', { method: 'OPTIONS', origin: PUBLIC, headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } }), env);
  assert.equal(valid.status, 204);
  assert.equal(valid.headers.get('Access-Control-Allow-Origin'), PUBLIC);
  assert.equal(valid.headers.get('Access-Control-Allow-Methods'), 'POST');
  assert.equal((await handleApi(request('/api/contact', { method: 'OPTIONS', origin: PUBLIC, headers: { 'Access-Control-Request-Method': 'DELETE' } }), env)).status, 405);
  assert.equal((await handleApi(request('/api/contact', { method: 'OPTIONS', origin: PUBLIC, headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization' } }), env)).status, 403);
  assert.equal((await handleApi(request('/api/admin/posts', { method: 'OPTIONS', origin: PUBLIC, headers: { 'Access-Control-Request-Method': 'POST' } }), env)).status, 403);
});

test('contacts persist to the private inbox and are never exposed by public routes', async () => {
  const env = environment();
  const sent = await call(env, '/api/contact', { method: 'POST', origin: PUBLIC, data: contact({ subject: '' }) });
  assert.equal(sent.response.status, 201);
  assert.deepEqual(sent.value, { ok: true, message: 'Your message was saved to my inbox.' });
  assert.equal((await call(env, '/api/admin/messages')).response.status, 403);
  const inbox = await call(env, '/api/admin/messages', { auth: true });
  assert.equal(inbox.value.messages.length, 1);
  assert.equal(inbox.value.messages[0].message, contact().message);
  assert.equal(inbox.value.messages[0].subject, '');
  assert.equal((await call(env, '/api/messages')).response.status, 404);
  const id = inbox.value.messages[0].id;
  assert.equal((await call(env, '/api/admin/messages/' + id, { method: 'DELETE' })).response.status, 403);
  assert.equal((await call(env, '/api/admin/messages/' + id, { method: 'DELETE', auth: true })).response.status, 200);
  assert.equal((await call(env, '/api/admin/messages', { auth: true })).value.messages.length, 0);
});

test('contact validation rejects spam indicators, invalid email, size violations and invalid form timing', async () => {
  const env = environment();
  for (const data of [contact({ website: 'https://spam.example' }), contact({ email: 'not-an-email' }), contact({ email: 'a@b.test\r\nInjected: yes' }), contact({ message: '' }), contact({ message: 'a'.repeat(5001) }), contact({ startedAt: Date.now() }), contact({ startedAt: Date.now() - 25 * 3600000 }), contact({ startedAt: 'yesterday' }), contact({ name: '' }), contact({ subject: 'a'.repeat(161) })]) {
    assert.equal((await call(env, '/api/contact', { method: 'POST', data })).response.status, 400);
  }
  assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 0);
});

test('contact rate limit is atomic, per-address, and never stores the raw address', async () => {
  const env = environment();
  const send = (ip) => call(env, '/api/contact', { method: 'POST', data: contact(), headers: { 'CF-Connecting-IP': ip } });
  const responses = await Promise.all(Array.from({ length: 8 }, () => send('192.0.2.1')));
  assert.equal(responses.filter((entry) => entry.response.status === 201).length, 5);
  assert.equal(responses.filter((entry) => entry.response.status === 429).length, 3);
  const limited = responses.find((entry) => entry.response.status === 429);
  assert(Number(limited.response.headers.get('Retry-After')) > 0);
  assert.equal((await send('192.0.2.2')).response.status, 201);
  const bucket = env.sqlite.prepare('SELECT bucket FROM rate_limits').all();
  assert(bucket.every((entry) => !entry.bucket.includes('192.0.2.')));
  env.sqlite.prepare('UPDATE rate_limits SET window_start = window_start - 3600000').run();
  assert.equal((await send('192.0.2.1')).response.status, 201);
});

test('contact uses a bounded global fallback when proxy address information is absent', async () => {
  const env = environment();
  for (let index = 0; index < 20; index++) assert.equal((await call(env, '/api/contact', { method: 'POST', data: contact() })).response.status, 201);
  assert.equal((await call(env, '/api/contact', { method: 'POST', data: contact() })).response.status, 429);
});

test('streamed request limits do not trust content-length', async () => {
  const env = environment();
  const body = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('x'.repeat(17000))); controller.close(); } });
  const response = await handleApi(new Request(BASE + '/api/contact', { method: 'POST', body, duplex: 'half', headers: { Origin: BASE, 'Content-Type': 'application/json', 'Content-Length': '1' } }), env);
  assert.equal(response.status, 413);
  const badJSON = new Request(BASE + '/api/contact', { method: 'POST', body: '{', headers: { Origin: BASE, 'Content-Type': 'application/json' } });
  assert.equal((await handleApi(badJSON, env)).status, 400);
});

test('unsupported methods and unknown endpoints fail safely', async () => {
  const env = environment();
  const wrong = await call(env, '/api/posts', { method: 'POST', data: {} });
  assert.equal(wrong.response.status, 405);
  assert.equal(wrong.response.headers.get('Allow'), 'GET');
  assert.equal((await call(env, '/api/unknown')).response.status, 404);
  assert.equal(await handleApi(request('/'), env), null);
  assert.equal((await call({ DB: { prepare() { throw new Error('sensitive internal SQL error'); } } }, '/api/posts')).value.error.includes('sensitive'), false);
});

test('published notes render escaped HTML, drafts stay private, and note routes supportHEAD', async () => {
  const env = environment();
  const post = await create(env, draft({ title: '<img src=x onerror=alert(1)>', excerpt: '" onclick="evil', body: '<script>alert(1)</script>\n\nSecond & last paragraph.' }));
  assert.equal((await renderNote(request('/notes/' + post.slug), env)).status, 404);
  await call(env, '/api/admin/posts/' + post.id, { method: 'PUT', auth: true, data: draft({ status: 'published', title: '<img src=x onerror=alert(1)>', excerpt: '" onclick="evil', body: '<script>alert(1)</script>\n\nSecond & last paragraph.' }) });
  const response = await renderNote(request('/notes/' + post.slug + '/'), env);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert(!html.includes('<script>alert(1)</script>'));
  assert(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert(html.includes('Second &amp; last paragraph.'));
  assert(html.includes('content="&quot; onclick=&quot;evil"'));
  assert.equal((await renderNote(request('/notes/' + post.slug, { method: 'HEAD' }), env)).status, 200);
  assert.equal(await (await renderNote(request('/notes/' + post.slug, { method: 'HEAD' }), env)).text(), '');
  assert.equal((await renderNote(request('/notes/bad%2Fslug'), env)).status, 404);
  assert.equal((await renderNote(request('/notes/' + post.slug, { method: 'POST', data: {} }), env)).status, 405);
  assert.equal(await renderNote(request('/writing/'), env), null);
});
