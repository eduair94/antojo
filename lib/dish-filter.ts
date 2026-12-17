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

export interface ExplorerFilters {
  que?: ExplorerKind;
  /** Kind of drink; implies drinks only. */
  bebida?: DrinkTypeSlug;
  cocina?: CuisineSlug;
  cat?: CategorySlug;
  rareza?: ExplorerRarity;
  dieta?: DietSlug;
  /** Market median at most this many pesos. */
  max?: number;
  foto: boolean;
  orden?: ExplorerSort;
}

/** Filters behind "Filtros avanzados"; cuisine, rarity and order stay in view. */
export const EXPLORER_ADVANCED = ['cat', 'dieta', 'max', 'foto'] as const;

export const EMPTY_FILTERS: ExplorerFilters = { foto: false };

function oneOf<T extends string>(value: string | null, options: Record<T, unknown>): T | undefined {
  return value && Object.hasOwn(options, value) ? (value as T) : undefined;
}

export function parseExplorer(query: URLSearchParams): ExplorerFilters {
  const max = Number(query.get('max'));
  return {
    que: oneOf(query.get('que'), EXPLORER_KINDS),
    bebida: oneOf(query.get('bebida'), DRINK_TYPES),
    cocina: oneOf(query.get('cocina'), CUISINES),
    cat: oneOf(query.get('cat'), CATEGORIES),
    rareza: oneOf(query.get('rareza'), EXPLORER_RARITIES),
    dieta: oneOf(query.get('dieta'), DIETS),
    max: Number.isFinite(max) && max > 0 ? Math.round(max) : undefined,
    foto: query.get('foto') === '1',
    orden: oneOf(query.get('orden'), EXPLORER_SORTS),
  };
}

/** Query string for the filters ('' when none), in a stable order. */
export function explorerQuery(filters: ExplorerFilters): string {
  const params = new URLSearchParams();
  for (const key of ['que', 'bebida', 'cocina', 'cat', 'rareza', 'dieta', 'max', 'orden'] as const) {
    const value = filters[key];
    if (value !== undefined) params.set(key, String(value));
  }
  if (filters.foto) params.set('foto', '1');
  return params.toString();
}

export function advancedExplorerCount(filters: ExplorerFilters): number {
  return EXPLORER_ADVANCED.filter((key) => (key === 'foto' ? filters.foto : filters[key] !== undefined)).length;
}

export function activeExplorerCount(filters: ExplorerFilters): number {
  return advancedExplorerCount(filters) + (['que', 'bebida', 'cocina', 'rareza'] as const).filter((key) => filters[key] !== undefined).length;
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
      (!filters.bebida || dish.drinkType === filters.bebida) &&
      (!filters.cocina || dish.cuisine === filters.cocina) &&
      (!filters.cat || dish.category === filters.cat) &&
      (!filters.rareza || dish.rarity === Number(filters.rareza)) &&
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
