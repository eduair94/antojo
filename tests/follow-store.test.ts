import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { News } from '@/lib/follow/news';
import { FollowStore, MAX_SUBJECTS, MAX_TRIES } from '@/lib/follow/store';
import { MAX_DEVICES, MAX_FOLLOWS } from '@/lib/follow/subject';

const NOW = Date.parse('2026-12-28T15:00:00Z');
const DAY = 86_400_000;
const TODAY = 20_000;
const news: News = { kind: 'baja', total: 1, lines: [{ name: 'Pizza', price: 300, before: 400 }] };
const bar = { id: 'lugar:app:1', name: 'Bar Uno', href: '/local/1' };
const other = { id: 'lugar:app:2', name: 'Bar Dos', href: '/local/2' };
const device = (n: number) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: 'p', auth: 'a' });

let dir: string;
let store: FollowStore;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'antojo-follows-'));
  store = FollowStore.open(dir);
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

const change = (day = TODAY, at = NOW + 1000, id = bar.id) => store.saveReading(id, { memory: { day }, news: [news], at }, day, at);

describe('following', () => {
  it('keeps an existing search and its history when a second tab follows the same two diets as filters', () => {
    const saved = { id: 'busqueda:q=sin+gluten+vegetariano', name: 'Sin gluten vegetariano', href: '/buscar?q=sin+gluten+vegetariano' };
    const filters = { ...saved, id: 'busqueda:dieta=sin-tacc,vegetariano', href: '/buscar?dieta=sin-tacc,vegetariano' };
    store.follow('ana', null, saved, NOW);
    change(TODAY, NOW + 1000, saved.id);
    const before = store.book('ana', null);
    const otherTab = FollowStore.open(dir);
    try {
      expect(otherTab.follow('ana', null, filters, NOW + 2000)).toBe('ok');
      expect(otherTab.follow('ana', null, filters, NOW + 3000, saved.id)).toBe('ok');
      expect(otherTab.follow('leo', null, filters, NOW + 4000)).toBe('ok');
    } finally {
      otherTab.close();
    }
    expect(store.book('ana', null)).toEqual(before);
    expect(store.memory(saved.id)).toEqual({ day: TODAY });
    expect(store.book('leo', null).follows.map(({ id }) => id)).toEqual([filters.id]);
    expect(store.follow('ana', null, { ...filters, id: filters.id + '&apto=1' }, NOW + 5000)).toBe('ok');
    expect(store.book('ana', null).follows).toHaveLength(2);
  });

  it('keeps what an account follows, once, and nothing for an account that never did', () => {
    expect(store.book('ana', 'ana@example.com')).toEqual({ mail: true, paused: false, devices: 0, follows: [] });
    expect(store.counts().people).toBe(0);
    store.follow('ana', 'ana@example.com', bar, NOW);
    store.follow('ana', 'ana@example.com', bar, NOW + 5);
    expect(store.book('ana', 'ana@example.com').follows).toEqual([{ ...bar, kind: 'lugar', since: NOW, gone: false, news: [] }]);
  });

  it('stops at the most one account can follow, and leaves no trace of an account it refused', () => {
    for (let n = 0; n < MAX_FOLLOWS; n++) expect(store.follow('ana', null, { ...bar, id: `lugar:app:${n}` }, NOW)).toBe('ok');
    expect(store.follow('ana', null, { ...bar, id: 'lugar:app:999' }, NOW)).toBe('full');
    expect(store.follow('ana', null, { ...bar, id: 'lugar:app:999' }, NOW, 'lugar:app:0')).toBe('ok');
    expect(store.book('ana', null).follows).toHaveLength(MAX_FOLLOWS);
  });

  it('keeps what it had when the new one does not fit', () => {
    store.follow('ana', null, bar, NOW);
    store.follow('leo', null, bar, NOW);
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
    const db = new DatabaseSync(join(dir, 'follows.db'));
    db.exec(
      `WITH RECURSIVE i (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM i WHERE n < ${MAX_SUBJECTS}) INSERT INTO subjects (id, name, href) SELECT 'lugar:app:x' || n, 'x', '/x' FROM i`,
    );
    db.close();
    expect(store.follow('ana', null, other, NOW, bar.id)).toBe('busy');
    expect(store.book('ana', null).follows.map(({ id }) => id)).toEqual([bar.id]);
    expect(store.follow('eva', null, other, NOW)).toBe('busy');
    expect(store.counts().people).toBe(2);
  });

  it('forgets the person, their email and their browsers when they leave everything', () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    store.follow('ana', 'ana@example.com', other, NOW);
    store.follow('leo', 'leo@example.com', bar, NOW);
    store.addDevice('ana', device(1), NOW);
    store.unfollow('ana', other.id);
    expect(store.counts()).toEqual({ people: 2, subjects: 1, follows: 2, devices: 1 });
    store.forget('ana');
    expect(store.counts()).toEqual({ people: 1, subjects: 1, follows: 1, devices: 0 });
    store.forget('leo');
    expect(store.counts()).toEqual({ people: 0, subjects: 0, follows: 0, devices: 0 });
  });

  it('brings back how they wanted to be told when the last thing removed is followed again, and forgets them the next day', async () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    store.addDevice('ana', device(1), NOW);
    store.prefer('ana', { mail: false });
    store.unfollow('ana', bar.id);
    expect(store.addDevice('ana', device(2), NOW)).toBe(false);
    store.follow('ana', 'ana@example.com', bar, NOW + 1000);
    expect(store.book('ana', 'ana@example.com')).toMatchObject({ mail: false, devices: 1, follows: [{ id: bar.id }] });
    store.unfollow('ana', bar.id);
    await store.housekeep(TODAY, NOW + DAY);
    expect(store.counts()).toEqual({ people: 0, subjects: 0, follows: 0, devices: 0 });
  });

  it('keeps a few browsers, the newest, and each one for one account', () => {
    expect(store.addDevice('ana', device(0), NOW)).toBe(false);
    store.follow('ana', null, bar, NOW);
    store.follow('leo', null, bar, NOW);
    for (let n = 0; n <= MAX_DEVICES; n++) store.addDevice('ana', device(n), NOW + n);
    expect(store.book('ana', null).devices).toBe(MAX_DEVICES);
    store.addDevice('leo', device(MAX_DEVICES), NOW);
    expect(store.book('ana', null).devices).toBe(MAX_DEVICES - 1);
    // The one that comes from another account is the newest of the one that has it now.
    for (let n = 10; n < 10 + MAX_DEVICES; n++) store.addDevice('eva', device(n), NOW + n);
    store.follow('eva', null, bar, NOW);
    for (let n = 10; n < 10 + MAX_DEVICES; n++) store.addDevice('eva', device(n), NOW + n);
    store.addDevice('eva', device(1), NOW + 100);
    expect(store.book('eva', null).devices).toBe(MAX_DEVICES);
    store.addDevice('ana', device(1), NOW + 200);
    expect([store.book('eva', null).devices, store.book('ana', null).devices]).toEqual([MAX_DEVICES - 1, MAX_DEVICES - 1]);
    // Nobody takes out the browser of another account.
    store.removeDevice(device(MAX_DEVICES).endpoint, 'ana');
    expect(store.book('leo', null).devices).toBe(1);
  });
});

