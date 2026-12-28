import { describe, expect, it, vi } from 'vitest';
import { adminsFromEnv, emailHash, isAdmin } from '@/lib/admin/access';
import { handleAdminReport } from '@/lib/admin/api';
import type { AdminReport, WatchReport } from '@/lib/admin/report';
import { ago, departmentRows, gained, health, kindRows, share, SOURCE_NAMES, sourceRows } from '@/lib/admin/view';
import { decide, parseMemory, watchdogStep, type WatchdogDeps, type WatchdogMemory } from '@/lib/admin/watchdog';
import { RateWindow } from '@/lib/rate-window';

vi.mock('server-only', () => ({}));

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = Date.parse('2026-12-28T18:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const OWNER = 'duena@example.com';

describe('who may open the panel', () => {
  const admins = adminsFromEnv({ ADMIN_EMAIL_SHA256: ` ${emailHash(OWNER)} ,not-a-hash,` });

  it('knows an address by its hash, whatever its case', () => {
    expect(admins.size).toBe(1);
    expect(isAdmin('Duena@Example.com ', admins)).toBe(true);
    expect(isAdmin('otra@example.com', admins)).toBe(false);
  });

  it('lets nobody in without a proved address or without the setting', () => {
    expect(isAdmin(null, admins)).toBe(false);
    expect(adminsFromEnv({}).size).toBe(0);
    expect(isAdmin('', adminsFromEnv({}))).toBe(false);
  });
});

describe('GET /api/admin/progreso', () => {
  const report = { progress: { totals: { open: 1 } }, harvest: null } as unknown as AdminReport;
  const setup = (over: Partial<Parameters<typeof handleAdminReport>[1]> = {}) => {
    const read = vi.fn(async () => report);
    const verify = vi.fn(async (token: string) =>
      token === 'owner' ? { uid: 'a', email: OWNER } : token === 'unproved' ? { uid: 'b', email: null } : token === 'other' ? { uid: 'c', email: 'otra@example.com' } : null,
    );
    const api = { verify, admins: new Set([emailHash(OWNER)]), limit: new RateWindow(60, MIN), read, now: () => NOW, ...over };
    const get = (token?: string) => handleAdminReport(new Request('https://antojate.uy/api/admin/progreso', { headers: token ? { authorization: `Bearer ${token}` } : {} }), api);
    return { get, read };
  };

  it('gives the numbers to the owner, and nobody keeps a copy', async () => {
    const { get } = setup();
    const answer = await get('owner');
    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.json()).toEqual(report);
  });

  it.each([
    [undefined, 401],
    ['forged', 401],
    ['other', 403],
    ['unproved', 403],
  ])('refuses the session %s with %i and reads nothing', async (token, status) => {
    const { get, read } = setup();
    expect((await get(token)).status).toBe(status);
    expect(read).not.toHaveBeenCalled();
  });

  it('refuses everybody when no admin is set', async () => {
    expect((await setup({ admins: new Set() }).get('owner')).status).toBe(403);
  });

  it('says what failed: the check of the account, the catalog, too many requests', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fail = async () => {
      throw new Error('down');
    };
    expect((await setup({ verify: fail }).get('owner')).status).toBe(503);
    expect((await setup({ read: fail }).get('owner')).status).toBe(502);
    const { get } = setup({ limit: new RateWindow(1, MIN) });
    await get('owner');
    expect((await get('owner')).status).toBe(429);
    quiet.mockRestore();
  });
});

describe('the watchdog', () => {
  const EMPTY: WatchdogMemory = { lastLook: null, missed: 0, roundAt: null, toldAt: null };
  /** Rounds every 15 minutes as the server does them, from NOW; what was sent, with its hour. */
  const rounds = (hours: number, lookAt: (now: number) => number | null, from: WatchdogMemory = EMPTY) => {
    let memory = from;
    const sent: [number, string][] = [];
    for (let at = NOW; at <= NOW + hours * HOUR; at += 15 * MIN) {
      const step = decide(memory, lookAt(at), at);
      memory = step.memory;
      if (step.notice) sent.push([(at - NOW) / HOUR, step.notice]);
    }
    return { sent, memory };
  };

  it('says nothing before the first look it ever sees', () => {
    expect(rounds(30, () => null).sent).toEqual([]);
  });

  it.each([
    ['the watcher stops and the catalog still serves its last look', () => NOW],
    ['the house goes dark', (now: number) => (now === NOW ? NOW : null)],
  ])('tells two hours after the last look when %s, and again a day later', (_, lookAt) => {
    expect(rounds(27, lookAt).sent).toEqual([
      [2, 'silent'],
      [26, 'silent'],
    ]);
    expect(rounds(3, lookAt).memory.lastLook).toBe(NOW);
  });

  it('says once that it is back', () => {
    expect(rounds(8, (now) => (now < NOW + 5 * HOUR ? NOW : now - 5 * MIN)).sent).toEqual([
      [2, 'silent'],
      [5, 'back'],
    ]);
  });

  it('is quiet while looks arrive, and when one read fails after hours without rounds', () => {
    expect(rounds(48, (now) => now - 20 * MIN).sent).toEqual([]);
    for (const missed of [0, 1]) {
      const before = { lastLook: NOW - 3 * HOUR, missed, roundAt: NOW - 3 * HOUR, toldAt: null };
      expect(rounds(1, (now) => (now === NOW ? null : now - 5 * MIN), before).sent).toEqual([]);
    }
  });

  it('reads a broken memory as an empty one', () => {
    for (const raw of ['', '{', 'null', '{"lastLook":"ayer"}']) expect(parseMemory(raw)).toEqual(EMPTY);
    const memory = { lastLook: NOW, missed: 2, roundAt: NOW, toldAt: NOW };
    expect(parseMemory(JSON.stringify(memory))).toEqual(memory);
  });

  describe('one round', () => {
    const setup = (over: Partial<WatchdogDeps> = {}) => {
      let memory: WatchdogMemory = { lastLook: NOW, missed: 1, roundAt: NOW + 3 * HOUR - 15 * MIN, toldAt: null };
      const mail = vi.fn<WatchdogDeps['mail']>(async () => 'sent');
      const deps: WatchdogDeps = {
        lastLook: async () => iso(NOW),
        recall: async () => memory,
        keep: async (next) => void (memory = next),
        mail,
        now: () => NOW + 3 * HOUR,
        ...over,
      };
      return { run: () => watchdogStep(deps), mail, memory: () => memory };
    };
    const down = async () => {
      throw new Error('down');
    };

    it('tells a stopped watcher from a house without power', async () => {
      const stopped = setup();
      expect(await stopped.run()).toBe('silent');
      expect(stopped.mail.mock.lastCall![0].text).toContain('El catálogo contesta');
      expect(await stopped.run()).toBeNull();
      const dark = setup({ lastLook: down });
      await dark.run();
      expect(dark.mail.mock.lastCall![0].text).toContain('corte de luz');
    });

    it('sends again only what the relay surely did not take, and nothing it could not write down', async () => {
      const unsent = setup({ mail: async () => 'later' });
      expect(await unsent.run()).toBeNull();
      expect(unsent.memory().toldAt).toBeNull();
      for (const outcome of ['lost', 'refused'] as const) {
        const maybe = setup({ mail: async () => outcome });
        expect(await maybe.run()).toBeNull();
        expect(maybe.memory().toldAt).toBe(NOW + 3 * HOUR);
      }
      const unwritten = setup({ keep: down });
      await expect(unwritten.run()).rejects.toThrow('down');
      expect(unwritten.mail).not.toHaveBeenCalled();
    });
  });
});

