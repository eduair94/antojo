/**
 * A list a visitor keeps: favorites, what they tried, their own tops. It lives
 * in the browser, works without an account and, signed in, is mirrored in one
 * document of it (components/saved). Pure functions: each list says how to
 * read its items and how many it holds.
 */

export interface SavedItem {
  id: string;
  /** Milliseconds since the epoch. */
  savedAt: number;
}

export interface SavedBook<T extends SavedItem> {
  /** Newest first. */
  items: T[];
  /** Ids saved, changed or removed here that the account does not have yet. */
  pending: string[];
}

export function newestFirst<T extends SavedItem>(items: readonly T[], max: number): T[] {
  return [...items].sort((a, b) => b.savedAt - a.savedAt).slice(0, max);
}

/** A stored list, cleaned: broken rows and repeated ids dropped, newest first. */
export function parseItems<T extends SavedItem>(value: unknown, toItem: (row: unknown) => T | null, max: number): T[] {
  const byId = new Map<string, T>();
  for (const row of Array.isArray(value) ? value : []) {
    const item = toItem(row);
    if (item && !byId.has(item.id)) byId.set(item.id, item);
  }
  return newestFirst([...byId.values()], max);
}

export function parsePending(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
}

const withPending = (pending: string[], id: string) => [...pending.filter((other) => other !== id), id];

export function hasItem<T extends SavedItem>(book: SavedBook<T>, id: string): boolean {
  return book.items.some((item) => item.id === id);
}

/** Saves it, or changes the one with its id, first in the list. The oldest goes when the list is full. */
export function putItem<T extends SavedItem>(book: SavedBook<T>, item: T, max: number): SavedBook<T> {
  return { items: newestFirst([item, ...book.items.filter((other) => other.id !== item.id)], max), pending: withPending(book.pending, item.id) };
}

export function dropItem<T extends SavedItem>(book: SavedBook<T>, id: string): SavedBook<T> {
  if (!hasItem(book, id)) return book;
  return { items: book.items.filter((item) => item.id !== id), pending: withPending(book.pending, id) };
}

/**
 * The list to keep, from this device's and the account's: the account's,
 * except for what changed here and has not reached it (saved here: kept;
 * removed here: gone). So something saved before the account was read, or
 * without a connection, is not lost, and one removed on another device does
 * not come back from this one's copy.
 */
export function resolveItems<T extends SavedItem>(local: SavedBook<T>, account: readonly T[], max: number): T[] {
  const changed = new Set(local.pending);
  return newestFirst([...local.items.filter((item) => changed.has(item.id)), ...account.filter((item) => !changed.has(item.id))], max);
}

/**
 * The book after the account took what `sent` had pending: `merged` is what it
 * holds now. What changed here while that was on its way stays pending.
 */
export function settleItems<T extends SavedItem>(
  sent: SavedBook<T>,
  current: SavedBook<T>,
  merged: readonly T[],
  max: number,
  resolve: typeof resolveItems<T> = resolveItems,
): SavedBook<T> {
  const find = (book: SavedBook<T>, id: string) => book.items.find((item) => item.id === id);
  const pending = current.pending.filter((id) => !sent.pending.includes(id) || find(sent, id) !== find(current, id));
  return { items: resolve({ items: current.items, pending }, merged, max), pending };
}

/** Text from untrusted storage, trimmed and cut; undefined when there is none. */
export function storedText(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;
}

export function storedTime(value: unknown): number {
  const time = Number(value);
  return Number.isFinite(time) ? time : 0;
}
