import 'server-only';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { WeeklyNote } from './schema';

/** The notes in data/weekly, read once per server process (next.config.ts ships them with every route). */

const FILE = /^\d{4}-\d{2}-\d{2}\.json$/;
let cache: WeeklyNote[] | null = null;

/** Newest first. */
export function weeklyNotes(): WeeklyNote[] {
  const folder = join(process.cwd(), 'data', 'weekly');
  cache ??= readdirSync(folder)
    .filter((file) => FILE.test(file))
    .sort()
    .reverse()
    .map((file) => JSON.parse(readFileSync(join(folder, file), 'utf8')) as WeeklyNote);
  return cache;
}

export const weeklyNote = (date: string): WeeklyNote | undefined => weeklyNotes().find((note) => note.date === date);
