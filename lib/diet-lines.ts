import 'server-only';
import { attempt, type Result } from './attempt';
import { searchPlaceProducts, searchProducts, type Page, type PlaceProductHit, type ProductHit } from './catalog';
import { isWarnedMenu, warnedMenus, type WarnedMenus } from './coeliac-menus';
import { LINES_PER_PLACE } from './diet-places';
import type { OfferRow } from './offer-table';
import { COELIAC_WARNINGS, warnsCoeliacs } from './taxonomy/diets';
import type { DietSlug } from './taxonomy/schema';

/** The menu lines of the whole country that name a diet or warn about one: what the diet pages (lib/diet-reads.ts) and every list filtered by diet read. */

export const PAGE = 100;
/** Pages of one search: past these the list is cut and the log says so. */
const MAX_PAGES = 40;
const FRESH_MS = 30 * 60 * 1000;

export async function everyPage<T>(what: string, read: (page: number) => Promise<Page<T>>): Promise<T[]> {
  const first = await read(1);
  const pages = Math.ceil(first.total / PAGE);
  if (pages > MAX_PAGES) console.warn(`[diet-lines] ${what} has ${pages} pages, ${MAX_PAGES} read`);
  const rest = await Promise.all(Array.from({ length: Math.min(pages, MAX_PAGES) - 1 }, (_, index) => read(index + 2)));
  return [first, ...rest].flatMap(({ items }) => items);
}

/** Each hit once: several searches find the same line. */
const once = <T>(hits: T[], key: (hit: T) => string): T[] => [...new Map(hits.map((hit) => [key(hit), hit])).values()];

export interface MenuLines {
  lines: ProductHit[];
  own: PlaceProductHit[];
}

/** Every line of the app's menus and of the places' own that some searches find, by their description too: many menus write a diet, and nearly all of them a warning, only there. */
export async function linesAnywhere(searches: readonly string[]): Promise<MenuLines> {
  const [lines, own] = await Promise.all([
    Promise.all(searches.map((q) => everyPage(q, (page) => searchProducts({ q, match: 'full', perVendor: LINES_PER_PLACE, sort: 'price_asc', page, limit: PAGE })))),
    Promise.all(searches.map((q) => everyPage(q, (page) => searchPlaceProducts({ q, match: 'full', sort: 'price_asc', page, limit: PAGE })))),
  ]);
  return {
    lines: once(lines.flat(), ({ product, vendor }) => `${vendor.id}|${product.id}`),
    own: once(own.flat(), ({ product, place }) => `${place?.id}|${product.id}`),
  };
}

/** A read shared by every page of the process and kept for half an hour. One that fails is not kept: the last good one stays. */
export function keptRead<T>(read: () => Promise<T>): () => Promise<Result<T>> {
  let kept: { value: T; at: number } | null = null;
  let reading: Promise<T> | null = null;
  return async () => {
    if (kept && Date.now() - kept.at < FRESH_MS) return { ok: true, value: kept.value };
    reading ??= read()
      .then((value) => {
        kept = { value, at: Date.now() };
        return value;
      })
      .finally(() => (reading = null));
    const answer = await attempt(() => reading!);
    return !answer.ok && kept ? { ok: true, value: kept.value } : answer;
  };
}

/** The menus that warn people with coeliac disease. */
export const coeliacMenus = keptRead(async (): Promise<WarnedMenus> => {
  const { lines, own } = await linesAnywhere(COELIAC_WARNINGS);
  const warned = warnedMenus(lines, own);
  // Some always do: an empty answer is a catalog that did not look.
  if (warned.ids.size === 0) throw new Error('no menu warns people with coeliac disease: the catalog answered nothing');
  return warned;
});

/**
 * Which lines a list filtered by some diets may show: with gluten free among
 * them, none that warns people with coeliac disease nor any other of its
 * business. Not known (the catalog did not answer) is a failure, never a yes.
 */
export async function menusFor(diets: readonly DietSlug[]): Promise<Result<(hit: ProductHit | PlaceProductHit) => boolean>> {
  if (!diets.includes('sin-tacc')) return { ok: true, value: () => true };
  const warned = await coeliacMenus();
  return warned.ok ? { ok: true, value: (hit) => !warnsCoeliacs(hit.product) && !isWarnedMenu(warned.value, hit) } : warned;
}

/** What the kitchen behind a gluten-free line tells people with coeliac disease (OfferRow.kitchen). */
export type KitchenOf = (hit: ProductHit | PlaceProductHit) => OfferRow['kitchen'];

/** The same rule for a list that everybody gets whole and the browser filters (dish pages): each row carries the answer. */
export async function kitchensRead(): Promise<KitchenOf> {
  const menus = await menusFor(['sin-tacc']);
  return menus.ok ? (hit) => (menus.value(hit) ? undefined : 'warns') : () => 'unread';
}
