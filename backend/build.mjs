/* Build a dependency-free Sites Worker from the same GitHub Pages source. */
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = resolve(new URL('..', import.meta.url).pathname);
const output = resolve(process.argv[2] || join(root, 'backend-dist/server/index.js'));
const commit = process.argv[3] || execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full GitHub source commit is required.');
const texts = {};
const assets = {};
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
async function collect(directory) {
  for (const item of await readdir(join(root, directory), { withFileTypes: true })) {
    const name = join(directory, item.name);
    if (item.isDirectory()) await collect(name);
    else {
      const key = '/' + name.replaceAll('\\', '/');
      const extension = extname(name).toLowerCase();
      const type = types[extension] || 'application/octet-stream';
      if (['.html', '.css', '.js', '.json', '.txt', '.md'].includes(extension)) {
        texts[key] = { body: await readFile(join(root, name), 'utf8'), type };
      } else assets[key] = { source: name.replaceAll('\\', '/'), type };
    }
  }
}
await collect('assets');
await collect('writing');
await collect('admin');
await collect('contact');
for (const name of ['index.html', 'DataMiningProject.html', 'robots.txt']) {
  texts['/' + name] = { body: await readFile(join(root, name), 'utf8'), type: types[extname(name)] };
}
let api = await readFile(join(root, 'backend/worker.mjs'), 'utf8');
if ((api.match(/export default/g) || []).length !== 1) throw new Error('Backend must export one default Worker.');
api = api.replace('export default', 'const backendWorker =');
const entry = `${api}
const STATIC_TEXT = ${JSON.stringify(texts)};
const STATIC_ASSETS = ${JSON.stringify(assets)};
const SOURCE_COMMIT = ${JSON.stringify(commit)};
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    let path;
    try { path = decodeURIComponent(url.pathname); } catch (_) { return new Response('Not found', {status:404}); }
    if (path.startsWith('/api/')) return backendWorker.fetch(request, env, ctx);
    if (path.startsWith('/notes/')) return await renderNote(request, env) || new Response('Not found', {status:404});
    if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed', {status:405,headers:{Allow:'GET, HEAD'}});
    if (path === '/admin') return Response.redirect(url.origin + '/admin/', 308);
    if (path.endsWith('/')) path += 'index.html';
    const text = STATIC_TEXT[path];
    if (text) return new Response(request.method === 'HEAD' ? null : text.body, {headers:{'Content-Type':text.type,'Cache-Control':path.startsWith('/admin/')?'no-store':'public, max-age=60','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}});
    const asset = STATIC_ASSETS[path];
    if (!asset) return new Response('Not found', {status:404});
    const upstream = 'https://raw.githubusercontent.com/viren-velacheri/viren-velacheri.github.io/' + SOURCE_COMMIT + '/' + asset.source.split('/').map(encodeURIComponent).join('/');
    try {
      const response = await fetch(upstream, {method:request.method,cf:{cacheTtl:900,cacheEverything:true}});
      if (!response.ok) return new Response('Asset unavailable', {status:502});
      return new Response(response.body, {headers:{'Content-Type':asset.type,'Cache-Control':'public, max-age=900','X-Content-Type-Options':'nosniff'}});
    } catch (_) { return new Response('Asset unavailable', {status:502}); }
  }
};
`;
await mkdir(resolve(output, '..'), { recursive: true });
await writeFile(output, entry);
console.log(JSON.stringify({ output, source_commit: commit, inline_files: Object.keys(texts).length, binary_assets: Object.keys(assets).length, worker_bytes: Buffer.byteLength(entry) }));
