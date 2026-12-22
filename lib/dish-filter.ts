import { manyOf, readableQuery } from './search';
import { CATEGORIES, CUISINES, DIETS, DRINK_TYPES, type CategorySlug, type CuisineSlug, type DietSlug, type DrinkTypeSlug, type Rarity } from './taxonomy/schema';

/**
 * Filters for a list of dishes already on the page (exotic, a category, a
 * cuisine). They run in the browser over a plain list, so the page stays
 * static and cached; the URL query keeps the choice shareable.
 * Pure functions only: no React, no catalog.
 */

/** A dish as the filtered list needs it: card fields plus what the filters read. */
export interface ExplorerDish {
  slug: string;
  name: string;
  category: CategorySlug;
  cuisine: CuisineSlug;
  rarity: Rarity;
  diets: DietSlug[];
  vendors: number;
  /** How many of `vendors` sell it on PedidosYa; the rest only list it on their own menu. */
  appVendors: number;
  /** Somebody delivers it; false: every place is pickup only; null: no source says (own menus). */
  delivers: boolean | null;
  median: number | null;
  illustration: string | null;
  photos: string[];
  /** Kind of drink; null for a dish. */
  drinkType: DrinkTypeSlug | null;
}

export const EXPLORER_SORTS = {
  rareza: 'Más raros primero',
  lugares: 'Más lugares primero',
  precio: 'Más baratos primero',
  nombre: 'Por nombre',
} as const;
export type ExplorerSort = keyof typeof EXPLORER_SORTS;

export const EXPLORER_RARITIES = { '3': 'Exóticos', '2': 'Poco comunes', '1': 'Habituales', '0': 'Clásicos' } as const;
export type ExplorerRarity = keyof typeof EXPLORER_RARITIES;

/** Dishes or drinks, on lists that hold both (exotic). */
export const EXPLORER_KINDS = { platos: 'Platos', bebidas: 'Bebidas' } as const;
export type ExplorerKind = keyof typeof EXPLORER_KINDS;

/**
 * How the dish can be had, one choice: only the delivery app says who
 * delivers, so "off PedidosYa" and "delivered" never hold together.
 */
export const EXPLORER_CHANNELS = { delivery: 'Con delivery', fuera: 'Fuera de PedidosYa' } as const;
export type ExplorerChannel = keyof typeof EXPLORER_CHANNELS;

export function matchesChannel(dish: Pick<ExplorerDish, 'appVendors' | 'delivers'>, channel: ExplorerChannel): boolean {
  return channel === 'delivery' ? dish.delivers === true : dish.appVendors === 0;
}

/** The channels worth offering for a list: the ones that leave some dishes in and some out. */
export function channelChoices(dishes: readonly ExplorerDish[]): ExplorerChannel[] {
  return (Object.keys(EXPLORER_CHANNELS) as ExplorerChannel[]).filter((channel) => {
    const kept = dishes.filter((dish) => matchesChannel(dish, channel)).length;
    return kept > 0 && kept < dishes.length;
  });
}

/**
 * "What to eat or drink" with several choices: a dish passes when its type of
 * food is one of `categories` or its kind of drink one of `drinkTypes`
 * (picking "Pizzas" and "Cervezas" shows both); with neither list, all pass.
 * Shared by /buscar, the dish index search and the browser lists.
 */
export function matchesKinds(
  dish: { category: CategorySlug; drinkType?: DrinkTypeSlug | null },
  categories: readonly CategorySlug[],
  drinkTypes: readonly DrinkTypeSlug[],
): boolean {
  if (categories.length === 0 && drinkTypes.length === 0) return true;
  return categories.includes(dish.category) || (dish.drinkType != null && drinkTypes.includes(dish.drinkType));
}

/** A cuisine filter with several choices: any of them; none chosen, all pass. */
export function matchesCuisine(cuisine: CuisineSlug, cuisines: readonly CuisineSlug[]): boolean {
  return cuisines.length === 0 || cuisines.includes(cuisine);
}

export interface ExplorerFilters {
  que?: ExplorerKind;
  /** Kinds of drink (any of them); implies drinks only unless types of food are chosen too. */
  bebida: DrinkTypeSlug[];
  cocina: CuisineSlug[];
  cat: CategorySlug[];
  rareza?: ExplorerRarity;
  pedir?: ExplorerChannel;
  dieta?: DietSlug;
  /** Market median at most this many pesos. */
  max?: number;
  foto: boolean;
  orden?: ExplorerSort;
}

/** Filters behind "Filtros avanzados"; cuisine, rarity, how to get it and order stay in view. */
export const EXPLORER_ADVANCED = ['cat', 'dieta', 'max', 'foto'] as const;

