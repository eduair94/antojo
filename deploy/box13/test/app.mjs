// Stands in for the site in run.sh: `node app.mjs build` writes what `next build` leaves (the standalone
// server and the static files), and the server answers like the real one, plus /slow. It ignores SIGTERM,
// as Next does while connections are open: the case that took the site down for 90 s on 2026-12-24.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const VERSION = readFileSync(new URL('version.txt', import.meta.url), 'utf8').trim();

if (process.argv[2] === 'build') {
  if (VERSION === 'no-build') throw new Error('this version does not build');
  mkdirSync('.next/standalone/.next', { recursive: true });
  mkdirSync('.next/static', { recursive: true });
  writeFileSync(`.next/static/${VERSION}.js`, `// ${VERSION}`);
  writeFileSync('.next/standalone/commit.txt', process.env.GIT_COMMIT);
  writeFileSync('.next/standalone/version.txt', VERSION);
  cpSync('app.mjs', '.next/standalone/app.mjs');
  writeFileSync('.next/standalone/server.js', "import('./app.mjs')\n");
} else {
  const commit = readFileSync('commit.txt', 'utf8');
  process.on('SIGTERM', () => {});
  createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const say = (status, body) => res.writeHead(status, { 'content-type': 'text/plain' }).end(body);
    if (pathname === '/api/health') return say(200, JSON.stringify({ ok: true, commit }));
    if (pathname === '/setting') return say(200, process.env.CATALOG_API_KEY ?? '');
    if (pathname === '/host') return say(200, `${req.headers.host} ${req.url}`);
    if (pathname.startsWith('/_next/static/')) {
      const file = `.next/static/${pathname.split('/').pop()}`;
      return existsSync(file) ? say(200, readFileSync(file)) : say(404, 'no such file');
    }
    if (pathname === '/slow') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.write('start ');
      return setTimeout(() => res.end('end'), 12_000);
    }
    if (VERSION === 'broken') return say(500, 'broken');
    req.resume().on('end', () => say(200, `home ${VERSION}`));
  }).listen(Number(process.env.PORT), process.env.HOSTNAME);
}