describe('what the panel says', () => {
  const watch: WatchReport = { at: iso(NOW - 5 * MIN), open: [], unread: [], muted: [] };
  const incident = { source: 'instagram', since: iso(NOW - 3 * HOUR), text: 'No contesta', repairs: 1 };

  it('sums up the state', () => {
    expect(health(null, NOW).level).toBe('unknown');
    expect(health(watch, NOW).level).toBe('ok');
    expect(health({ ...watch, open: [incident] }, NOW)).toEqual({ level: 'problem', title: 'Hay 1 problema abierto' });
    expect(health({ ...watch, at: iso(NOW - 3 * HOUR) }, NOW).title).toContain('hace 3 h');
  });

  it('never calls the state good when a source could not be read', () => {
    expect(health({ ...watch, unread: ['tops'] }, NOW)).toEqual({ level: 'unknown', title: 'Sin problemas abiertos, pero 1 fuente no se pudo leer' });
  });

  it('lists every source, problems first, and trusts no old look', () => {
    const rows = sourceRows({ ...watch, open: [incident], unread: ['tops'], muted: ['videos'] }, NOW);
    expect(rows).toHaveLength(Object.keys(SOURCE_NAMES).length);
    expect(rows[0]).toMatchObject({ source: 'instagram', level: 'problem', text: 'No contesta (hace 3 h). Reparaciones intentadas: 1.' });
    expect(rows.filter(({ level }) => level === 'unknown').map(({ source }) => source)).toEqual(['tops', 'videos']);
    expect(sourceRows({ ...watch, at: iso(NOW - 3 * HOUR) }, NOW).some(({ level }) => level === 'ok')).toBe(false);
    expect(sourceRows({ ...watch, open: [{ ...incident, source: 'nueva' }] }, NOW)[0]?.name).toBe('nueva');
  });

  it('writes times and shares', () => {
    expect([ago(iso(NOW), NOW), ago(iso(NOW - 5 * MIN), NOW), ago(iso(NOW - 72 * HOUR), NOW)]).toEqual(['recién', 'hace 5 min', 'hace 3 días']);
    expect([share(0, 0), share(5, 307), share(307, 307)]).toEqual(['0 %', '1,6 %', '100 %']);
  });

  it('folds odd departments and names the kinds', () => {
    const group = (name: string, open: number) => ({ name, open, withMenu: 1, withPrices: 2, researched: 3 });
    expect(departmentRows([group('Montevideo', 7000), group('Montevideo Department', 3), group('', 80)])).toEqual([
      group('Montevideo', 7000),
      { name: 'Sin departamento claro', open: 83, withMenu: 2, withPrices: 4, researched: 6 },
    ]);
    expect(departmentRows([group('Salto', 300)])).toHaveLength(1);
    expect(kindRows([group('liquor_store', 214), group('food_truck', 9), group('', 2)]).map(({ name }) => name)).toEqual(['Licorerías y vinotecas', 'food_truck', 'Sin tipo']);
  });

  it('compares with a week ago, or with the oldest day kept', () => {
    const day = (n: number) => ({ day: `2026-12-${String(n).padStart(2, '0')}`, open: 100 * n, withMenu: n, onApp: 0, withPhone: 0, withPrices: 0, researched: 0 });
    expect(gained({ history: [day(28)] }, 'open')).toBeNull();
    expect(gained({ history: [day(27), day(28)] }, 'open')).toEqual({ value: 100, days: 1 });
    expect(gained({ history: Array.from({ length: 15 }, (_, i) => day(i + 1)) }, 'withMenu')).toEqual({ value: 7, days: 7 });
  });
});
