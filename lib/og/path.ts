/**
 * The share card of every page lives at the page's own path under /og:
 * /plato/ramen → /og/plato/ramen.jpg, the home → /og/inicio.jpg. Pure, tested
 * in tests/og.test.ts; lib/og/cards.ts says what each card shows.
 */

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

/**
 * Raise it when the design changes: WhatsApp, Facebook and X keep a card by its
 * address, so a new look needs a new one. The numbers on a card do not need it.
 */
const DESIGN = 1;

const HOME = 'inicio';

/** Address of a page's card. The path is the canonical one, without parameters. */
export function cardPath(pagePath: string): string {
  const path = pagePath.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '') || HOME;
  return `/og/${path}.jpg?v=${DESIGN}`;
}

/** The page a card belongs to, as path segments ([] = the home), or null when the address is not a card's. */
export function cardSegments(path: readonly string[]): string[] | null {
  const last = path.at(-1);
  if (!last?.endsWith('.jpg') || path.length > 4) return null;
  const segments = [...path.slice(0, -1), last.slice(0, -'.jpg'.length)];
  if (!segments.every((segment) => /^[a-z0-9_-]{1,160}$/i.test(segment))) return null;
  return segments.length === 1 && segments[0] === HOME ? [] : segments;
}
