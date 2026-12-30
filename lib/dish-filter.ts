import { fitsDiets } from './diet-fit';
import { price } from './format';
import { manyOf, readableQuery } from './search';
import {
  CATEGORIES,
  CUISINES,
  DIETS,
  DIET_SLUGS,
  DRINK_TYPES,
  NON_DISH_CATEGORIES,
  type CategorySlug,
  type CuisineSlug,
  type DietSlug,
  type DrinkTypeSlug,
  type Rarity,
} from './taxonomy/schema';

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
  /** Diets it may be of without its menus saying so. */
  ask?: DietSlug[];
  vendors: number;
  /** Places that name it and price it nowhere, on top of `vendors`. */
  unpriced?: number;
  /** How many variants of it have a page (a base dish: "Empanadas"). */
  variants: number;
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
  /** Diets its menu lines state or may be of: all of them. */
  dieta: DietSlug[];
  /** Market median at most this many pesos. */
  max?: number;
  foto: boolean;
  orden?: ExplorerSort;
}

export const EMPTY_FILTERS: ExplorerFilters = { bebida: [], cocina: [], cat: [], dieta: [], foto: false };

const LIST_KEYS = ['bebida', 'cocina', 'cat', 'dieta'] as const;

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
    dieta: manyOf(query.getAll('dieta'), DIETS),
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

export function activeExplorerCount(filters: ExplorerFilters): number {
  return (['que', 'bebida', 'cocina', 'cat', 'rareza', 'pedir', 'dieta', 'max', 'foto'] as const).filter((key) => applied(filters, key)).length;
}

/** The filters with nothing applied and the order kept. Replace the state with it: merged over it, the choices EMPTY_FILTERS leaves out would stay. */
export function withoutFilters(filters: ExplorerFilters): ExplorerFilters {
  return { ...EMPTY_FILTERS, orden: filters.orden };
}

export interface ExplorerChip {
  key: string;
  label: string;
  /** One of the quick pills shows it too, where they are in view. */
  quick: boolean;
  /** What to change to take this value out and keep the rest. */
  remove: Partial<ExplorerFilters>;
}

/** Everything chosen, one removable chip per value, so the page says what narrows the list with the panel closed. */
export function explorerChips(filters: ExplorerFilters): ExplorerChip[] {
  const chips: ExplorerChip[] = [];
  const add = (key: string, label: string, remove: Partial<ExplorerFilters>, quick = false) => chips.push({ key, label, quick, remove });
  if (filters.que) add('que', `Solo ${EXPLORER_KINDS[filters.que].toLowerCase()}`, { que: undefined }, true);
  if (filters.rareza) add('rareza', EXPLORER_RARITIES[filters.rareza], { rareza: undefined }, true);
  if (filters.pedir) add('pedir', EXPLORER_CHANNELS[filters.pedir], { pedir: undefined }, true);
  for (const value of filters.cat) add(`cat-${value}`, CATEGORIES[value], { cat: filters.cat.filter((item) => item !== value) });
  for (const value of filters.cocina) add(`cocina-${value}`, CUISINES[value], { cocina: filters.cocina.filter((item) => item !== value) });
  for (const value of filters.bebida) add(`bebida-${value}`, DRINK_TYPES[value], { bebida: filters.bebida.filter((item) => item !== value) });
  if (filters.max) add('max', `Hasta ${price(filters.max)}`, { max: undefined });
  for (const value of filters.dieta) add(`dieta-${value}`, DIETS[value], { dieta: filters.dieta.filter((item) => item !== value) }, true);
  if (filters.foto) add('foto', 'Con foto', { foto: false });
  return chips;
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
      fitsDiets(dish, filters.dieta) &&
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

/** A filter a page can leave out because the page itself already fixes it. */
export type ExplorerFacet = 'cocina' | 'cat' | 'rareza' | 'bebida' | 'dieta';

/** The choices worth offering for a list; an empty one means the filter is not shown. */
export interface ExplorerFacets {
  kinds: ExplorerKind[];
  rarities: ExplorerRarity[];
  channels: ExplorerChannel[];
  categories: { value: CategorySlug; count: number }[];
  cuisines: { value: CuisineSlug; count: number }[];
  drinkTypes: { value: DrinkTypeSlug; count: number }[];
  diets: { value: DietSlug; count: number }[];
}

export function explorerFacets(dishes: readonly ExplorerDish[], hide: readonly ExplorerFacet[] = []): ExplorerFacets {
  /** One value is no choice: everything on the list has it. */
  const choice = <T>(facet: ExplorerFacet, values: T[]): T[] => (hide.includes(facet) || values.length < 2 ? [] : values);
  const food = dishes.filter((dish) => dish.drinkType === null);
  return {
    kinds: food.length > 0 && food.length < dishes.length ? (Object.keys(EXPLORER_KINDS) as ExplorerKind[]) : [],
    rarities: choice(
      'rareza',
      (Object.keys(EXPLORER_RARITIES) as ExplorerRarity[]).filter((value) => dishes.some((dish) => dish.rarity === Number(value))),
    ),
    channels: channelChoices(dishes),
    categories: choice(
      'cat',
      facetValues(dishes, 'category').filter(({ value }) => !NON_DISH_CATEGORIES.has(value)),
    ),
    cuisines: choice('cocina', facetValues(food, 'cuisine')),
    drinkTypes: choice('bebida', facetValues(dishes, 'drinkType')),
    // One diet is a choice: hardly any dish has it.
    diets: hide.includes('dieta')
      ? []
      : DIET_SLUGS.map((value) => ({ value, count: dishes.filter((dish) => fitsDiets(dish, [value])).length })).filter(({ count }) => count > 0 && count < dishes.length),
  };
}
