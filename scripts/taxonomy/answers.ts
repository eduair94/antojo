import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Answers older than this are asked again (a weekly run still finds last week's). */
const KEEP_DAYS = 21;

interface Entry {
  key: string;
  at: number;
  answer: unknown;
  /** Who answered; entries from before 2026-12-23 have none and are Claude's. */
  model?: string;
}

/**
 * Every answer paid for, written to disk the moment it arrives. A step that
 * dies halfway (time limit, crash, a closed laptop) is simply run again: the
 * same requests are read from here for free and only the rest is sent.
 * One JSON per line, only ever appended, so a write cut short costs one line.
 */
export class AnswerJournal {
  private entries: Map<string, Entry> | null = null;

  constructor(
    private readonly path: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Same tier, prompt, schema and input = same key; a changed prompt is a new question. */
  static key(request: unknown): string {
    return createHash('sha256').update(JSON.stringify(request)).digest('hex').slice(0, 32);
  }

  get(key: string): unknown {
    return this.load().get(key)?.answer;
  }

  /** The model that gave a kept answer: the same question may have gone to Claude or to Gemini. */
  model(key: string): string | undefined {
    return this.load().get(key)?.model;
  }

  add(key: string, answer: unknown, model?: string): void {
    const entry: Entry = { key, at: this.now(), answer, model };
    this.load().set(key, entry);
    // Synchronous on purpose: once this returns, the answer survives whatever comes next.
    appendFileSync(this.path, JSON.stringify(entry) + '\n');
  }

  private load(): Map<string, Entry> {
    if (this.entries) return this.entries;
    this.entries = new Map();
    mkdirSync(dirname(this.path), { recursive: true });
    if (!existsSync(this.path)) return this.entries;
    const oldest = this.now() - KEEP_DAYS * 86_400_000;
    for (const line of readFileSync(this.path, 'utf8').split('\n')) {
      try {
        const entry = JSON.parse(line) as Entry;
        if (entry.at >= oldest) this.entries.set(entry.key, entry);
      } catch {
        // The empty last line, or one cut short when a run was stopped.
      }
    }
    writeFileSync(this.path, [...this.entries.values()].map((entry) => JSON.stringify(entry) + '\n').join(''));
    return this.entries;
  }
}
