/** Lower-case, accent-free, single-spaced: for comparing what people type. */
export function normalize(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** URL slug: "Pad thaï de pollo" → "pad-thai-de-pollo". */
export function slugify(value: string): string {
  return normalize(value)
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Key for a product name: normalized, without quantities and packaging noise
 * ("Empanada de carne x 6 (unidad)" → "empanada de carne"), so variants of the
 * same item share one classification.
 */
export function productKey(name: string): string {
  return normalize(name)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+\s*\/\s*\d+\b/g, ' ')
    .replace(/\b\d+([.,]\d+)?\s*(u|un|unid|unidades?|uds?|gr?s?|grs|kg|kilos?|ml|cc|lts?|l|cm|porc(ion(es)?)?|pzas?|piezas?)\b\.?/g, ' ')
    .replace(/\bx\s*\d+\b|\b\d+\s*x\b/g, ' ')
    .replace(/^\s*\d+\s+/, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Words the catalog skips in a search (its own list, classes/PedidosYa/tokens.ts in the backend). */
export const IGNORED_WORDS = new Set('de del la las el los y e o u con en a al por para x un una unos unas'.split(' '));

/** Longest search sent to the catalog. */
const MAX_SEARCH_LENGTH = 80;

/**
 * What someone typed, when the catalog can search it; undefined when it holds
 * no word it reads: one letter, only symbols ("%%%") or only skipped words
 * ("de la"). The catalog answers those with an error, which a page would show
 * as if the prices were down.
 */
export function searchWords(value: string | undefined): string | undefined {
  const text = value?.slice(0, MAX_SEARCH_LENGTH).trim();
  if (!text || [...text].length < 2) return undefined;
  const searchable = normalize(text)
    .split(/[^a-z0-9]+/)
    .some((word) => !IGNORED_WORDS.has(word) && (word.length >= 2 || /^\d$/.test(word)));
  return searchable ? text : undefined;
}

/** Highest price a filter takes, in pesos: above any menu line, and a number the catalog reads. */
const MAX_PRICE = 1_000_000;

/** A price typed in a filter, in whole pesos; undefined when it is not a positive number. */
export function priceFilter(value: string | undefined): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.min(Math.round(number), MAX_PRICE) : undefined;
}
