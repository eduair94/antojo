import 'server-only';
import type { ProductHit } from './catalog';
import { acceptsDirectOrders } from './contacts';
import { appHandover } from './delivery';
import { matchesCuisine, matchesKinds } from './dish-filter';
import type { SearchState } from './search';
import { dishOfProduct } from './taxonomy';
import { dietSearches, statesDiets } from './taxonomy/diets';

/** The filters of /buscar that are checked on each line after the catalog answers, shared by the page and by the daily reading of followed searches (lib/follow/read.ts). */

/** Searches of one page at most: four ways to write a diet, in a dish's two spellings. */
const MAX_SEARCHES = 8;

/**
 * What the catalog is asked for: the words and the dish's other spellings, in
 * the products' names; with a diet, those words beside each way menus write
 * the diet ("pizza sin tacc"), also in the section and the description, where
 * most menus say it. Empty when there is nothing to look for.
 */
export function lineSearches(state: Pick<SearchState, 'q' | 'dieta'>, spellings: readonly string[]): { searches: string[]; match: 'name' | 'menu' } {
  const words = state.q ? [state.q, ...spellings] : [];
  if (state.dieta.length === 0) return { searches: words, match: 'name' };
  const searches = words.length > 0 ? words.flatMap((q) => dietSearches(state.dieta, q)) : dietSearches(state.dieta);
  return { searches: searches.slice(0, MAX_SEARCHES), match: 'menu' };
}

/** Filters a line answers by itself: delivery mode, direct-order contact, and diet from the menu's own words. */
export function matchesLineFilters(hit: ProductHit, state: SearchState): boolean {
  // Checked on the page's rows, not on a pool: measured 2026-12-21, 1,573 of 1,582 app branches list a delivery mode.
  if (state.entrega && appHandover(hit.vendor.deliveryMethods)?.delivery !== true) return false;
  if (state.directo && !acceptsDirectOrders(hit.vendor)) return false;
  return statesDiets(hit.product, state.dieta);
}

/** Filters checked on each row of a search with words: the line's own, then type, cuisine and rarity from the index. */
export function matchesPostFilters(hit: ProductHit, state: SearchState): boolean {
  return matchesLineFilters(hit, state) && matchesDishFilters(hit.product.name, state);
}

/** Type, cuisine and rarity of the dish a menu line is, from the index; a line it does not know passes only when none is asked for. */
export function matchesDishFilters(name: string, state: SearchState): boolean {
  if (!state.cat.length && !state.bebida.length && !state.cocina.length && !state.rareza) return true;
  const dish = dishOfProduct(name);
  if (!dish) return false;
  return matchesKinds(dish, state.cat, state.bebida) && matchesCuisine(dish.cuisine, state.cocina) && (!state.rareza || dish.rarity >= Number(state.rareza));
}
