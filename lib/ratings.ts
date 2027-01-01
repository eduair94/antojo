/**
 * Ratings of what a place cooks: one tap on a face, with no account and no
 * form. What is rated is a line of a place's menu ("la napolitana de Bar X"),
 * never a dish in general. Pure, tested in tests/ratings.test.ts; the server
 * half is lib/ratings-server.ts and the faces are components/ratings.
 */

export type Rating = 1 | 2 | 3;

/** The three faces, in the order they are shown. */
export const RATINGS: readonly { value: Rating; label: string; slug: 'mal' | 'bien' | 'rico' }[] = [
  { value: 1, label: 'No me gustó', slug: 'mal' },
  { value: 2, label: 'Bien', slug: 'bien' },
  { value: 3, label: 'Riquísimo', slug: 'rico' },
];

/** With fewer votes the result is not shown: two friends of the cook are not an opinion. */
export const MIN_VOTES = 5;
/**
 * Lines whose result is never shown, by id, with the reason: somebody voted
 * many times to sink or lift a place. Its votes stay, and come back to the page
 * when the line leaves this list.
 */
export const HIDDEN_LINES: ReadonlySet<string> = new Set<string>();
/** Lines whose result one request may ask for. */
export const MAX_ASKED = 100;
/** Ratings of one's own that the browser remembers. */
export const MAX_OWN = 500;
export const RATING_BODY_MAX_BYTES = 32 * 1024;

/** How many people chose each face. */
export interface RatingCounts {
  bad: number;
  good: number;
  great: number;
}

const isRating = (value: unknown): value is Rating => value === 1 || value === 2 || value === 3;

/** `linea:app:12:345` or `linea:carta:<Google id>:<product id>`, as the favorites name a line (lib/favorites.ts `lineId`). */
const LINE = /^linea:(?:app|carta):[A-Za-z0-9_-]{1,40}:[^\s\u0000-\u001f\u007f]{1,200}$/;
export const isRatedLine = (id: unknown): id is string => typeof id === 'string' && LINE.test(id);

/** The random name a browser gives itself (crypto.randomUUID). */
const VOTER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isVoter = (value: unknown): value is string => typeof value === 'string' && VOTER.test(value);

export interface Vote {
  line: string;
  voter: string;
  /** Null takes the vote back. */
  rating: Rating | null;
}

export function validateVote(body: unknown): Vote | null {
  const { line, voter, rating } = (body ?? {}) as Record<string, unknown>;
  if (!isRatedLine(line) || !isVoter(voter) || (rating !== null && !isRating(rating))) return null;
  return { line, voter, rating };
}

/** The lines a page asks about, without repeats; null when it asks for none or for too many. */
export function validateAsk(body: unknown): string[] | null {
  const { lines } = (body ?? {}) as Record<string, unknown>;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_ASKED) return null;
  return [...new Set(lines.filter(isRatedLine))];
}

export interface RatingSummary {
  /** People who chose "Bien" or "Riquísimo". */
  liked: number;
  total: number;
}

/** What everybody may read; null while too few people voted. */
export function summary({ bad, good, great }: RatingCounts): RatingSummary | null {
  const total = bad + good + great;
  return total >= MIN_VOTES ? { liked: good + great, total } : null;
}

/** "Le gustó a 11 de 12": both figures, so nobody takes five votes for five hundred. */
export const summaryText = ({ liked, total }: RatingSummary): string => `Le gustó a ${liked} de ${total}`;

/* ---------- This browser's own ratings ---------- */

/** Line id → face, oldest first. */
export type OwnRatings = Readonly<Record<string, Rating>>;

export function parseOwnRatings(value: unknown): OwnRatings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter((entry): entry is [string, Rating] => isRatedLine(entry[0]) && isRating(entry[1]))
      .slice(-MAX_OWN),
  );
}

/** Sets or (null) forgets one; past MAX_OWN the oldest goes. */
export function setOwnRating(own: OwnRatings, line: string, rating: Rating | null): OwnRatings {
  const rest = Object.entries(own).filter(([id]) => id !== line);
  return Object.fromEntries(rating === null ? rest : [...rest, [line, rating] as const].slice(-MAX_OWN));
}
