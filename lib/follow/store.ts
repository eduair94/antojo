import 'server-only';
import { createHmac, randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { readdir, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { DigestItem } from './digest';
import type { News } from './news';
import { followedId, MAX_DEVICES, MAX_FOLLOWS, type FollowKind } from './subject';

/**
 * Who follows what, what was read about it and what was told: one SQLite file
 * in FOLLOWS_DIR on box13, outside the releases. Node brings SQLite, so there is
 * no service to run and no key to keep, and its write-ahead log lets the two
 * releases of a deploy use the file at once. Tested in tests/follow-store.test.ts.
 *
 * - What a followed thing said last (`memory`) is shared by everybody who
 *   follows it: the job reads it once a day, not once per person.
 * - Each person has two marks per followed thing, the last piece of news told
 *   by email and by push. A notice moves them BEFORE it is sent (`claim`), so a
 *   process that dies halfway never sends the same news twice.
 * - Personal data is the account id, its verified email and its browsers' push
 *   addresses. They go at once when the person stops following everything, and
 *   with the next day's housekeeping when they took out the last thing by hand.
 *
 * Every release may open the file: change the tables only by adding to them.
 * `subjects` keeps its rowid: its rows hold a few KB of memory, and without one
 * every lookup would walk through them.
 */

// Through process so the bundler does not try to resolve a module it may not know.
const sqlite = () => process.getBuiltinModule('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS people (
  uid TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE, email TEXT,
  mail INTEGER NOT NULL DEFAULT 1, paused INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, href TEXT NOT NULL,
  memory TEXT, read_day INTEGER NOT NULL DEFAULT -1, next_try INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS subjects_day ON subjects (read_day, next_try);
CREATE TABLE IF NOT EXISTS follows (
  uid TEXT NOT NULL REFERENCES people (uid) ON DELETE CASCADE, subject TEXT NOT NULL REFERENCES subjects (id),
  created INTEGER NOT NULL, mail_mark INTEGER NOT NULL, push_mark INTEGER NOT NULL,
  PRIMARY KEY (uid, subject)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS follows_subject ON follows (subject);
CREATE TABLE IF NOT EXISTS news (
  n INTEGER PRIMARY KEY AUTOINCREMENT, subject TEXT NOT NULL REFERENCES subjects (id) ON DELETE CASCADE,
  at INTEGER NOT NULL, found INTEGER NOT NULL, body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS news_subject ON news (subject, n);
CREATE INDEX IF NOT EXISTS news_found ON news (found);
CREATE TABLE IF NOT EXISTS devices (
  endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES people (uid) ON DELETE CASCADE,
  p256dh TEXT NOT NULL, auth TEXT NOT NULL, created INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS devices_uid ON devices (uid);
CREATE TABLE IF NOT EXISTS notices (
  uid TEXT NOT NULL REFERENCES people (uid) ON DELETE CASCADE, day INTEGER NOT NULL, channel TEXT NOT NULL,
  status TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 1, next_try INTEGER NOT NULL DEFAULT 0, undo TEXT,
  PRIMARY KEY (uid, day, channel)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS notices_day ON notices (day, channel);
CREATE TABLE IF NOT EXISTS lease (name TEXT PRIMARY KEY, holder TEXT NOT NULL, until INTEGER NOT NULL) WITHOUT ROWID;
`;

const DAY_MS = 86_400_000;
/** News shown on the page. */
export const NEWS_KEPT_DAYS = 60;
/** News this old is not sent any more: it waited because the job, or the mail, was down. */
export const NEWS_SENT_DAYS = 7;
/** Things followed by everybody together: a bound on the daily reading (measured in lib/follow/job.ts). */
export const MAX_SUBJECTS = 20_000;
const BACKUPS_KEPT = 7;
/** Times one notice is tried in a day. */
export const MAX_TRIES = 3;

export type Channel = 'mail' | 'push';

export interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface FollowEntry {
  id: string;
  kind: FollowKind;
  name: string;
  href: string;
  since: number;
  /** It is no longer on the site. */
  gone: boolean;
  /** Newest first. */
  news: { at: number; news: News }[];
}

export interface FollowBook {
  mail: boolean;
  paused: boolean;
  devices: number;
  follows: FollowEntry[];
}

export type FollowOutcome = 'ok' | 'full' | 'busy';

export interface Notice {
  uid: string;
  ref: string;
  day: number;
  channel: Channel;
  email: string | null;
  devices: Device[];
  items: DigestItem[];
}

interface PersonRow {
  uid: string;
  ref: string;
  email: string | null;
  mail: number;
  paused: number;
}

const kindOf = (id: string) => id.slice(0, id.indexOf(':')) as FollowKind;
const MARK: Record<Channel, string> = { mail: 'mail_mark', push: 'push_mark' };

export class FollowStore {
  private constructor(
    private readonly db: DatabaseSync,
    private readonly dir: string,
  ) {}

  static open(dir: string): FollowStore {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = join(dir, 'follows.db');
    const { DatabaseSync } = sqlite();
    const db = new DatabaseSync(file, { timeout: 5_000 });
    chmodSync(file, 0o600);
    // What is deleted is overwritten: the file must not keep the email of someone who left.
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;');
    db.exec(SCHEMA);
    return new FollowStore(db, dir);
  }

  close(): void {
    this.db.close();
  }

  private all<T>(sql: string, ...values: (string | number | null)[]): T[] {
    return this.db.prepare(sql).all(...values) as T[];
  }

  private one<T>(sql: string, ...values: (string | number | null)[]): T | undefined {
    return this.db.prepare(sql).get(...values) as T | undefined;
  }

  private run(sql: string, ...values: (string | number | null)[]): number {
    return Number(this.db.prepare(sql).run(...values).changes);
  }

  /** All or nothing. Takes the write lock at once, so what it reads is what it changes. */
  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = work();
      this.db.exec('COMMIT');
      return value;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** A value every release shares, made by whoever needs it first (the keys that sign: nobody has to create them by hand). */
  setting(key: string, make: () => string): string {
    const known = this.one<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
    if (known) return known.value;
    this.run('INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', key, make());
    return this.one<{ value: string }>('SELECT value FROM meta WHERE key = ?', key)!.value;
  }

  /* ---------- The person ---------- */

  private lastNews(): number {
    return this.one<{ n: number | null }>('SELECT max(seq) AS n FROM sqlite_sequence WHERE name = ?', 'news')?.n ?? 0;
  }

  private person(uid: string): PersonRow | undefined {
    return this.one<PersonRow>('SELECT uid, ref, email, mail, paused FROM people WHERE uid = ?', uid);
  }

  /** What an account follows, with what changed since it does. `email`: the one its token proves, kept up to date. */
  book(uid: string, email: string | null): FollowBook {
    const person = this.person(uid);
    if (!person) return { mail: true, paused: false, devices: 0, follows: [] };
    if (person.email !== email) this.run('UPDATE people SET email = ? WHERE uid = ?', email, uid);
    const follows = this.all<{ id: string; name: string; href: string; since: number; gone: number }>(
      'SELECT s.id, s.name, s.href, f.created AS since, s.gone FROM follows f JOIN subjects s ON s.id = f.subject WHERE f.uid = ? ORDER BY f.created DESC, s.id',
      uid,
    );
    const news = new Map<string, FollowEntry['news']>();
    for (const row of this.all<{ subject: string; at: number; body: string }>(
      'SELECT n.subject, n.at, n.body FROM follows f JOIN news n ON n.subject = f.subject WHERE f.uid = ? AND n.found > f.created ORDER BY n.n DESC',
      uid,
    )) {
      news.set(row.subject, [...(news.get(row.subject) ?? []), { at: row.at, news: JSON.parse(row.body) as News }]);
    }
    return {
      mail: person.mail === 1,
      paused: person.paused === 1,
      devices: this.one<{ total: number }>('SELECT count(*) AS total FROM devices WHERE uid = ?', uid)!.total,
      follows: follows.map((row) => ({ ...row, kind: kindOf(row.id), gone: row.gone === 1, news: news.get(row.id) ?? [] })),
    };
  }

  /** Names an account in its unsubscribe links: always the same one, so the link of an old email works also after leaving and coming back. */
  private refOf(uid: string): string {
    const key = this.setting('ref', () => randomBytes(32).toString('base64url'));
    return createHmac('sha256', key).update(uid).digest().subarray(0, 16).toString('base64url');
  }

  /** Follows something. `instead`: what it takes the place of (the same dish in another city). */
  follow(uid: string, email: string | null, subject: { id: string; name: string; href: string }, now: number, instead?: string): FollowOutcome {
    return this.transaction(() => {
      const follows = (id: string) => Boolean(this.one('SELECT 1 FROM follows WHERE uid = ? AND subject = ?', uid, id));
      // Only this account's searches (at most MAX_FOLLOWS), inside the same transaction as the insert.
      const existing = subject.id.startsWith('busqueda:')
        ? followedId(
            this.all<{ subject: string }>("SELECT subject FROM follows WHERE uid = ? AND subject LIKE 'busqueda:%'", uid).map((row) => row.subject),
            subject.id,
          )
        : follows(subject.id)
          ? subject.id
          : undefined;
      const leaves = instead && instead !== existing && follows(instead) ? instead : null;
      if (existing) {
        if (leaves) this.drop(uid, leaves);
        return 'ok';
      }
      // Refused before anything changes: what it takes the place of stays followed.
      const freed = leaves ? 1 : 0;
      const known = this.one('SELECT 1 FROM subjects WHERE id = ?', subject.id);
      if (this.one<{ total: number }>('SELECT count(*) AS total FROM follows WHERE uid = ?', uid)!.total - freed >= MAX_FOLLOWS) return 'full';
      if (!known && this.subjects() - freed >= MAX_SUBJECTS) return 'busy';
      this.run('INSERT INTO people (uid, ref, email, created) VALUES (?, ?, ?, ?) ON CONFLICT (uid) DO UPDATE SET email = excluded.email', uid, this.refOf(uid), email, now);
      if (leaves) this.drop(uid, leaves);
      this.run(
        'INSERT INTO subjects (id, name, href) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, href = excluded.href, gone = 0',
        subject.id,
        subject.name,
        subject.href,
      );
      const last = this.lastNews();
      this.run('INSERT INTO follows (uid, subject, created, mail_mark, push_mark) VALUES (?, ?, ?, ?, ?)', uid, subject.id, now, last, last);
      return 'ok';
    });
  }

  /** The person stays until the next housekeeping, also with nothing followed: "Deshacer" brings back how they wanted to be told, and one notice a day stays one. */
  unfollow(uid: string, id: string): void {
    this.transaction(() => this.drop(uid, id));
  }

  private drop(uid: string, id: string): void {
    this.run('DELETE FROM follows WHERE uid = ? AND subject = ?', uid, id);
    // What nobody follows is not read, nor kept.
    this.run('DELETE FROM subjects WHERE id = ? AND NOT EXISTS (SELECT 1 FROM follows WHERE subject = ?)', id, id);
  }

  /** Everything about an account, now: what it follows, its email, its browsers. */
  forget(uid: string): void {
    this.transaction(() => {
      const followed = this.all<{ subject: string }>('SELECT subject FROM follows WHERE uid = ?', uid);
      for (const { subject } of followed) this.drop(uid, subject);
      this.run('DELETE FROM people WHERE uid = ?', uid);
    });
  }

  /** How the account wants to be told. A channel switched on starts from now: what is already on the page is not news. */
  prefer(uid: string, { mail, paused }: { mail?: boolean; paused?: boolean }): void {
    this.transaction(() => {
      const person = this.person(uid);
      if (!person) return;
      if (mail !== undefined) this.run('UPDATE people SET mail = ? WHERE uid = ?', mail ? 1 : 0, uid);
      if (paused !== undefined) this.run('UPDATE people SET paused = ? WHERE uid = ?', paused ? 1 : 0, uid);
      const last = this.lastNews();
      const resumed = paused === false && person.paused === 1;
      if (resumed || (mail === true && person.mail === 0)) this.run('UPDATE follows SET mail_mark = ? WHERE uid = ?', last, uid);
      if (resumed) this.run('UPDATE follows SET push_mark = ? WHERE uid = ?', last, uid);
    });
  }

  /** The unsubscribe link of an email: no more emails. False when nobody has that reference any more. */
  stopMail(ref: string): boolean {
    this.run('UPDATE people SET mail = 0 WHERE ref = ?', ref);
    return Boolean(this.one('SELECT 1 FROM people WHERE ref = ?', ref));
  }

  /** A browser that gets push notices; the oldest leaves when there are too many. False for an account that follows nothing. */
  addDevice(uid: string, device: Device, now: number): boolean {
    return this.transaction(() => {
      if (!this.one('SELECT 1 FROM follows WHERE uid = ?', uid)) return false;
      const first = !this.one('SELECT 1 FROM devices WHERE uid = ?', uid);
      // A browser is one person's: signing in with another account takes it over.
      this.run(
        'INSERT INTO devices (endpoint, uid, p256dh, auth, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET uid = excluded.uid, p256dh = excluded.p256dh, auth = excluded.auth, created = excluded.created',
        device.endpoint,
        uid,
        device.p256dh,
        device.auth,
        now,
      );
      this.run('DELETE FROM devices WHERE uid = ? AND endpoint NOT IN (SELECT endpoint FROM devices WHERE uid = ? ORDER BY created DESC, endpoint LIMIT ?)', uid, uid, MAX_DEVICES);
      if (first) this.run('UPDATE follows SET push_mark = ? WHERE uid = ?', this.lastNews(), uid);
      return true;
    });
  }

  /** `uid` absent: the push service said that browser is gone. */
  removeDevice(endpoint: string, uid?: string): void {
    if (uid === undefined) this.run('DELETE FROM devices WHERE endpoint = ?', endpoint);
    else this.run('DELETE FROM devices WHERE endpoint = ? AND uid = ?', endpoint, uid);
  }

  /* ---------- The daily reading ---------- */

  subjects(): number {
    return this.one<{ total: number }>('SELECT count(*) AS total FROM subjects')!.total;
  }

  /** Followed things not read today, the ones that failed only once their wait is over. */
  toRead(today: number, now: number, limit: number): string[] {
    return this.all<{ id: string }>('SELECT id FROM subjects WHERE read_day < ? AND next_try <= ? ORDER BY read_day, id LIMIT ?', today, now, limit).map(({ id }) => id);
  }

  hrefOf(id: string): string | undefined {
    return this.one<{ href: string }>('SELECT href FROM subjects WHERE id = ?', id)?.href;
  }

  memory<M>(id: string): M | null {
    const row = this.one<{ memory: string | null }>('SELECT memory FROM subjects WHERE id = ?', id);
    return row?.memory ? (JSON.parse(row.memory) as M) : null;
  }

  /** Keeps a reading and its news. Nothing happens when the other release already read it today. */
  saveReading(id: string, reading: { memory: unknown; news: News[]; at: number }, today: number, now: number): boolean {
    return this.transaction(() => {
      if (this.run('UPDATE subjects SET memory = ?, read_day = ?, next_try = 0, gone = 0 WHERE id = ? AND read_day < ?', JSON.stringify(reading.memory), today, id, today) === 0)
        return false;
      for (const news of reading.news) this.run('INSERT INTO news (subject, at, found, body) VALUES (?, ?, ?, ?)', id, reading.at, now, JSON.stringify(news));
      return true;
    });
  }

  /** The catalog does not know it any more: the page says so, and it is looked for again tomorrow. */
  saveGone(id: string, today: number): void {
    this.run('UPDATE subjects SET gone = 1, read_day = ? WHERE id = ?', today, id);
  }

  /** A failed reading says nothing about the thing: it is tried again later. */
  readAgainAt(id: string, at: number): void {
    this.run('UPDATE subjects SET next_try = ? WHERE id = ?', at, id);
  }

  /* ---------- The notices ---------- */

  /** Accounts with news to tell by one channel, that got no notice by it today (or one that could not leave). */
  toTell(channel: Channel, today: number, now: number, limit: number): string[] {
    const reachable = channel === 'mail' ? 'p.mail = 1 AND p.email IS NOT NULL' : 'EXISTS (SELECT 1 FROM devices d WHERE d.uid = p.uid)';
    return this.all<{ uid: string }>(
      `SELECT p.uid FROM people p WHERE p.paused = 0 AND ${reachable}
       AND EXISTS (SELECT 1 FROM follows f JOIN news n ON n.subject = f.subject AND n.n > f.${MARK[channel]} WHERE f.uid = p.uid AND n.found >= ?)
       AND NOT EXISTS (SELECT 1 FROM notices t WHERE t.uid = p.uid AND t.day = ? AND t.channel = ? AND NOT (t.status = 'retry' AND t.tries < ? AND t.next_try <= ?))
       LIMIT ?`,
      now - NEWS_SENT_DAYS * DAY_MS,
      today,
      channel,
      MAX_TRIES,
      now,
      limit,
    ).map(({ uid }) => uid);
  }

  /** Takes the news one account is about to be told: from here on nobody tells them again, whatever happens. Null when there is nothing left to tell. */
  claim(uid: string, channel: Channel, today: number, now: number): Notice | null {
    const mark = MARK[channel];
    return this.transaction(() => {
      const person = this.person(uid);
      if (!person || person.paused || (channel === 'mail' && (!person.mail || !person.email))) return null;
      const devices = channel === 'push' ? this.all<Device>('SELECT endpoint, p256dh, auth FROM devices WHERE uid = ?', uid) : [];
      if (channel === 'push' && devices.length === 0) return null;
      const rows = this.all<{ id: string; name: string; href: string; n: number; body: string }>(
        `SELECT s.id, s.name, s.href, n.n, n.body FROM follows f JOIN subjects s ON s.id = f.subject JOIN news n ON n.subject = f.subject AND n.n > f.${mark}
         WHERE f.uid = ? AND n.found >= ? ORDER BY n.n`,
        uid,
        now - NEWS_SENT_DAYS * DAY_MS,
      );
      if (rows.length === 0) return null;
      const taken = this.run(
        `INSERT INTO notices (uid, day, channel, status) VALUES (?, ?, ?, 'sending')
         ON CONFLICT (uid, day, channel) DO UPDATE SET status = 'sending', tries = tries + 1 WHERE status = 'retry' AND tries < ? AND next_try <= ?`,
        uid,
        today,
        channel,
        MAX_TRIES,
        now,
      );
      if (taken === 0) return null;
      const items = new Map<string, DigestItem>();
      for (const row of rows) {
        const item = items.get(row.id) ?? { kind: kindOf(row.id), name: row.name, href: row.href, news: [] };
        item.news.push(JSON.parse(row.body) as News);
        items.set(row.id, item);
      }
      const marks = Object.fromEntries(
        this.all<{ subject: string; mark: number }>(`SELECT subject, ${mark} AS mark FROM follows WHERE uid = ?`, uid).map((row) => [row.subject, row.mark]),
      );
      this.run('UPDATE notices SET undo = ? WHERE uid = ? AND day = ? AND channel = ?', JSON.stringify(marks), uid, today, channel);
      this.run(`UPDATE follows SET ${mark} = ? WHERE uid = ?`, this.lastNews(), uid);
      return { uid, ref: person.ref, day: today, channel, email: person.email, devices, items: [...items.values()] };
    });
  }

  /** The notice left, or was refused for good. */
  settle({ uid, day, channel }: Notice, status: 'sent' | 'refused'): void {
    this.run('UPDATE notices SET status = ?, undo = NULL WHERE uid = ? AND day = ? AND channel = ?', status, uid, day, channel);
  }

  /** Nobody took the notice: its news go back to waiting. Only for a failure that proves it was not accepted. */
  giveBack({ uid, day, channel }: Notice, retryAt: number): void {
    this.transaction(() => {
      const row = this.one<{ undo: string | null }>("SELECT undo FROM notices WHERE uid = ? AND day = ? AND channel = ? AND status = 'sending'", uid, day, channel);
      if (!row?.undo) return;
      for (const [subject, mark] of Object.entries(JSON.parse(row.undo) as Record<string, number>)) {
        this.run(`UPDATE follows SET ${MARK[channel]} = ? WHERE uid = ? AND subject = ?`, mark, uid, subject);
      }
      this.run("UPDATE notices SET status = 'retry', undo = NULL, next_try = ? WHERE uid = ? AND day = ? AND channel = ?", retryAt, uid, day, channel);
    });
  }

  /** No emails until then: the relay may be taking them and losing them. */
  restMail(until: number): void {
    this.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', 'mail-rests', String(until));
  }

  mailRests(now: number): boolean {
    return Number(this.one<{ value: string }>('SELECT value FROM meta WHERE key = ?', 'mail-rests')?.value ?? 0) > now;
  }

  /** Emails handed over today, for the daily ceiling. */
  mailsToday(today: number): number {
    return this.one<{ total: number }>("SELECT count(*) AS total FROM notices WHERE day = ? AND channel = 'mail' AND status IN ('sending', 'sent')", today)!.total;
  }

  /* ---------- The job's own needs ---------- */

  /** True while `holder` is the one release that runs the job. */
  hold(name: string, holder: string, now: number, forMs: number): boolean {
    return (
      this.run(
        'INSERT INTO lease (name, holder, until) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET holder = excluded.holder, until = excluded.until WHERE holder = excluded.holder OR until <= ?',
        name,
        holder,
        now + forMs,
        now,
      ) === 1
    );
  }

  release(name: string, holder: string): void {
    this.run('DELETE FROM lease WHERE name = ? AND holder = ?', name, holder);
  }

  /** Once a day: old news and notices go, with the accounts that follow nothing any more, and a copy of the file is made. */
  async housekeep(today: number, now: number): Promise<void> {
    const done = this.one<{ value: string }>('SELECT value FROM meta WHERE key = ?', 'housekept');
    if (done && Number(done.value) >= today) return;
    this.run('DELETE FROM news WHERE found < ?', now - NEWS_KEPT_DAYS * DAY_MS);
    this.run('DELETE FROM notices WHERE day < ?', today - NEWS_KEPT_DAYS);
    this.run('DELETE FROM people WHERE NOT EXISTS (SELECT 1 FROM follows f WHERE f.uid = people.uid)');
    await this.backup(new Date(now).toISOString().slice(0, 10));
    this.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', 'housekept', String(today));
  }

  /** backups/follows-<date>.db, the last BACKUPS_KEPT days. A copy of the same disk: it saves from a mistake, not from losing the server. */
  private async backup(date: string): Promise<void> {
    const dir = join(this.dir, 'backups');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const partial = join(dir, 'follows.partial');
    await sqlite().backup(this.db, partial);
    chmodSync(partial, 0o600);
    await rename(partial, join(dir, `follows-${date}.db`));
    const copies = (await readdir(dir)).filter((name) => /^follows-\d{4}-\d{2}-\d{2}\.db$/.test(name)).sort();
    await Promise.all(copies.slice(0, -BACKUPS_KEPT).map((name) => unlink(join(dir, name))));
  }

  /** Numbers for the log: counts only. */
  counts(): { people: number; subjects: number; follows: number; devices: number } {
    return this.one<{ people: number; subjects: number; follows: number; devices: number }>(
      'SELECT (SELECT count(*) FROM people) AS people, (SELECT count(*) FROM subjects) AS subjects, (SELECT count(*) FROM follows) AS follows, (SELECT count(*) FROM devices) AS devices',
    )!;
  }
}
