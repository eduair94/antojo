import 'server-only';
import { attempt, type Result } from './attempt';
import { catalogAsPage, searchPlaceProducts, searchProducts, type Page, type PlaceProductHit, type ProductHit } from './catalog';
import { isWarnedMenu, warnedMenus, type MenuOwner, type WarnedMenus } from './coeliac-menus';
import { LINES_PER_PLACE } from './diet-places';
import { isApto } from './diet-fit';
import type { SearchState } from './search';
import { COELIAC_WARNINGS, coeliacNote, warnsCoeliacs, type LineDiets, type MenuWords } from './taxonomy/diets';

/** The menu lines of the whole country that name a diet or warn about one: what the diet pages (lib/diet-reads.ts) and every list filtered by diet read. */

export const PAGE = 100;
/** Pages of one search: past these the list is cut and the log says so. */
const MAX_PAGES = 40;
const FRESH_MS = 30 * 60 * 1000;
/** Older than fresh and younger than this, an answer is given at once and read again behind. */
const USABLE_MS = 6 * 60 * 60 * 1000;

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

/** A read shared by every page of the process and by the jobs, kept for half an hour; then the next one to ask starts it again and does not wait for it. One that fails is not kept: the last good one stays. */
export function keptRead<T>(read: () => Promise<T>): () => Promise<Result<T>> {
  let kept: { value: T; at: number } | null = null;
  let reading: Promise<T> | null = null;
  return async () => {
    const last = kept;
    const age = last ? Date.now() - last.at : Infinity;
    if (last && age < FRESH_MS) return { ok: true, value: last.value };
    reading ??= catalogAsPage(read)
      .then((value) => {
        kept = { value, at: Date.now() };
        return value;
      })
      .finally(() => (reading = null));
    const next = attempt(() => reading!);
    if (last && age < USABLE_MS) return { ok: true, value: last.value };
    const answer = await next;
    return !answer.ok && last ? { ok: true, value: last.value } : answer;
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

/** What was worked out of each menu, for as long as that read is kept: a dish page has hundreds of lines and asks for each one. */
const judged = new WeakMap<WarnedMenus, Map<string, boolean>>();

function isWarned(warned: WarnedMenus, hit: MenuOwner): boolean {
  const known = judged.get(warned) ?? new Map<string, boolean>();
  judged.set(warned, known);
  const id = 'vendor' in hit ? hit.vendor.id : `carta:${hit.place?.id}`;
  const answer = known.get(id) ?? isWarnedMenu(warned, hit);
  known.set(id, answer);
  return answer;
}

/** What the business behind a gluten-free line tells people with coeliac disease (LineDiets.kitchen), on that line or any other. */
export type KitchenOf = (hit: MenuOwner & { product: MenuWords }) => LineDiets['kitchen'];

const kitchensIn =
  (warned: Result<WarnedMenus>): KitchenOf =>
  (hit) =>
    warnsCoeliacs(hit.product) ? 'warns' : !warned.ok ? 'unread' : isWarned(warned.value, hit) ? 'warns' : 'clean';

/** For the lists of gluten-free food: each line carries the answer, shown beside it. */
export const kitchensRead = async (): Promise<KitchenOf> => kitchensIn(await coeliacMenus());

export interface DietRule {
  /** Whether the list may show a line that states its diets. */
  isShown: (hit: ProductHit | PlaceProductHit) => boolean;
  kitchenOf: KitchenOf;
}

/**
 * The rule of a list filtered by diet (owner, 2026-12-31). Gluten free lists
 * the lines that warn of traces too, each with its warning. "Apto celíacos"
 * lists only what the menu calls fit for them, and nothing of a business that
 * warns: when the catalog does not say who does, it fails, never a yes.
 */
export async function menusFor({ dieta, apto }: Pick<SearchState, 'dieta' | 'apto'>): Promise<Result<DietRule>> {
  if (!dieta.includes('sin-tacc')) return { ok: true, value: { isShown: () => true, kitchenOf: () => undefined } };
  const warned = await coeliacMenus();
  if (apto && !warned.ok) return warned;
  const kitchenOf = kitchensIn(warned);
  return { ok: true, value: { isShown: (hit) => !apto || isApto({ coeliac: coeliacNote(hit.product) ?? undefined, kitchen: kitchenOf(hit) }), kitchenOf } };
}
