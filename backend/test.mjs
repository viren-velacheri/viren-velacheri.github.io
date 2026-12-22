import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { handleApi, renderNote } from './worker.mjs';

const BASE = 'https://portfolio.example';
const OWNER = 'owner@example.test';
const PUBLIC = 'https://viren-velacheri.github.io';
const originalFetch = globalThis.fetch;
let networkCalls = [];
beforeEach(() => {
  networkCalls = [];
  globalThis.fetch = async (...args) => {
    networkCalls.push(args);
    throw new Error('Unexpected outbound request in backend tests.');
  };
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  assert.equal(networkCalls.length, 0, 'The publishing backend must not send contact messages.');
});

function environment() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('drizzle/', import.meta.url)).sort()) {
    sqlite.exec(readFileSync(new URL('drizzle/' + file, import.meta.url), 'utf8'));
  }
  const statements = [];
  const db = { prepare(sql) {
    statements.push(sql);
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
  return { DB: db, OWNER_EMAIL: OWNER, CONTACT_EMAIL_VERIFIED: 'true', sqlite, statements };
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
const call = async (env, path, options) => {
  const response = await handleApi(request(path, options), env);
  const value = response.status === 204 ? null : await response.json();
  return { response, value };
};
const create = async (env, data = draft()) => (await call(env, '/api/admin/posts', { method: 'POST', data, auth: true })).value.post;

test('health disables legacy contact while publishing requires a bound database', async () => {
  const env = environment();
  const healthy = await call(env, '/api/health');
  assert.equal(healthy.response.status, 200);
  assert.deepEqual(healthy.value, { ok: true, features: { contact: false, publishing: true } });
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

test('note tags are trimmed, deduplicated case-insensitively, and returned as arrays', async () => {
  const env = environment();
  const saved = await create(env, draft({ tags: [' AI ', 'ai', 'Machine learning', '  ML  '] }));
  assert(Array.isArray(saved.tags));
  assert.deepEqual(saved.tags.map((tag) => tag.toLowerCase()), ['ai', 'machine learning', 'ml']);
  assert(saved.tags.every((tag) => tag === tag.trim()));
  const stored = env.sqlite.prepare('SELECT tags FROM posts WHERE id = ?').get(saved.id);
  assert.deepEqual(JSON.parse(stored.tags), saved.tags);
  assert.deepEqual((await call(env, '/api/admin/posts', { auth: true })).value.posts[0].tags, saved.tags);
  const updated = await call(env, '/api/admin/posts/' + saved.id, { method: 'PUT', auth: true, data: draft({ status: 'published', tags: [' Systems ', 'AI'] }) });
  assert.equal(updated.response.status, 200);
  const expected = updated.value.post.tags;
  assert.deepEqual(expected.map((tag) => tag.toLowerCase()), ['systems', 'ai']);
  assert.deepEqual((await call(env, '/api/posts')).value.posts[0].tags, expected);
  assert.deepEqual((await call(env, '/api/posts/' + saved.slug)).value.post.tags, expected);
});

test('legacy notes without tags receive an empty tag array', async () => {
  const env = environment();
  const saved = await create(env, draft({ status: 'published' }));
  assert.deepEqual(saved.tags, []);
  assert.equal(env.sqlite.prepare('SELECT tags FROM posts WHERE id = ?').get(saved.id).tags, '[]');
  assert.deepEqual((await call(env, '/api/posts')).value.posts[0].tags, []);
  assert.deepEqual((await call(env, '/api/posts/' + saved.slug)).value.post.tags, []);
});

test('tag validation rejects non-arrays, invalid entries, excess tags, and overlong labels', async () => {
  const env = environment();
  const cases = ['AI', {}, null, 42, ['a'.repeat(31)], [42], Array.from({ length: 9 }, (_, index) => 'Tag ' + index)];
  for (const tags of cases) {
    const result = await call(env, '/api/admin/posts', { method: 'POST', auth: true, data: draft({ tags }) });
    assert.equal(result.response.status, 400, JSON.stringify(tags));
  }
  assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 0);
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

test('retired contact endpoint returns410 without reading, forwarding, or storing a body', async () => {
  const env = environment();
  // An old deployment flag must not revive the removed relay.
  assert.equal(env.CONTACT_EMAIL_VERIFIED, 'true');
  const req = new Request(BASE + '/api/contact', {
    method: 'POST', body: '{invalid JSON that must not be read',
    headers: { Origin: PUBLIC, 'Content-Type': 'application/json' }
  });
  const response = await handleApi(req, env);
  assert.equal(response.status, 410);
  assert.deepEqual(await response.json(), { error: 'Please refresh this page to use the contact form, or use the email link below.' });
  assert.equal(req.bodyUsed, false);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), PUBLIC);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(env.statements, []);
  assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM messages').get().n, 0);
  assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM rate_limits').get().n, 0);
  assert.equal(networkCalls.length, 0);
  await req.body.cancel();
});

test('retired contact retains exact origin and method guards', async () => {
  const env = environment();
  for (const origin of [BASE, PUBLIC]) {
    assert.equal((await call(env, '/api/contact', { method: 'POST', origin, data: {} })).response.status, 410);
  }
  for (const origin of [null, 'https://evil.example']) {
    assert.equal((await call(env, '/api/contact', { method: 'POST', origin, data: {} })).response.status, 403);
  }
  const read = await call(env, '/api/contact');
  assert.equal(read.response.status, 405);
  assert.equal(read.response.headers.get('Allow'), 'POST');
  assert.deepEqual(env.statements, []);
});

test('removed inbox routes do not expose or mutate message records', async () => {
  const env = environment();
  assert.equal((await call(env, '/api/admin/messages')).response.status, 403);
  assert.equal((await call(env, '/api/admin/messages', { auth: true })).response.status, 404);
  assert.equal((await call(env, '/api/admin/messages/00000000-0000-4000-8000-000000000000', { method: 'DELETE', auth: true })).response.status, 404);
  assert.equal((await call(env, '/api/messages')).response.status, 404);
  assert.deepEqual(env.statements, []);
});

test('publishing request limits bound streams without trusting content-length', async () => {
  const env = environment();
  const headers = {
    Origin: BASE, 'Content-Type': 'application/json', 'Content-Length': '1',
    'oai-authenticated-user-id': 'site-owner-stable-id', 'oai-authenticated-user-email': OWNER
  };
  const body = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('x'.repeat(128 * 1024 + 1))); controller.close(); } });
  const response = await handleApi(new Request(BASE + '/api/admin/posts', { method: 'POST', body, duplex: 'half', headers }), env);
  assert.equal(response.status, 413);
  const badJSON = new Request(BASE + '/api/admin/posts', { method: 'POST', body: '{', headers });
  assert.equal((await handleApi(badJSON, env)).status, 400);
  assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 0);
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
