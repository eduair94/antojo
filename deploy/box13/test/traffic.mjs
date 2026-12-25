// Visits the entrance without a pause until SIGTERM, then prints how many requests were answered and every
// one that failed (exit 1 if any did). Connections are kept open when the server allows it, as cloudflared does.
import { Agent, request } from 'node:http';

const agent = new Agent({ keepAlive: true });
const failures = [];
const commits = new Set();
let answered = 0;
let running = true;

function visit({ path, method = 'GET', body, expect }) {
  return new Promise((done) => {
    const started = new Date().toISOString();
    const end = (error) => {
      if (error) failures.push(`${started} ${method} ${path}: ${error}`);
      else answered += 1;
      done();
    };
    const req = request({ host: '127.0.0.1', port: 3424, path, method, agent }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('error', (error) => end(error.message));
      res.on('end', () => {
        if (path === '/api/health') commits.add(text);
        end(res.statusCode === 200 && expect.test(text) ? null : `${res.statusCode} ${text.slice(0, 80)}`);
      });
    });
    req.on('error', (error) => end(error.message));
    req.end(body);
  });
}

const VISITS = [
  { path: '/', expect: /^home / },
  { path: '/api/health', expect: /"ok":true/ },
  { path: '/', method: 'POST', body: 'x'.repeat(2000), expect: /^home / },
];
const SLOW = { path: '/slow', expect: /^start end$/ };

process.on('SIGTERM', () => (running = false));
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
await Promise.all([
  ...Array.from({ length: 12 }, async (_, i) => {
    while (running) {
      await visit(VISITS[i % VISITS.length]);
      await pause(5);
    }
  }),
  // Spread over the 30 s each one takes, so some have always just begun when the release changes.
  ...Array.from({ length: 12 }, async (_, i) => {
    await pause(i * 2500);
    while (running) await visit(SLOW);
  }),
]);
agent.destroy();
console.log(`${answered} answered, ${failures.length} failed, ${commits.size} releases seen`);
failures.slice(0, 20).forEach((line) => console.log(line));
process.exitCode = failures.length ? 1 : 0;
