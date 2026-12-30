import { toPick, type TopPick } from './own-tops';
import { parseItems, parsePending, storedText, storedTime, type SavedBook, type SavedItem } from './saved-list';

/**
 * "Lo probé": the checklist of the site's tops and of dishes. A place is marked
 * inside a top, because having eaten the chivito of a place says nothing of its
 * pizza. Pure, tested in tests/tried.test.ts.
 */

export interface Tried extends SavedItem, TopPick {}
export type TriedBook = SavedBook<Tried>;
export type NewTried = Omit<Tried, 'savedAt'>;

/** firestore.rules enforces the same number. Every entry of every top is about 1,100 (2026-12-30). */
export const MAX_TRIED = 1500;

/** A place or brand of a top, by the slugs of both. The same one in its two views (/todas-las-fuentes). */
export const triedEntryId = (top: string, entry: string): string => `top:${top}:${entry}`;
export const triedDishId = (path: string): string => `plato:${path}`;

const ID = /^(?:top:[a-z0-9-]{1,80}:[a-z0-9-]{1,100}|plato:\/(?:plato|bebida)\/[a-z0-9-]{1,100})$/;

export function toTried(value: unknown): Tried | null {
  const pick = toPick(value);
  if (!pick) return null;
  const raw = value as Record<string, unknown>;
  const id = storedText(raw.id, 220);
  return id && ID.test(id) ? { ...pick, id, savedAt: storedTime(raw.savedAt) } : null;
}

export function parseTriedBook(value: unknown): TriedBook {
  const raw = (value ?? {}) as Record<string, unknown>;
  return { items: parseItems(raw.items, toTried, MAX_TRIED), pending: parsePending(raw.pending) };
}

/** What was marked in a top, in the order it was marked. */
export function triedInTop(book: TriedBook, top: string): Tried[] {
  return book.items.filter(({ id }) => id.startsWith(`top:${top}:`)).reverse();
}

export const triedDishes = (book: TriedBook): Tried[] => book.items.filter(({ id }) => id.startsWith('plato:'));

/** An entry for a top of one's own, without what only the checklist needs. */
export const asPick = ({ name, href, detail, image }: TopPick): TopPick => ({ name, ...(href ? { href } : {}), ...(detail ? { detail } : {}), ...(image ? { image } : {}) });

/** "Probaste 6 de 20", and what to say at both ends. */
export function progressText(done: number, total: number): string {
  if (done === 0) return '¿Cuáles probaste?';
  if (done >= total) return total === 1 ? 'Lo probaste.' : `¡Probaste los ${total}!`;
  return `Probaste ${done} de ${total}`;
}
