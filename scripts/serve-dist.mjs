// Serves the built app the way GitHub Pages will: under a sub-path, with a PR preview beneath it.
//   /allotment-planner/                      → dist/
//   /allotment-planner/pr-preview/pr-0/      → dist-preview/ (when it has been built)
// For tests and local checks only. Package H1 ships the real self-hosting server.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const base = '/allotment-planner/';
const mounts = [
  [`${base}pr-preview/pr-0/`, 'dist-preview'],
  [base, 'dist'],
];
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

const server = createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  const mount = mounts.find(([prefix]) => pathname.startsWith(prefix));
  if (!mount) {
    res.writeHead(pathname === '/' ? 302 : 404, pathname === '/' ? { location: base } : {});
    res.end();
    return;
  }
  const [prefix, dir] = mount;
  let file = normalize(join(dir, decodeURIComponent(pathname.slice(prefix.length))));
  if (file !== dir && !file.startsWith(dir + sep)) {
    res.writeHead(403).end();
    return;
  }
  try {
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    statSync(file);
  } catch {
    res.writeHead(404).end('Not found');
    return;
  }
  res.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  createReadStream(file).pipe(res);
});

const port = Number(process.env.PORT ?? 4173);
server.listen(port, () => console.log(`http://localhost:${port}${base}`));
