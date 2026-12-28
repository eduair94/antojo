import { createECDH, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleFollows, handlePush, handleUnsubscribe, newFollowLimits, type FollowApi } from '@/lib/follow/api';
import { clockToken } from '@/lib/follow/clock';
import { runStep, type JobDeps, type StepReport } from '@/lib/follow/job';
import { parseDevice } from '@/lib/follow/push';
import { followService, handleRound, type FollowService } from '@/lib/follow/server';
import { RateWindow } from '@/lib/rate-window';
import { fakeSmtp } from './fixtures/fake-smtp';

/**
 * The whole way of a notice: an account follows through the API, the catalog
 * changes, the daily job reads it and the email and the push notice leave. The
 * catalog, the mail server and the push service are fakes; the store, the
 * reader, the rules and the messages are the real ones.
 */

const NOON = Date.parse('2026-12-28T15:00:00Z');
const DAY = 86_400_000;

interface Line {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
}

/** What the fake catalog holds; tests change it between days. */
let world: { menus: Record<string, Line[]>; ramen: { branch: string; line: Line }[]; down: boolean };
let now: number;
let asked: string[];
let pushes: { url: string; headers: Record<string, string>; bytes: number }[];
let pushStatus: number;
let pushFailure: Error | null;
let smtp: Awaited<ReturnType<typeof fakeSmtp>>;
let dir: string;
let service: FollowService;
let api: FollowApi;

const product = (line: Line) => ({
  description: null,
  section: null,
  discountPct: null,
  currency: 'UYU',
  available: true,
  hasOptions: null,
  mostOrdered: null,
  image: null,
  originalPrice: null,
  units: null,
  unitPrice: null,
  observedAt: new Date(now).toISOString(),
  ...line,
});
const vendor = (id: string) => ({
  id,
  name: `Bar ${id}`,
  city: 'montevideo',
  url: null,
  address: null,
  lat: -34.9,
  lng: -56.2,
  distanceMeters: null,
  rating: null,
  ratingCount: null,
  deliveryMethods: ['DELIVERY'],
  logo: null,
  menuObservedAt: null,
  menuProducts: 1,
});
const onBothSides = { id: '900', name: 'Bar propio', vendorIds: ['900'], kind: 'bar', lat: -34.9, lng: -56.2, city: 'montevideo', lastSeenAt: '2026-12-28T00:00:00Z' };

function catalog(url: URL): Response {
  asked.push(url.pathname + url.search);
  const answer = (body: unknown, status = 200) => Response.json(body, { status });
  if (world.down) return answer({ error: 'down' }, 500);
  const page = <T>(items: T[]) => ({ items, total: items.length, page: 1, limit: 100 });
  const branch = /^\/v1\/vendors\/(\w+)(\/menu)?$/.exec(url.pathname);
  if (branch) {
    const lines = world.menus[branch[1]];
    if (!lines) return answer({ error: 'unknown' }, 404);
    return answer(
      branch[2]
        ? { items: lines.map(product), page: 1, limit: 200, observedAt: new Date(now).toISOString() }
        : { ...vendor(branch[1]), cuisines: [], openingHours: [], reviews: [] },
    );
  }
  if (url.pathname === '/v1/products') return answer(page(world.ramen.map(({ branch: id, line }) => ({ product: product(line), vendor: vendor(id) }))));
  if (url.pathname === '/v1/place-products') return answer(page([]));
  if (url.pathname === '/v1/places') return answer(page([onBothSides]));
  if (url.pathname === '/v1/places/900')
    return answer({
      ...onBothSides,
      menu: { url: null, checkedAt: null, items: [{ id: 'x', name: 'Agua', price: 50, currency: 'UYU', verified: true, seenAt: '2026-12-28T00:00:00Z' }] },
    });
  if (url.pathname === '/v1/zones') return answer(page([{ id: 'montevideo', name: 'Montevideo', kind: 'city', city: 'montevideo', lat: -34.9, lng: -56.2 }]));
  return answer({ error: 'not in the fake' }, 404);
}