describe('telling', () => {
  const told = (uid: string, channel: 'mail' | 'push' = 'mail', day = TODAY, now = NOW + 2000) => store.claim(uid, channel, day, now)?.items.map((item) => item.name) ?? null;

  it('tells each piece of news once, and at most one notice a day', () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    change();
    expect(store.toTell('mail', TODAY, NOW + 2000, 10)).toEqual(['ana']);
    expect(told('ana')).toEqual(['Bar Uno']);
    expect(store.toTell('mail', TODAY, NOW + 2000, 10)).toEqual([]);
    expect(told('ana')).toBeNull();
    // Tomorrow: nothing new, nothing sent, even if today's never finished.
    expect(store.toTell('mail', TODAY + 1, NOW + DAY, 10)).toEqual([]);
    expect(told('ana', 'mail', TODAY + 1, NOW + DAY)).toBeNull();
  });

  it('does not tell what was found before following', () => {
    store.follow('leo', 'leo@example.com', bar, NOW - DAY);
    change(TODAY, NOW - 1000);
    store.follow('ana', 'ana@example.com', bar, NOW);
    expect(told('ana')).toBeNull();
    expect(store.book('ana', null).follows[0].news).toEqual([]);
    expect(told('leo')).toEqual(['Bar Uno']);
  });

  it('tells what is found after following, also when the catalog saw it a little before: the page may have shown an older answer', () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    store.saveReading(bar.id, { memory: {}, news: [news], at: NOW - DAY / 2 }, TODAY + 1, NOW + DAY);
    expect(store.book('ana', 'ana@example.com').follows[0].news).toHaveLength(1);
    expect(told('ana', 'mail', TODAY + 1, NOW + DAY)).toEqual(['Bar Uno']);
  });

  it('reads one followed thing once a day, whichever release gets there first', () => {
    store.follow('ana', null, bar, NOW);
    const second = FollowStore.open(dir);
    expect(change()).toBe(true);
    expect(second.saveReading(bar.id, { memory: {}, news: [news], at: NOW }, TODAY, NOW)).toBe(false);
    expect(second.toRead(TODAY, NOW, 10)).toEqual([]);
    expect(second.toRead(TODAY + 1, NOW, 10)).toEqual([bar.id]);
    second.close();
  });

  it('lets only one release claim a notice', () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    change();
    const second = FollowStore.open(dir);
    expect([told('ana'), second.claim('ana', 'mail', TODAY, NOW + 2000)]).toEqual([['Bar Uno'], null]);
    second.close();
  });

  it('gives the news back when nobody took the notice, a few times', () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    change();
    for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
      const notice = store.claim('ana', 'mail', TODAY, NOW + 2000)!;
      expect(notice.items).toHaveLength(1);
      store.giveBack(notice, NOW + 2000);
    }
    expect(told('ana')).toBeNull();
    expect(told('ana', 'mail', TODAY + 1)).toEqual(['Bar Uno']);
  });

  it('waits before trying again', () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    change();
    store.giveBack(store.claim('ana', 'mail', TODAY, NOW + 2000)!, NOW + 9000);
    expect(store.toTell('mail', TODAY, NOW + 3000, 10)).toEqual([]);
    expect(store.toTell('mail', TODAY, NOW + 9000, 10)).toEqual(['ana']);
  });

  it('keeps email and push apart', () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    store.addDevice('ana', device(1), NOW);
    change();
    expect(told('ana', 'mail')).toEqual(['Bar Uno']);
    expect(told('ana', 'push')).toEqual(['Bar Uno']);
  });

  it('sends nothing to someone paused, unsubscribed or without a proved address', () => {
    store.follow('ana', null, bar, NOW);
    change();
    expect(store.toTell('mail', TODAY, NOW + 2000, 10)).toEqual([]);
    store.book('ana', 'ana@example.com');
    expect(store.toTell('mail', TODAY, NOW + 2000, 10)).toEqual(['ana']);
    store.prefer('ana', { paused: true });
    expect(store.toTell('mail', TODAY, NOW + 2000, 10)).toEqual([]);
    // Back again: what piled up meanwhile is on the page, not in the mail.
    store.prefer('ana', { paused: false });
    expect(store.toTell('mail', TODAY, NOW + 2000, 10)).toEqual([]);
    change(TODAY + 1);
    expect(store.toTell('mail', TODAY + 1, NOW + 2000, 10)).toEqual(['ana']);
    const { ref } = store.claim('ana', 'mail', TODAY + 1, NOW + 2000)!;
    expect(store.stopMail(ref)).toBe(true);
    change(TODAY + 2);
    expect(store.toTell('mail', TODAY + 2, NOW + 2000, 10)).toEqual([]);
    expect(store.book('ana', 'ana@example.com')).toMatchObject({ mail: false, follows: [{ id: bar.id }] });
  });

  it('does not send news that waited more than a week', () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    change();
    expect(store.toTell('mail', TODAY + 8, NOW + 8 * DAY, 10)).toEqual([]);
  });
});

