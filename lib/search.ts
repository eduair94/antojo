import type { ProductSort } from './catalog';
import { CATEGORIES, CUISINES, DIETS, DRINK_TYPES, type CategorySlug, type CuisineSlug, type DietSlug, type DrinkTypeSlug } from './taxonomy/schema';

/**
 * The /buscar URL model: every filter is a query parameter, so a search is a
 * plain link that can be shared, bookmarked and rendered on the server.
 * Pure functions only, no catalog calls.
 */

export type Params = Record<string, string | string[] | undefined>;

export const SORTS = {
  newest: 'Más recientes',
  price_asc: 'Más barato primero',
  price_desc: 'Más caro primero',
  unit_price_asc: 'Menor precio por unidad',
  unit_price_desc: 'Mayor precio por unidad',
  distance: 'Más cerca primero',
  discount: 'Mayor descuento',
} as const satisfies Partial<Record<ProductSort, string>>;
export type Sort = keyof typeof SORTS;

/** Pieces per line: "x6 empanadas" is 6. */
export const UNITS = {
  '1': { label: 'Una unidad', min: 1, max: 1 },
  '2-5': { label: 'De 2 a 5', min: 2, max: 5 },
  '6-11': { label: 'Media docena o más', min: 6, max: 11 },
  '12+': { label: 'Docena o más', min: 12, max: 100 },
} as const;
export type UnitRange = keyof typeof UNITS;

export const RARITIES = { '2': 'Poco común o más', '3': 'Solo exóticos' } as const;
export type RarityFilter = keyof typeof RARITIES;

export const RADII = [1, 2, 3, 5, 10] as const;

/** Price ceilings offered as one-tap pills above the results. */
export const QUICK_MAX_PRICES = [300, 500, 800] as const;

/**
 * Filters kept behind "Más filtros": the dish (rarity, type, cuisine), price,
 * place and the everyday options stay in view; exact radius, pieces per line
 * and diet stay folded until the visitor asks.
 */
export const ADVANCED_FILTERS = ['radio', 'unidades', 'dieta'] as const satisfies readonly (keyof SearchState)[];

/** How many folded filters are applied: the folded section opens when there is any. */
export function advancedCount(state: SearchState): number {
  return ADVANCED_FILTERS.filter((key) => state[key] !== undefined).length;
}

export interface SearchState {
  q?: string;
  zona?: string;
  lat?: string;
  lng?: string;
  /** The point is the visitor's delivery address: only places within delivery distance. */
  envio: boolean;
  radio?: string;
  min?: number;
  max?: number;
  orden?: Sort;
  unidades?: UnitRange;
  cat?: CategorySlug;
  /** Kind of drink: only drinks of that kind. */
  bebida?: DrinkTypeSlug;
  cocina?: CuisineSlug;
  rareza?: RarityFilter;
  dieta?: DietSlug;
  foto: boolean;
  oferta: boolean;
  /** Only places with a phone or WhatsApp to order from directly. */
  directo: boolean;
  pagina: number;
}

function one(params: Params, key: string): string | undefined {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

function money(value: string | undefined): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : undefined;
}

function oneOf<T extends string>(value: string | undefined, options: Record<T, unknown>): T | undefined {
  return value && Object.hasOwn(options, value) ? (value as T) : undefined;
}

export function parseSearch(params: Params): SearchState {
  const radius = one(params, 'radio');
  // A chosen zone beats a remembered point: the form keeps lat/lng hidden
  // and only sends zona when the visitor picks one.
  const zona = one(params, 'zona');
  const lat = zona ? undefined : one(params, 'lat');
  const lng = zona ? undefined : one(params, 'lng');
  return {
    q: one(params, 'q')?.slice(0, 80),
    zona,
    lat,
    lng,
    envio: Boolean(lat && lng) && one(params, 'envio') === '1',
    radio: radius && (RADII as readonly number[]).includes(Number(radius)) ? radius : undefined,
    min: money(one(params, 'min')),
    max: money(one(params, 'max')),
    orden: oneOf(one(params, 'orden'), SORTS),
    unidades: oneOf(one(params, 'unidades'), UNITS),
    cat: oneOf(one(params, 'cat'), CATEGORIES),
    bebida: oneOf(one(params, 'bebida'), DRINK_TYPES),
    cocina: oneOf(one(params, 'cocina'), CUISINES),
    rareza: oneOf(one(params, 'rareza'), RARITIES),
    dieta: oneOf(one(params, 'dieta'), DIETS),
    foto: one(params, 'foto') === '1',
    oferta: one(params, 'oferta') === '1',
    directo: one(params, 'directo') === '1',
    pagina: Math.max(1, Math.min(50, Number(one(params, 'pagina')) || 1)),
  };
}