export const EMPTY_FILTERS: ExplorerFilters = { bebida: [], cocina: [], cat: [], foto: false };

const LIST_KEYS = ['bebida', 'cocina', 'cat'] as const;

function oneOf<T extends string>(value: string | null, options: Record<T, unknown>): T | undefined {
  return value && Object.hasOwn(options, value) ? (value as T) : undefined;
}

export function parseExplorer(query: URLSearchParams): ExplorerFilters {
  const max = Number(query.get('max'));
  return {
    que: oneOf(query.get('que'), EXPLORER_KINDS),
    bebida: manyOf(query.getAll('bebida'), DRINK_TYPES),
    cocina: manyOf(query.getAll('cocina'), CUISINES),
    cat: manyOf(query.getAll('cat'), CATEGORIES),
    rareza: oneOf(query.get('rareza'), EXPLORER_RARITIES),
    pedir: oneOf(query.get('pedir'), EXPLORER_CHANNELS),
    dieta: oneOf(query.get('dieta'), DIETS),
    max: Number.isFinite(max) && max > 0 ? Math.round(max) : undefined,
    foto: query.get('foto') === '1',
    orden: oneOf(query.get('orden'), EXPLORER_SORTS),
  };
}

/** Query string for the filters ('' when none), in a stable order; lists are comma-joined. */
export function explorerQuery(filters: Partial<ExplorerFilters>): string {
  const params = new URLSearchParams();
  for (const key of ['que', 'bebida', 'cocina', 'cat', 'rareza', 'pedir', 'dieta', 'max', 'orden'] as const) {
    const value = filters[key];
    if (Array.isArray(value)) {
      if (value.length > 0) params.set(key, value.join(','));
    } else if (value !== undefined) params.set(key, String(value));
  }
  if (filters.foto) params.set('foto', '1');
  return readableQuery(params);
}

/** Whether one filter is applied: a list counts once, whatever its length. */
function applied(filters: ExplorerFilters, key: keyof ExplorerFilters): boolean {
  const value = filters[key];
  if (key === 'foto') return filters.foto;
  return (LIST_KEYS as readonly string[]).includes(key) ? (value as readonly string[]).length > 0 : value !== undefined;
}

export function advancedExplorerCount(filters: ExplorerFilters): number {
  return EXPLORER_ADVANCED.filter((key) => applied(filters, key)).length;
}

export function activeExplorerCount(filters: ExplorerFilters): number {
  return advancedExplorerCount(filters) + (['que', 'bebida', 'cocina', 'rareza', 'pedir'] as const).filter((key) => applied(filters, key)).length;
}

const COMPARE: Record<ExplorerSort, (a: ExplorerDish, b: ExplorerDish) => number> = {
  rareza: (a, b) => b.rarity - a.rarity || b.vendors - a.vendors,
  lugares: (a, b) => b.vendors - a.vendors || b.rarity - a.rarity,
  // Dishes without a known price go last.
  precio: (a, b) => (a.median ?? Infinity) - (b.median ?? Infinity) || b.vendors - a.vendors,
  nombre: (a, b) => a.name.localeCompare(b.name, 'es'),
};

/** The dishes that pass every filter, ordered; `fallbackSort` applies when the visitor chose none. */
export function filterDishes(dishes: readonly ExplorerDish[], filters: ExplorerFilters, fallbackSort: ExplorerSort): ExplorerDish[] {
  const kept = dishes.filter(
    (dish) =>
      (!filters.que || (filters.que === 'bebidas') === (dish.drinkType !== null)) &&
      matchesKinds(dish, filters.cat, filters.bebida) &&
      matchesCuisine(dish.cuisine, filters.cocina) &&
      (!filters.rareza || dish.rarity === Number(filters.rareza)) &&
      (!filters.pedir || matchesChannel(dish, filters.pedir)) &&
      (!filters.dieta || dish.diets.includes(filters.dieta)) &&
      (!filters.max || (dish.median !== null && dish.median <= filters.max)) &&
      (!filters.foto || dish.photos.length > 0 || dish.illustration !== null),
  );
  return kept.sort(COMPARE[filters.orden ?? fallbackSort]);
}

/** Values of one facet present in the list, most frequent first, so the controls never offer an empty choice. */
export function facetValues<K extends 'cuisine' | 'category' | 'drinkType'>(dishes: readonly ExplorerDish[], key: K): { value: NonNullable<ExplorerDish[K]>; count: number }[] {
  const counts = new Map<NonNullable<ExplorerDish[K]>, number>();
  for (const dish of dishes) {
    const value = dish[key];
    if (value != null) counts.set(value as NonNullable<ExplorerDish[K]>, (counts.get(value as NonNullable<ExplorerDish[K]>) ?? 0) + 1);
  }
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
}
