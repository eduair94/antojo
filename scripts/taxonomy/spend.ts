import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Rows older than this are dropped: the monthly cap needs the current month, a report the one before. */
const KEEP_DAYS = 62;

/** One paid answer. `k` says who was paid and never which account: the workflow publishes this file, and the repository is public. */
export interface SpendRow {
  t: string;
  app: 'antojo';
  k: Provider;
  model: string;
  usd: number;
  /** The workflow run (its steps are several processes), or this process. */
  run: string;
}

type Provider = 'claude' | 'gemini';

const THIS_RUN = process.env.GITHUB_RUN_ID ?? `${Date.now()}-${process.pid}`;

/** What the AI answers cost, one JSON per line and per answer, written as each one arrives. */
export class SpendLedger {
  private rows: SpendRow[] | null = null;

  constructor(
    private readonly path: string,
    private readonly now: () => number = Date.now,
    private readonly run: string = THIS_RUN,
  ) {}

  /** Never throws: the answer is already paid, and losing it over its receipt would be worse. A row that did not reach the disk still counts in this process. */
  record(k: Provider, model: string, usd: number): void {
    try {
      this.add(k, model, usd);
    } catch (error) {
      console.warn(`[spend] not saved: ${(error as Error).message}`);
    }
  }

  private add(k: Provider, model: string, usd: number): void {
    const row: SpendRow = { t: new Date(this.now()).toISOString(), app: 'antojo', k, model, usd: Number(usd.toFixed(7)), run: this.run };
    this.load().push(row);
    appendFileSync(this.path, JSON.stringify(row) + '\n');
  }

  /** USD spent with a provider in this calendar month (UTC) and in this run. Throws when the file cannot be read. */
  spent(k: Provider): { month: number; run: number } {
    const month = new Date(this.now()).toISOString().slice(0, 7);
    const spent = { month: 0, run: 0 };
    for (const row of this.load()) {
      if (row.k !== k) continue;
      if (row.t.startsWith(month)) spent.month += row.usd;
      if (row.run === this.run) spent.run += row.usd;
    }
    return spent;
  }

  private load(): SpendRow[] {
    if (this.rows) return this.rows;
    mkdirSync(dirname(this.path), { recursive: true });
    const rows: SpendRow[] = [];
    if (existsSync(this.path)) {
      const oldest = new Date(this.now() - KEEP_DAYS * 86_400_000).toISOString();
      for (const line of readFileSync(this.path, 'utf8').split('\n')) {
        try {
          const row = JSON.parse(line) as SpendRow;
          if (row.t >= oldest) rows.push(row);
        } catch {
          // The empty last line, or one cut short when a run was stopped.
        }
      }
      writeFileSync(this.path, rows.map((row) => JSON.stringify(row) + '\n').join(''));
    }
    return (this.rows = rows);
  }
}