/** Filters the catalog cannot apply: they are read from the dish index after the search. */
export function hasDishFilters(state: SearchState): boolean {
  return Boolean(state.cat || state.bebida || state.cocina || state.rareza || state.dieta);
}

/** Filters applied to the rows after the search (dish index, direct-order contacts): results are not paged then. */
export function hasPostFilters(state: SearchState): boolean {
  return hasDishFilters(state) || state.directo;
}

/**
 * The order actually used: distance needs a point. Without a choice, a search
 * with no words lists the newest menu lines; one with words, the nearest or
 * cheapest first.
 */
export function effectiveSort(state: SearchState, hasPoint: boolean): Sort {
  if (state.orden && (state.orden !== 'distance' || hasPoint)) return state.orden;
  if (!state.q) return 'newest';
  return hasPoint ? 'distance' : 'price_asc';
}

/** /buscar link with the current state plus overrides; undefined or false removes a parameter. */
export function searchHref(state: SearchState, overrides: Partial<Record<keyof SearchState, string | number | boolean | undefined>> = {}): string {
  const merged: Record<string, string | number | boolean | undefined> = {
    q: state.q,
    zona: state.zona,
    lat: state.lat,
    lng: state.lng,
    envio: state.envio,
    radio: state.radio,
    min: state.min,
    max: state.max,
    unidades: state.unidades,
    cat: state.cat,
    bebida: state.bebida,
    cocina: state.cocina,
    rareza: state.rareza,
    dieta: state.dieta,
    foto: state.foto,
    oferta: state.oferta,
    directo: state.directo,
    orden: state.orden,
    ...overrides,
  };
  if (!('pagina' in overrides)) merged.pagina = undefined;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === false || value === '') continue;
    params.set(key, value === true ? '1' : String(value));
  }
  const query = params.toString();
  return query ? `/buscar?${query}` : '/buscar';
}

export interface ActiveFilter {
  key: keyof SearchState;
  label: string;
  /** Link to the same search without this filter. */
  removeHref: string;
}

/** Applied filters as removable chips, in the order the form shows them. */
export function activeFilters(state: SearchState, placeLabel: string | undefined): ActiveFilter[] {
  const items: ActiveFilter[] = [];
  const add = (key: keyof SearchState, label: string, overrides: Parameters<typeof searchHref>[1] = { [key]: undefined }) =>
    items.push({ key, label, removeHref: searchHref(state, overrides) });
  if (state.lat && state.lng) add('lat', state.envio ? 'Envío a tu dirección' : 'Cerca tuyo', { lat: undefined, lng: undefined, envio: undefined });
  else if (state.zona && placeLabel) add('zona', placeLabel);
  if (state.radio) add('radio', `${state.radio} km`);
  if (state.min) add('min', `Desde $${state.min}`);
  if (state.max) add('max', `Hasta $${state.max}`);
  if (state.unidades) add('unidades', UNITS[state.unidades].label);
  if (state.cat) add('cat', CATEGORIES[state.cat]);
  if (state.bebida) add('bebida', DRINK_TYPES[state.bebida]);
  if (state.cocina) add('cocina', `Cocina ${CUISINES[state.cocina].toLowerCase()}`);
  if (state.rareza) add('rareza', RARITIES[state.rareza]);
  if (state.dieta) add('dieta', DIETS[state.dieta]);
  if (state.foto) add('foto', 'Con foto');
  if (state.oferta) add('oferta', 'Con descuento');
  if (state.directo) add('directo', 'Pedido directo');
  return items;
}
