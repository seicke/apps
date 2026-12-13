// Local server for dist/ under /apps/, like GitHub Pages: byte ranges (PMTiles), index.html, trailing-slash redirect.
// With --watch it rebuilds on every change in the sources and reloads open pages.
// Reachable from the local network too, e.g. to test on an iPhone: it prints the addresses.
// Usage: node scripts/serve.mjs [--root dist] [--port 4322] [--watch site]
import { spawnSync } from 'node:child_process';
import { createReadStream, readFileSync, statSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const root = opt('--root', 'dist');
const port = Number(opt('--port', '4322'));
const watchDir = opt('--watch');
const BASE = '/apps/';
const RELOAD = `${BASE}__reload`;
const reloadScript = `<script>new EventSource('${RELOAD}').onmessage = () => location.reload();</script>`;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.geojson': 'application/geo+json', '.png': 'image/png', '.pbf': 'application/x-protobuf',
  '.pmtiles': 'application/octet-stream', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

const stat = (p) => { try { return statSync(p); } catch { return undefined; } };

// Open pages listening for "rebuilt" (Server-Sent Events)
const clients = new Set();
if (watchDir) {
  const build = fileURLToPath(new URL('build.mjs', import.meta.url));
  let timer;
  // Several file events arrive per save: rebuild once they have settled
  watch(watchDir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const res = spawnSync(process.execPath, [build, '--src', watchDir, '--out', root], { stdio: ['ignore', 'ignore', 'inherit'] });
      if (res.status !== 0) return console.error('build failed, keeping the last build');
      console.log(`rebuilt ${new Date().toLocaleTimeString('de-DE')}`);
      for (const res of clients) res.write('data: reload\n\n');
    }, 150);
  });
}

createServer((req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return res.writeHead(400).end('bad request'); }
  if (path === '/apps') return res.writeHead(301, { Location: BASE }).end();
  if (watchDir && path === RELOAD) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(': connected\n\n');
    clients.add(res);
    return req.on('close', () => clients.delete(res));
  }
  if (!path.startsWith(BASE)) return res.writeHead(404).end('not found');
  let file = join(root, normalize(path.slice(BASE.length)).replace(/^(\.\.[/\\])+/, ''));
  let st = stat(file);
  if (st?.isDirectory()) {
    if (!path.endsWith('/')) return res.writeHead(301, { Location: `${path}/` }).end();
    file = join(file, 'index.html');
    st = stat(file);
  }
  if (!st?.isFile()) return res.writeHead(404).end('not found');

  const headers = { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  if (watchDir && extname(file) === '.html') {
    const html = readFileSync(file, 'utf8').replace('</body>', `${reloadScript}</body>`);
    return res.writeHead(200, { ...headers, 'Content-Length': Buffer.byteLength(html) }).end(html);
  }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (range) {
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : st.size - 1, st.size - 1);
    if (start > end) return res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end();
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': st.size });
  createReadStream(file).pipe(res);
}).listen(port, () => {
  const lan = Object.values(networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => `http://${a.address}:${port}${BASE}`);
  console.log([`http://localhost:${port}${BASE}${watchDir ? ` (watching ${watchDir}/)` : ''}`, ...lan.map((u) => `${u} (local network)`)].join('\n'));
});