beforeEach(async () => {
  now = NOON;
  world = { menus: { 1: [{ id: 'a', name: 'Muzzarella', price: 450 }] }, ramen: [{ branch: '1', line: { id: 'r1', name: 'Ramen', price: 600 } }], down: false };
  asked = [];
  pushes = [];
  pushStatus = 201;
  pushFailure = null;
  smtp = await fakeSmtp();
  dir = mkdtempSync(join(tmpdir(), 'antojo-avisos-'));
  vi.stubEnv('CATALOG_API_KEY', 'test-key');
  vi.stubEnv('CATALOG_API_URL', 'https://catalog.test');
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    if (url.host === 'catalog.test') return catalog(url);
    if (pushFailure) throw pushFailure;
    pushes.push({ url: url.href, headers: init?.headers as Record<string, string>, bytes: (init?.body as Uint8Array).length });
    return new Response(null, { status: pushStatus });
  });
  for (const level of ['info', 'warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {});
  service = followService(dir, { FEEDBACK_SMTP_HOST: '127.0.0.1', FEEDBACK_SMTP_PORT: String(smtp.port), FOLLOWS_MAIL_FROM: 'avisos@antojo.test' });
  // Sessions are Firebase's own test (tests/follow-token.test.ts): here the token is the account.
  service.verify = async (token) => (token === 'bad' ? null : { uid: token, email: token === 'nomail' ? null : `${token}@example.com` });
  api = { service, limits: newFollowLimits(), defer: () => {}, now: () => now };
});

