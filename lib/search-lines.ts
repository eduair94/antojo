import 'server-only';
import type { ProductHit } from './catalog';
import { acceptsDirectOrders } from './contacts';
import { appHandover } from './delivery';
import { matchesCuisine, matchesKinds } from './dish-filter';
import type { SearchState } from './search';
import { dishOfProduct } from './taxonomy';
import { dietSearches, statesDiets, type MenuWords } from './taxonomy/diets';
import { hitRef, type LineRef } from './taxonomy/line-labels';
import { IGNORED_WORDS, normalize } from './text';

/** The filters of /buscar that are checked on each line after the catalog answers, shared by the page and by the daily reading of followed searches (lib/follow/read.ts). */

/** Searches of one page at most: four ways to write a diet, in a dish's two spellings. */
const MAX_SEARCHES = 8;

/** A word as the catalog compares it (its own rule, classes/PedidosYa/tokens.ts in the backend): "postres" and "postre" are one, and "nueces" and "nuez". */
function stem(word: string): string {
  const singular = word.length > 3 ? word.replace(/s$/, '') : word;
  return (singular.length > 3 ? singular.replace(/e$/, '') : singular).replace(/z$/, 'c');
}

/** The words of a text as the catalog reads them: a letter alone is none ("c/ queso"), a digit alone is one. */
const stems = (text: string) =>
  normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => (word.length > 1 || /\d/.test(word)) && !IGNORED_WORDS.has(word))
    .map(stem);

/** Whether a line says one of some searches, every word of it, in its name or section. */
function saysAny(searches: readonly string[]): (line: MenuWords) => boolean {
  if (searches.length === 0) return () => true;
  const wanted = searches.map(stems);
  return ({ name, section }) => {
    const said = stems(`${name} ${section ?? ''}`);
    return wanted.some((words) => words.every((word) => said.includes(word)));
  };
}

/**
 * What the catalog is asked for: the words and the dish's other spellings, in
 * the products' names; with a diet, those words beside each way menus write
 * the diet ("pizza sin tacc"), also in the section and the description, where
 * most menus say it. The catalog then finds the words in a description too:
 * `isAbout` keeps the lines that say them in their name or section, so
 * "queso" does not list every dish made with some. Every spelling is asked for
 * with the commonest way first; `cut` when some were left out. Empty when
 * there is nothing to look for.
 */
export function lineSearches(
  state: Pick<SearchState, 'q' | 'dieta'> & Partial<Pick<SearchState, 'apto'>>,
  spellings: readonly string[],
): { searches: string[]; match: 'name' | 'full'; cut: boolean; isAbout: (line: MenuWords) => boolean } {
  const words = state.q ? [state.q, ...spellings] : [];
  if (state.dieta.length === 0) return { searches: words, match: 'name', cut: false, isAbout: () => true };
  const perWord = words.length > 0 ? words.map((q) => dietSearches(state.dieta, q, state.apto)) : [dietSearches(state.dieta, undefined, state.apto)];
  const searches = perWord[0].flatMap((_, way) => perWord.map((written) => written[way]));
  return { searches: searches.slice(0, MAX_SEARCHES), match: 'full', cut: searches.length > MAX_SEARCHES, isAbout: saysAny(words) };
}

/** Lines read of each place for a search with a diet, since some do not state it. Of what kind of dish a line is only the index knows, so those filters read more; words too, since the catalog also finds them in descriptions. */
export const linesReadPerPlace = (state: SearchState): number => (state.q || state.cat.length || state.bebida.length || state.cocina.length || state.rareza ? 20 : 5);

/** Filters a line answers by itself: delivery mode, direct-order contact, and diet from the menu's own words. */
export function matchesLineFilters(hit: ProductHit, state: SearchState): boolean {
  return matchesDeliveryFilters(hit, state) && statesDiets(hit.product, state.dieta);
}

/** How it can be ordered: delivery mode and direct-order contact. */
export function matchesDeliveryFilters(hit: ProductHit, state: Pick<SearchState, 'entrega' | 'directo'>): boolean {
  // Checked on the page's rows, not on a pool: measured 2026-12-21, 1,573 of 1,582 app branches list a delivery mode.
  if (state.entrega && appHandover(hit.vendor.deliveryMethods)?.delivery !== true) return false;
  if (state.directo && !acceptsDirectOrders(hit.vendor)) return false;
  return true;
}

/** Filters checked on each row of a search with words: the line's own, then type, cuisine and rarity from the index. */
export function matchesPostFilters(hit: ProductHit, state: SearchState): boolean {
  return matchesLineFilters(hit, state) && matchesDishFilters(hitRef(hit), state);
}

/** Type, cuisine and rarity of the dish a menu line is, from the index; a line it does not know passes only when none is asked for. */
export function matchesDishFilters(line: LineRef, state: SearchState): boolean {
  if (!state.cat.length && !state.bebida.length && !state.cocina.length && !state.rareza) return true;
  const dish = dishOfProduct(line);
  if (!dish) return false;
  return matchesKinds(dish, state.cat, state.bebida) && matchesCuisine(dish.cuisine, state.cocina) && (!state.rareza || dish.rarity >= Number(state.rareza));
}
