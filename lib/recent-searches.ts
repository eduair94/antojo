import { normalize } from './text';

/** How many past searches the search box offers. */
export const MAX_RECENT = 5;
const KEY = 'antojo:recent-searches';

/** Puts `term` first, drops its earlier copies (same words, any accents or case) and keeps the newest `MAX_RECENT`. */
export function addRecent(list: readonly string[], term: string): string[] {
  const clean = term.trim().replace(/\s+/g, ' ');
  if (!clean) return [...list];
  const key = normalize(clean);
  return [clean, ...list.filter((item) => normalize(item) !== key)].slice(0, MAX_RECENT);
}

/** The visitor's past searches, newest first, from this browser. */
export function readRecent(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function rememberSearch(term: string): string[] {
  const next = addRecent(readRecent(), term);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or full storage: the search still runs, it is just not remembered.
  }
  return next;
}

export function forgetSearches(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to forget.
  }
}
