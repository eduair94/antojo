/**
 * Answers that only name a place ("Rudy Burgers", under "¿La mejor
 * hamburguesa?") are easy to skip when a model reads forty comments at once.
 * Finds them, so their thread is read again. Pure, tested in tests/tops-unread.test.ts.
 */
import { normalize } from '../../lib/text';
import type { Thread, ThreadVotes } from './common';

/** A longer comment says something else, and was read for it. */
const MAX_LENGTH = 400;
/** How much of the comment has to be names. */
const MIN_SHARE = 0.35;
/** Shorter names are also everyday words. */
const MIN_NAME = 5;
const MAX_WORDS = 6;

const words = (text: string) =>
  normalize(text)
    .split(/[^a-z0-9ñ&]+/)
    .filter(Boolean);

/** Written names, as the comments are compared: in lower case, without accents or signs. */
export function nameSet(names: Iterable<string>): Set<string> {
  return new Set([...names].map((name) => words(name).join(' ')).filter((name) => name.length >= MIN_NAME));
}

/** Whether most of a comment is names of places. */
export function isMostlyNames(text: string, names: ReadonlySet<string>): boolean {
  if (text.length > MAX_LENGTH) return false;
  const all = words(text);
  const total = all.join(' ').length;
  let named = 0;
  for (let start = 0; start < all.length;) {
    let size = Math.min(MAX_WORDS, all.length - start);
    while (size > 0 && !names.has(all.slice(start, start + size).join(' '))) size--;
    if (size > 0) named += all.slice(start, start + size).join(' ').length;
    start += Math.max(size, 1);
  }
  return named > 0 && named >= total * MIN_SHARE;
}

/** Comments of a thread that name places and have no opinion written down. */
export function unread(thread: Pick<Thread, 'comments'>, { votes }: Pick<ThreadVotes, 'votes'>, names: ReadonlySet<string>): string[] {
  const read = new Set(votes.map(({ comment }) => comment));
  return thread.comments.flatMap(({ id, text }) => (!read.has(id) && isMostlyNames(text, names) ? [id] : []));
}