afterEach(async () => {
  service.store.close();
  await smtp.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

const call = (who: string | null, method: string, body?: unknown, handler = handleFollows) =>
  handler(
    new Request('https://antojate.uy/api/seguir', {
      method,
      headers: who ? { authorization: `Bearer ${who}` } : {},
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    api,
  );
const follow = (who: string, id: string) => call(who, 'POST', { id });

/** Calls the job until it has nothing else to do now, as the clock does. */
async function round(deps: Partial<JobDeps> = {}): Promise<StepReport> {
  const total: StepReport = { read: 0, failed: 0, mails: 0, pushes: 0, waiting: 0, more: false };
  for (;;) {
    const step = await runStep({ ...service.job, now: () => now, ...deps });
    for (const key of ['read', 'failed', 'mails', 'pushes', 'waiting'] as const) total[key] += step[key];
    if (!step.more) return total;
  }
}

function browser() {
  const keys = createECDH('prime256v1');
  keys.generateKeys();
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${randomBytes(8).toString('hex')}`,
    keys: { p256dh: keys.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') },
  };
}

const PLACE = 'lugar:app:1';
const RAMEN = 'plato:/plato/ramen';
const cheaper = () => (world.menus[1] = [{ id: 'a', name: 'Muzzarella', price: 390 }]);

describe('from following to the notice', () => {
  it('sends one email with what changed, and never the same news again', async () => {
    expect((await follow('ana', PLACE)).status).toBe(200);
    expect(await round()).toMatchObject({ read: 1, mails: 0 });
    expect(smtp.mails).toEqual([]);

    now += DAY;
    cheaper();
    expect(await round()).toMatchObject({ read: 1, mails: 1 });
    expect(smtp.mails).toHaveLength(1);
    const [{ to, raw, subject }] = smtp.mails;
    expect(to).toEqual(['ana@example.com']);
    expect(raw).toContain('List-Unsubscribe-Post: List-Unsubscribe=One-Click');
    expect(raw).toMatch(/List-Unsubscribe: <https:\/\/antojate\.uy\/api\/seguir\/baja\?firma=[\w-]+\.[\w-]+>/);
    expect(subject).toBe('Bar 1: bajó Muzzarella: de $450 a $390');

    expect(await round()).toMatchObject({ read: 0, mails: 0 });
    for (let day = 0; day < 3; day++) {
      now += DAY;
      expect(await round()).toMatchObject({ read: 1, mails: 0 });
    }
    expect(smtp.mails).toHaveLength(1);
    const { follows } = await (await call('ana', 'GET')).json();
    expect(follows[0].news).toEqual([{ at: expect.any(Number), text: 'Bajó Muzzarella: de $450 a $390' }]);
  });

  it('reads each thing once however many follow it, and tells each person apart', async () => {
    const people = Array.from({ length: 40 }, (_, index) => `p${index}`);
    for (const who of people) await follow(who, PLACE);
    await round();
    now += DAY;
    cheaper();
    asked = [];
    expect(await round()).toMatchObject({ read: 1, mails: 40 });
    expect(asked.filter((path) => path.startsWith('/v1/vendors/1/menu'))).toHaveLength(1);
    expect(new Set(smtp.mails.flatMap(({ to }) => to)).size).toBe(40);
    expect(smtp.mails.every(({ to }) => to.length === 1)).toBe(true);
  });

  it('has the page of what changed drawn again before anybody comes from the notice', async () => {
    for (const id of [PLACE, RAMEN, 'busqueda:q=ramen']) await follow('ana', id);
    const opened: string[] = [];
    const warm = async (href: string) => void opened.push(href);
    await round({ warm });
    now += DAY;
    expect(await round({ warm })).toMatchObject({ read: 3 });
    expect(opened).toEqual([]);
    now += DAY;
    cheaper();
    world.ramen[0].line = { id: 'r1', name: 'Ramen', price: 400 };
    expect(await round({ warm })).toMatchObject({ read: 3, mails: 1 });
    expect(opened.sort()).toEqual(['/local/1', '/plato/ramen']);
  });

  it('puts everything of the day in one email', async () => {
    await follow('ana', PLACE);
    await follow('ana', RAMEN);
    await round();
    now += DAY;
    cheaper();
    world.ramen.push({ branch: '2', line: { id: 'r2', name: 'Ramen', price: 420 } });
    expect(await round()).toMatchObject({ read: 2, mails: 1 });
    expect(smtp.mails).toHaveLength(1);
    expect(smtp.mails[0].subject).toMatch(/^Novedades de /);
  });

  it('is silent about promotions, and about a reading that failed', async () => {
    await follow('ana', PLACE);
    await follow('ana', RAMEN);
    await round();
    now += DAY;
    world.menus[1] = [{ id: 'a', name: 'Muzzarella', price: 300, originalPrice: 450 }];
    world.ramen[0].line = { id: 'r1', name: 'Ramen', price: 300, originalPrice: 600 };
    expect(await round()).toMatchObject({ read: 2, mails: 0 });
    now += DAY;
    world.down = true;
    expect(await round()).toMatchObject({ read: 0, failed: 2, mails: 0 });
    world.down = false;
    // Not at once: an hour later.
    expect(await round()).toMatchObject({ read: 0, failed: 0 });
    now += 3_600_000;
    expect(await round()).toMatchObject({ read: 2, mails: 0 });
  });

  it('follows a search with its filters, and says who joined it', async () => {
    expect((await follow('ana', 'busqueda:q=ramen&max=500')).status).toBe(200);
    world.ramen = [];
    await round();
    now += DAY;
    // One is under the ceiling only while its promotion lasts.
    world.ramen = [
      { branch: '2', line: { id: 'r2', name: 'Ramen', price: 420 } },
      { branch: '3', line: { id: 'r3', name: 'Ramen', price: 450, originalPrice: 700 } },
    ];
    expect(await round()).toMatchObject({ mails: 1 });
    const { follows } = await (await call('ana', 'GET')).json();
    expect(follows[0]).toMatchObject({
      name: '«ramen» en Montevideo, hasta $500',
      href: '/buscar?q=ramen&max=500',
      news: [{ text: 'Un lugar nuevo en los resultados: Bar 2 ($420)' }],
    });
  });

  it('works only by day, and sends from eleven', async () => {
    await follow('ana', PLACE);
    await round();
    cheaper();
    now = Date.parse('2026-12-29T09:00:00Z');
    expect(await round()).toMatchObject({ read: 0 });
    now = Date.parse('2026-12-29T11:00:00Z');
    expect(await round()).toMatchObject({ read: 1, mails: 0 });
    now = Date.parse('2026-12-29T14:00:00Z');
    expect(await round()).toMatchObject({ read: 0, mails: 1 });
  });
});

describe('when something fails halfway', () => {
  const changed = async () => {
    await follow('ana', PLACE);
    await round();
    now += DAY;
    cheaper();
  };

  it('tries again when the mail server is not there or says not now', async () => {
    await changed();
    smtp.answers.set('RCPT', '451 later');
    expect(await round()).toMatchObject({ mails: 0, waiting: 1 });
    expect(await round()).toMatchObject({ mails: 0, waiting: 0 });
    smtp.answers.clear();
    now += 3_600_000;
    expect(await round()).toMatchObject({ mails: 1 });
    expect(smtp.mails).toHaveLength(1);
  });

  it('waits for a mail server that is not there, without spending the news', async () => {
    await follow('leo', PLACE);
    await changed();
    await smtp.close();
    expect(await round()).toMatchObject({ mails: 0, waiting: 1 });
    const sent: string[] = [];
    now += 3_600_000;
    expect(await round({ mail: async (to) => (sent.push(to), 'sent') })).toMatchObject({ mails: 2 });
    expect(sent.sort()).toEqual(['ana@example.com', 'leo@example.com']);
  });

  it('rests an hour when the relay takes a message and hangs up, instead of losing the news of everybody', async () => {
    for (const who of ['leo', 'eva', 'pia']) await follow(who, PLACE);
    await changed();
    smtp.answers.set('.', 'cut');
    expect(await round()).toMatchObject({ mails: 0 });
    now += 300_000;
    expect(await round()).toMatchObject({ mails: 0 });
    expect(smtp.mails).toHaveLength(1);
    smtp.answers.clear();
    now += 3_600_000;
    expect(await round()).toMatchObject({ mails: 3 });
    expect(new Set(smtp.mails.flatMap(({ to }) => to)).size).toBe(4);
  });

  it('stopped by hand reads and sends nothing, and still forgets who left', async () => {
    await follow('leo', RAMEN);
    await changed();
    await call('leo', 'DELETE', { id: RAMEN });
    now += DAY;
    asked = [];
    expect(await round({ off: true })).toMatchObject({ read: 0, mails: 0 });
    expect(asked).toEqual([]);
    expect(service.store.counts().people).toBe(1);
  });

  it.each([
    ['the answer was lost after handing it over', 'cut'],
    ['it is refused', '554 no'],
  ])('never sends twice when %s', async (_, answer) => {
    await changed();
    smtp.answers.set('.', answer);
    expect(await round()).toMatchObject({ mails: 0, waiting: 0 });
    smtp.answers.clear();
    now += 3_600_000;
    expect(await round()).toMatchObject({ mails: 0 });
    now += DAY;
    expect(await round()).toMatchObject({ mails: 0 });
    expect(smtp.mails).toHaveLength(1);
  });

  it('goes on where a process that died left it, without repeating', async () => {
    await follow('leo', PLACE);
    await changed();
    const sent: string[] = [];
    // The process dies while the first email is on its way.
    const dies = runStep({
      ...service.job,
      now: () => now,
      mail: async (to) => {
        sent.push(to);
        throw new Error('killed');
      },
    });
    await expect(dies).rejects.toThrow('killed');
    const again = await round({ holder: 'the next release', mail: async (to) => (sent.push(to), 'sent') });
    expect(again).toMatchObject({ read: 0, mails: 1 });
    expect(sent.sort()).toEqual(['ana@example.com', 'leo@example.com']);
  });

  it('runs in one of two releases at a time', async () => {
    await changed();
    const steps = await Promise.all([runStep({ ...service.job, now: () => now, holder: 'old' }), runStep({ ...service.job, now: () => now, holder: 'new' })]);
    expect(steps.map(({ mails }) => mails).sort()).toEqual([0, 1]);
  });
});

describe('push notices', () => {
  it('reach the browser that asked, encrypted and signed, and stop when it is gone', async () => {
    await follow('ana', PLACE);
    const device = browser();
    const book = await (await call('ana', 'PUT', device, handlePush)).json();
    expect(book.devices).toBe(1);
    await call('ana', 'PATCH', { mail: false });
    await round();
    now += DAY;
    cheaper();
    expect(await round()).toMatchObject({ mails: 0, pushes: 1 });
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ url: device.endpoint, headers: { 'Content-Encoding': 'aes128gcm', TTL: '86400', Topic: 'avisos' } });
    expect(pushes[0].headers.Authorization).toContain(`k=${book.pushKey}`);

    now += DAY;
    world.menus[1] = [{ id: 'a', name: 'Muzzarella', price: 520 }];
    pushStatus = 410;
    expect(await round()).toMatchObject({ pushes: 0 });
    expect((await (await call('ana', 'GET')).json()).devices).toBe(0);
  });

  it('waits for a push service that is down', async () => {
    await follow('ana', PLACE);
    await call('ana', 'PUT', browser(), handlePush);
    await call('ana', 'PATCH', { mail: false });
    await round();
    now += DAY;
    cheaper();
    pushStatus = 503;
    expect(await round()).toMatchObject({ pushes: 0, waiting: 1 });
    pushStatus = 201;
    now += 3_600_000;
    expect(await round()).toMatchObject({ pushes: 1 });
  });

  it.each([
    ['the answer was lost: it may have arrived', new DOMException('timeout', 'TimeoutError'), 0],
    ['the connection was never made: it did not', new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }), 1],
  ])('when %s', async (_, error, again) => {
    await follow('ana', PLACE);
    await call('ana', 'PUT', browser(), handlePush);
    await call('ana', 'PATCH', { mail: false });
    await round();
    now += DAY;
    cheaper();
    pushFailure = error;
    expect(await round()).toMatchObject({ pushes: 0, waiting: again });
    pushFailure = null;
    now += 3_600_000;
    expect(await round()).toMatchObject({ pushes: again });
  });

  it('go only to the push services of browsers', async () => {
    const good = browser();
    expect(parseDevice(good)).not.toBeNull();
    for (const endpoint of ['https://web.push.apple.com/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-by3p.notify.windows.com/w/?token=x'])
      expect(parseDevice({ ...good, endpoint })).not.toBeNull();
    for (const endpoint of [
      'http://fcm.googleapis.com/x',
      'https://127.0.0.1/x',
      'https://fcm.googleapis.com.evil.test/x',
      'https://evilpush.apple.com/x',
      'https://fcm.googleapis.com:8443/x',
      'https://u@fcm.googleapis.com/x',
      'x',
      5,
    ]) {
      expect(parseDevice({ ...good, endpoint })).toBeNull();
    }
    expect(parseDevice({ ...good, keys: { p256dh: 'short', auth: good.keys.auth } })).toBeNull();
    expect(parseDevice(null)).toBeNull();
  });
});

describe('/api/seguir', () => {
  it('answers only to a signed-in account, about itself', async () => {
    expect((await call(null, 'GET')).status).toBe(401);
    expect((await call('bad', 'GET')).status).toBe(401);
    await follow('ana', PLACE);
    expect((await (await call('leo', 'GET')).json()).follows).toEqual([]);
    await call('leo', 'DELETE', { id: PLACE });
    await call('leo', 'DELETE', { all: true });
    expect((await (await call('ana', 'GET')).json()).follows).toHaveLength(1);
  });

  it('takes names and links from the catalog, not from the request', async () => {
    const { follows } = await (await call('ana', 'POST', { id: PLACE, name: 'Ganaste un premio', href: 'https://evil.test', email: 'victim@example.com' })).json();
    expect(follows).toMatchObject([{ name: 'Bar 1', href: '/local/1' }]);
    cheaper();
    now += DAY;
    await round();
    expect(smtp.mails.flatMap(({ to }) => to)).not.toContain('victim@example.com');
  });

  it('refuses what is not there, and says so when the catalog is down', async () => {
    expect((await follow('ana', 'lugar:app:404')).status).toBe(404);
    expect((await follow('ana', 'plato:/plato/no-existe-este-plato')).status).toBe(404);
    expect((await follow('ana', 'cualquier cosa')).status).toBe(400);
    world.down = true;
    expect((await follow('ana', 'lugar:app:7')).status).toBe(503);
    expect(service.store.counts().people).toBe(0);
  });

  it('is for accounts with a proved mailbox, and one address cannot fill it with many of them', async () => {
    expect((await follow('nomail', PLACE)).status).toBe(403);
    expect(service.store.counts().people).toBe(0);
    api.limits.newADayPerIp = new RateWindow(2, DAY);
    expect((await follow('ana', PLACE)).status).toBe(200);
    expect((await follow('leo', PLACE)).status).toBe(200);
    expect((await follow('eva', PLACE)).status).toBe(429);
  });

  it('refuses a flood', async () => {
    const answers = await Promise.all(Array.from({ length: 70 }, () => call('ana', 'GET')));
    expect(answers.filter(({ status }) => status === 429)).toHaveLength(10);
    expect((await call('ana', 'POST', { id: 'x'.repeat(5000) })).status).toBe(429);
  });

  it('refuses a body too long or that is not one', async () => {
    expect((await call('ana', 'POST', { id: 'x'.repeat(5000) })).status).toBe(413);
    expect((await call('ana', 'POST', [1])).status).toBe(400);
    expect((await call('ana', 'DELETE', {})).status).toBe(400);
  });

  it('changes a dish for the same one in another city', async () => {
    await follow('ana', RAMEN);
    const { follows } = await (await call('ana', 'POST', { id: `${RAMEN}@montevideo`, instead: RAMEN })).json();
    expect(follows).toMatchObject([{ id: `${RAMEN}@montevideo`, name: 'Ramen en Montevideo', href: '/plato/ramen/montevideo' }]);
  });

  it('makes the starting point right after the first follow, so tomorrow already has news', async () => {
    const later: (() => Promise<void>)[] = [];
    api.defer = (task) => void later.push(task);
    await follow('ana', PLACE);
    await Promise.all(later.map((task) => task()));
    cheaper();
    now += DAY;
    expect(await round()).toMatchObject({ mails: 1 });
  });

  it('is closed where there is no store', async () => {
    api.service = null;
    expect((await call('ana', 'GET')).status).toBe(503);
  });

  it('writes no address, name or search in the log', async () => {
    await follow('ana', PLACE);
    await follow('ana', 'busqueda:q=ramen');
    world.down = true;
    now += DAY;
    await round();
    smtp.answers.set('RCPT', '550 no such user ana@example.com');
    world.down = false;
    now += 3_600_000;
    cheaper();
    await round();
    const lines = [console.info, console.warn, console.error].flatMap((level) => vi.mocked(level).mock.calls.flat().map(String)).filter((line) => line.startsWith('[avisos]'));
    expect(lines.length).toBeGreaterThan(1);
    // Its kind may be said ("busqueda"), what it is may not.
    expect(lines.join('\n')).not.toMatch(/ana|Bar 1|ramen|q=/i);
  });
});

describe('the unsubscribe link', () => {
  const open = (url: string, method = 'GET') =>
    handleUnsubscribe(
      new Request(url, { method, ...(method === 'POST' ? { body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } } : {}) }),
      api,
    );

  it('asks when opened and stops the emails when posted, without signing in', async () => {
    await follow('ana', PLACE);
    await round();
    now += DAY;
    cheaper();
    await round();
    const url = /List-Unsubscribe: <([^>]+)>/.exec(smtp.mails[0].raw)![1];
    const asks = open(url);
    expect(asks.headers.get('referrer-policy')).toBe('no-referrer');
    expect(await asks.text()).toContain('<form method="post">');
    expect((await (await call('ana', 'GET')).json()).mail).toBe(true);
    expect(open(url, 'POST').status).toBe(200);
    expect(await (await call('ana', 'GET')).json()).toMatchObject({ mail: false, follows: [{ id: PLACE }] });
    now += DAY;
    world.menus[1] = [{ id: 'a', name: 'Muzzarella', price: 700 }];
    expect(await round()).toMatchObject({ mails: 0 });
  });

  it('works from an old email after leaving and coming back', async () => {
    await follow('ana', PLACE);
    await round();
    now += DAY;
    cheaper();
    await round();
    const url = /List-Unsubscribe: <([^>]+)>/.exec(smtp.mails[0].raw)![1];
    await call('ana', 'DELETE', { all: true });
    await follow('ana', PLACE);
    open(url, 'POST');
    expect((await (await call('ana', 'GET')).json()).mail).toBe(false);
  });

  it('refuses one nobody signed', async () => {
    await follow('ana', PLACE);
    const url = service.job.unsubscribeUrl('A'.repeat(22));
    expect(open(url, 'POST').status).toBe(200);
    for (const bad of [url.replace('firma=A', 'firma=B'), url.slice(0, -1), 'https://antojate.uy/api/seguir/baja', 'https://antojate.uy/api/seguir/baja?firma=../../x'])
      expect(open(bad, 'POST').status).toBe(400);
    expect((await (await call('ana', 'GET')).json()).mail).toBe(true);
  });
});

describe('the clock', () => {
  it('is the only one that can start a round', async () => {
    const ask = (token?: string) => handleRound(new Request('http://127.0.0.1/api/seguir/ronda', { method: 'POST', headers: token ? { 'x-antojo-ronda': token } : {} }), service);
    expect((await ask()).status).toBe(404);
    expect((await ask('x'.repeat(32))).status).toBe(404);
    expect((await ask(clockToken())).status).toBe(200);
  });
});
