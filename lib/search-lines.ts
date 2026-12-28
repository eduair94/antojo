import 'server-only';
import type { ProductHit } from './catalog';
import { acceptsDirectOrders } from './contacts';
import { appHandover } from './delivery';
import { matchesCuisine, matchesKinds } from './dish-filter';
import type { SearchState } from './search';
import { dishOfProduct } from './taxonomy';
import { statedDiets } from './taxonomy/diets';

/** The filters of /buscar that are checked on each line after the catalog answers, shared by the page and by the daily reading of followed searches (lib/follow/read.ts). */

/** Filters a line answers by itself: delivery mode, direct-order contact, and diet from the menu's own words. */
export function matchesLineFilters(hit: ProductHit, state: SearchState): boolean {
  // Checked on the page's rows, not on a pool: measured 2026-12-21, 1,573 of 1,582 app branches list a delivery mode.
  if (state.entrega && appHandover(hit.vendor.deliveryMethods)?.delivery !== true) return false;
  if (state.directo && !acceptsDirectOrders(hit.vendor)) return false;
  return !state.dieta || statedDiets([hit.product.name, hit.product.section, hit.product.description].filter(Boolean).join(' ')).includes(state.dieta);
}

/** Filters checked on each row of a search with words: the line's own, then type, cuisine and rarity from the index. */
export function matchesPostFilters(hit: ProductHit, state: SearchState): boolean {
  if (!matchesLineFilters(hit, state)) return false;
  if (!state.cat.length && !state.bebida.length && !state.cocina.length && !state.rareza) return true;
  const dish = dishOfProduct(hit.product.name);
  if (!dish) return false;
  return matchesKinds(dish, state.cat, state.bebida) && matchesCuisine(dish.cuisine, state.cocina) && (!state.rareza || dish.rarity >= Number(state.rareza));
}
