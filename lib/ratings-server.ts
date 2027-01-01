import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { answer, readForm } from './feedback-server';
import { clientIp, clientNetwork } from './rate-limit';
import { RateWindow } from './rate-window';
import { HIDDEN_LINES, RATING_BODY_MAX_BYTES, summary, validateAsk, validateVote, type Rating, type RatingCounts, type RatingSummary } from './ratings';

/**
 * /api/calificaciones, the server half of the faces (lib/ratings.ts).
 *
 * PUT: a vote, or taking it back. Anonymous: the browser sends a random number
 * it gave itself and only its hash is kept, so a vote can be changed and says
 * nothing of who gave it. Whoever empties their browser can vote again, so one
 * connection adds few new votes a day, counted in memory by a hash that dies
 * with the process (the IP is never stored).
 * POST: the results of the lines a page shows. It changes nothing; it is a POST
 * because a hundred lines do not fit in an address.
 *
 * One SQLite file in RATINGS_DIR on box13, outside the releases, as "Seguir"
 * keeps its own (lib/follow/store.ts): its write-ahead log lets the two
 * releases of a deploy use it at once. Change the table only by adding to it.
 */

/** New votes of one connection on one line in a day: a family, not a campaign. */
export const VOTES_PER_LINE = 3;
/** New votes of one connection in a day. */
export const VOTES_PER_DAY = 100;
const VOTES_PER_MINUTE = 30;
const ASKS_PER_MINUTE = 120;
/** About 250 MB. A line is not checked against the menus, so this is what stops somebody from filling the disk. */
const MAX_VOTES = 2_000_000;
const DAY_MS = 86_400_000;

const sqlite = () => process.getBuiltinModule('node:sqlite');