describe('the store itself', () => {
  it('makes a key once, for every release', () => {
    const second = FollowStore.open(dir);
    const key = store.setting('baja', () => 'first');
    expect([key, second.setting('baja', () => 'second')]).toEqual(['first', 'first']);
    second.close();
  });

  it('lets one process work at a time, and another when it dies', () => {
    expect(store.hold('ronda', 'a', NOW, 1000)).toBe(true);
    expect(store.hold('ronda', 'a', NOW + 500, 1000)).toBe(true);
    expect(store.hold('ronda', 'b', NOW + 1000, 1000)).toBe(false);
    expect(store.hold('ronda', 'b', NOW + 1500, 1000)).toBe(true);
    store.release('ronda', 'a');
    expect(store.hold('ronda', 'c', NOW + 1600, 1000)).toBe(false);
  });

  it('copies itself once a day, keeps a week of copies, and drops old news', async () => {
    store.follow('ana', 'ana@example.com', bar, NOW);
    change();
    for (let day = 0; day < 9; day++) {
      await store.housekeep(TODAY + day, NOW + day * DAY);
      await store.housekeep(TODAY + day, NOW + day * DAY);
    }
    const copies = readdirSync(join(dir, 'backups')).sort();
    expect(copies).toHaveLength(7);
    expect(copies.at(-1)).toBe('follows-2027-01-05.db');
    expect(store.book('ana', null).follows[0].news).toHaveLength(1);
    await store.housekeep(TODAY + 61, NOW + 61 * DAY);
    expect(store.book('ana', null).follows[0].news).toEqual([]);
  });
});
