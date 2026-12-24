// Stands in for the site in run.sh: `node app.mjs build` writes what `next build` leaves (the standalone
// server and the static files), and the server answers like the real one, plus /slow. Asked to stop, it waits
// for the open requests, as Next does: longer than systemd gives it, so only a drained slot cuts nobody.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const say = (status, body) => res.writeHead(status, { 'content-type': 'text/plain' }).end(body);
    if (pathname === '/api/health') return say(200, JSON.stringify({ ok: true, commit }));
    if (pathname === '/setting') return say(200, process.env.CATALOG_API_KEY ?? '');
    if (pathname === '/host') return say(200, `${req.headers.host} ${req.url}`);
    if (pathname === `/_next/static/${VERSION}.js`) return say(200, `// ${VERSION}`);
    if (pathname.startsWith('/_next/static/')) return say(404, 'no such file');
    if (pathname === '/slow') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.write('start ');
      return setTimeout(() => res.end('end'), 30_000);
    }
    if (VERSION.startsWith('broken')) return say(500, 'broken');
    req.resume().on('end', () => say(200, `home ${VERSION}`));
  }).listen(Number(process.env.PORT), process.env.HOSTNAME);
  process.on('SIGTERM', () => server.close(() => process.exit(143)));
}