// `rating` 0 is a vote taken back: the row stays, or taking back and voting again would count as somebody new.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS votes (
  line TEXT NOT NULL, voter TEXT NOT NULL, rating INTEGER NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (line, voter)
) WITHOUT ROWID;
`;

export class RatingStore {
  private votes: number;

  private constructor(
    private readonly db: DatabaseSync,
    private readonly maxVotes: number,
  ) {
    this.votes = Number(db.prepare('SELECT count(*) AS votes FROM votes').get()!.votes);
  }

  static open(dir: string, maxVotes = MAX_VOTES): RatingStore {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = join(dir, 'ratings.db');
    const { DatabaseSync } = sqlite();
    const db = new DatabaseSync(file, { timeout: 5_000 });
    chmodSync(file, 0o600);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
    db.exec(SCHEMA);
    return new RatingStore(db, maxVotes);
  }

  close(): void {
    this.db.close();
  }

  knows(line: string, voter: string): boolean {
    return this.db.prepare('SELECT 1 FROM votes WHERE line = ? AND voter = ?').get(line, voter) !== undefined;
  }

  /** No room for somebody new; who voted can still change it. Another process's votes are counted when this one starts. */
  full(): boolean {
    return this.votes >= this.maxVotes;
  }

  vote(line: string, voter: string, rating: Rating | null, at: number): void {
    if (!this.knows(line, voter)) this.votes++;
    this.db
      .prepare('INSERT INTO votes (line, voter, rating, at) VALUES (?, ?, ?, ?) ON CONFLICT (line, voter) DO UPDATE SET rating = excluded.rating, at = excluded.at')
      .run(line, voter, rating ?? 0, at);
  }

  counts(line: string): RatingCounts {
    const row = this.db
      .prepare(
        'SELECT count(*) FILTER (WHERE rating = 1) AS bad, count(*) FILTER (WHERE rating = 2) AS good, count(*) FILTER (WHERE rating = 3) AS great FROM votes WHERE line = ?',
      )
      .get(line);
    const { bad, good, great } = row as unknown as RatingCounts;
    return { bad, good, great };
  }

  /** The lines with enough votes, by id. */
  results(lines: readonly string[]): Record<string, RatingSummary> {
    return Object.fromEntries(
      lines.flatMap((line) => {
        const shown = HIDDEN_LINES.has(line) ? null : summary(this.counts(line));
        return shown ? [[line, shown]] : [];
      }),
    );
  }
}

export interface RatingLimits {
  votesPerMinute: RateWindow;
  votesPerLine: RateWindow;
  votesPerDay: RateWindow;
  asksPerMinute: RateWindow;
}

export const ratingLimits = (): RatingLimits => ({
  votesPerMinute: new RateWindow(VOTES_PER_MINUTE, 60_000),
  votesPerLine: new RateWindow(VOTES_PER_LINE, DAY_MS, 50_000),
  votesPerDay: new RateWindow(VOTES_PER_DAY, DAY_MS),
  asksPerMinute: new RateWindow(ASKS_PER_MINUTE, 60_000),
});

export interface RatingDeps {
  store: RatingStore | null;
  now: () => number;
  limits: RatingLimits;
}

/** A connection as the limits remember it: without this process's salt it leads to no address. */
const SALT = randomBytes(16);
const connection = (request: Request) =>
  createHash('sha256')
    .update(SALT)
    .update(clientNetwork(clientIp(request.headers)))
    .digest('base64url');
const voterHash = (voter: string) => createHash('sha256').update(voter).digest('base64url');
const refused = (error: string, seconds: number) => answer({ ok: false, error }, 429, { 'Retry-After': String(seconds) });

export async function handleVote(request: Request, { store, now, limits }: RatingDeps): Promise<Response> {
  const form = await readForm(request, RATING_BODY_MAX_BYTES);
  if (form instanceof Response) return form;
  const vote = validateVote(form.body);
  if (!vote) return answer({ ok: false, error: 'No pudimos leer tu calificación.' }, 400);
  if (!store) return answer({ ok: false, error: 'Ahora no podemos guardar calificaciones.' }, 503);

  const at = now();
  const network = connection(request);
  if (!limits.votesPerMinute.take(network, at)) return refused('Vas muy rápido. Probá de nuevo en un minuto.', limits.votesPerMinute.retryAfter(network, at));
  const voter = voterHash(vote.voter);
  try {
    if (!store.knows(vote.line, voter)) {
      // Taking back what was never counted here leaves nothing to write.
      if (vote.rating === null) return answer({ ok: true, result: store.results([vote.line])[vote.line] ?? null });
      if (store.full()) {
        console.error('[calificaciones] the store is full: no new votes');
        return answer({ ok: false, error: 'Ahora no podemos guardar calificaciones.' }, 503);
      }
      const key = `${network} ${vote.line}`;
      if (!limits.votesPerLine.take(key, at) || !limits.votesPerDay.take(network, at)) return refused('Hoy ya recibimos muchas calificaciones desde tu conexión.', 3600);
    }
    store.vote(vote.line, voter, vote.rating, at);
    return answer({ ok: true, result: store.results([vote.line])[vote.line] ?? null });
  } catch (error) {
    console.error('[calificaciones] could not store a vote:', error instanceof Error ? error.message : error);
    return answer({ ok: false, error: 'No pudimos guardar tu calificación. Probá de nuevo.' }, 503);
  }
}

export async function handleAsk(request: Request, { store, now, limits }: RatingDeps): Promise<Response> {
  const form = await readForm(request, RATING_BODY_MAX_BYTES);
  if (form instanceof Response) return form;
  const lines = validateAsk(form.body);
  if (!lines) return answer({ ok: false }, 400);
  const network = connection(request);
  if (!limits.asksPerMinute.take(network, now())) return refused('Demasiadas consultas seguidas.', 60);
  return answer({ ok: true, results: store?.results(lines) ?? {} });
}

let opened: RatingStore | null = null;

/** The store of this process; null where RATINGS_DIR is not set (a build, a preview). */
export function ratingStore(env: Record<string, string | undefined> = process.env): RatingStore | null {
  const dir = env.RATINGS_DIR?.trim();
  if (!opened && dir) opened = RatingStore.open(dir);
  return opened;
}
