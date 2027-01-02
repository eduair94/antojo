import type { ProductSort } from './catalog';
import { searchMeaning } from './search-meaning';
import { APTO_LABEL } from './diet-pages';
import { askedFood } from './search-phrase';
import { CATEGORIES, CUISINES, DIETS, DRINK_TYPES, type CategorySlug, type CuisineSlug, type DietSlug, type DrinkTypeSlug } from './taxonomy/schema';
import { priceFilter, searchWords } from './text';

/**
 * The /buscar URL model: every filter is a query parameter, so a search is a
 * plain link that can be shared, bookmarked and rendered on the server.
 * Pure functions only, no catalog calls.
 */

/** Where a search with no place looks: picking it is the same as picking nothing, so it never gets a removable chip. */
export const DEFAULT_ZONE = 'montevideo';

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
 * place, diet and the everyday options stay in view; exact radius and pieces
 * per line stay folded until the visitor asks.
 */
export const ADVANCED_FILTERS = ['radio', 'unidades'] as const satisfies readonly (keyof SearchState)[];

/** How many folded filters are applied: the folded section opens when there is any. */
export function advancedCount(state: SearchState): number {
  return ADVANCED_FILTERS.filter((key) => state[key] !== undefined).length;
}

export interface SearchState {
  q?: string;
  /** What was typed when `q` keeps only part of it: a cuisine or a diet became a filter ("comida china", "pizza sin gluten"), a question lost its words around the food ("cuánto sale un chivito"), a place its name ("sushi pocitos"). Links do not carry it. */
  said?: string;
  zona?: string;
  /** The food as typed when a zone came with it ("sushi" of "sushi pocitos", inTypedZone): that zone was not chosen. */
  foodTyped?: string;
  lat?: string;
  lng?: string;
  /** The point is the visitor's delivery address: only places within delivery distance. */
  envio: boolean;
  radio?: string;
  min?: number;
  max?: number;
  orden?: Sort;
  unidades?: UnitRange;
  /** Types of food; with kinds of drink, a dish of any of them passes (lib/dish-filter matchesKinds). */
  cat: CategorySlug[];
  /** Kinds of drink: only drinks of those kinds (or the chosen types of food). */
  bebida: DrinkTypeSlug[];
  /** Cuisines: a dish of any of them. */
  cocina: CuisineSlug[];
  rareza?: RarityFilter;
  /** Diets the menu states: a line of all of them. */
  dieta: DietSlug[];
  /** With gluten free: only what is fit for people with coeliac disease (isApto in lib/diet-fit.ts). */
  apto: boolean;
  /** Choices made outside the text box. Editing the words keeps these, even when the words repeated them. */
  dietSelection?: { dieta: DietSlug[]; apto: boolean };
  foto: boolean;
  oferta: boolean;
  /** Only places with a phone or WhatsApp to order from directly. */
  directo: boolean;
  /** Only places where some bank's card has a discount (lib/card-discounts.ts). */
  tarjeta: boolean;
  /** Only places known to deliver: app branches with a delivery mode. Places off the app (own menus) confirm none. */
  entrega: boolean;
  /** The lines shown on a map instead of a list. A view, not a filter: it gets no chip. */
  vista?: 'mapa';
  pagina: number;
}

function one(params: Params, key: string): string | undefined {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

/** A price range typed the wrong way round (min above max) is read the right way. */
function priceRange(min: number | undefined, max: number | undefined): { min?: number; max?: number } {
  return min !== undefined && max !== undefined && min > max ? { min: max, max: min } : { min, max };
}

function oneOf<T extends string>(value: string | undefined, options: Record<T, unknown>): T | undefined {
  return value && Object.hasOwn(options, value) ? (value as T) : undefined;
}

/**
 * A filter that takes several values: `bebida=cervezas,vinos` (what the
 * pages write) or `bebida=cervezas&bebida=vinos` (a form sent without
 * JavaScript). Unknown values drop out; order kept, repeats removed.
 */
export function manyOf<T extends string>(value: string | readonly string[] | null | undefined, options: Record<T, unknown>): T[] {
  const raw = (Array.isArray(value) ? value : [value]).flatMap((item) => (typeof item === 'string' ? item.split(',') : []));
  const kept: T[] = [];
  for (const item of raw) {
    const slug = item.trim();
    if (slug && Object.hasOwn(options, slug) && !kept.includes(slug as T)) kept.push(slug as T);
  }
  return kept;
}

/** The value list without one value, or with it (a chip removed, a pill toggled). */
export function toggled<T extends string>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

/** "Apto celíacos" is a choice inside "Sin gluten": without it there is nothing to narrow. */
export const aptoOf = (dieta: readonly DietSlug[], value: string | null | undefined): boolean => value === '1' && dieta.includes('sin-tacc');

/** A diet tapped, added or taken away; "Apto celíacos" goes away with "Sin gluten". */
export function tapDiet({ dieta, apto }: Pick<SearchState, 'dieta' | 'apto'>, diet: DietSlug): Pick<SearchState, 'dieta' | 'apto'> {
  const next = toggled(dieta, diet);
  return { dieta: next, apto: apto && next.includes('sin-tacc') };
}

/** A typed zone may reveal the diet only after the first pass through the words. */
function withTyped(chosen: Pick<SearchState, 'dieta' | 'apto'>, meaning: ReturnType<typeof searchMeaning>) {
  const typed = meaning && 'dieta' in meaning ? meaning : null;
  const diets = new Set(chosen.dieta);
  if (typed) diets.add(typed.dieta);
  if (typed?.otraDieta) diets.add(typed.otraDieta);
  return { dieta: [...diets], apto: Boolean(typed?.apto) || (chosen.apto && diets.has('sin-tacc')) };
}

export function parseSearch(params: Params): SearchState {
  const radius = one(params, 'radio');
  // A chosen zone beats a remembered point: the form keeps lat/lng hidden
  // and only sends zona when the visitor picks one.
  const zona = one(params, 'zona');
  const lat = zona ? undefined : one(params, 'lat');
  const lng = zona ? undefined : one(params, 'lng');
  const price = priceRange(priceFilter(one(params, 'min')), priceFilter(one(params, 'max')));
  const typed = searchWords(one(params, 'q'));
  const asked = typed ? askedFood(typed) : null;
  const words = asked ?? typed;
  const meaning = words ? searchMeaning(words) : null;
  const dietSelection = { dieta: manyOf(params.dieta, DIETS), apto: one(params, 'apto') === '1' };
  return {
    q: meaning ? meaning.q : words,
    said: meaning || asked ? typed : undefined,
    zona,
    lat,
    lng,
    envio: Boolean(lat && lng) && one(params, 'envio') === '1',
    radio: radius && (RADII as readonly number[]).includes(Number(radius)) ? radius : undefined,
    min: price.min,
    max: price.max,
    orden: oneOf(one(params, 'orden'), SORTS),
    unidades: oneOf(one(params, 'unidades'), UNITS),
    cat: manyOf(params.cat, CATEGORIES),
    bebida: manyOf(params.bebida, DRINK_TYPES),
    // The cuisine just typed takes the place of the ones chosen before.
    cocina: meaning && 'cocina' in meaning ? [meaning.cocina] : manyOf(params.cocina, CUISINES),
    rareza: oneOf(one(params, 'rareza'), RARITIES),
    dietSelection,
    ...withTyped(dietSelection, meaning),
    foto: one(params, 'foto') === '1',
    oferta: one(params, 'oferta') === '1',
    directo: one(params, 'directo') === '1',
    tarjeta: one(params, 'tarjeta') === '1',
    entrega: one(params, 'entrega') === '1',
    vista: one(params, 'vista') === 'mapa' ? 'mapa' : undefined,
    pagina: Math.max(1, Math.min(50, Number(one(params, 'pagina')) || 1)),
  };
}

/**
 * The same search in the place typed with the food ("sushi pocitos"): it takes
 * over from the zone or the address chosen before. An address chosen after
 * typing it wins (`keepPoint`): only the food stays of the words, in the box
 * too, so searching again keeps the address.
 */
export function inTypedZone(state: SearchState, { q, zona }: { q: string; zona: string }, keepPoint = false): SearchState {
  const meaning = searchMeaning(q);
  // In "pizza en Pocitos para celíacos" the first pass already read the restriction.
  // When the box loses the zone it loses those words too, so keep them as filters.
  const beforeZone = { dieta: state.dieta, apto: state.apto || Boolean(state.dietSelection?.apto) };
  const food: SearchState = {
    ...state,
    q: meaning ? meaning.q : q,
    said: state.said ?? state.q,
    foodTyped: q,
    cocina: meaning && 'cocina' in meaning ? [meaning.cocina] : state.cocina,
    ...withTyped(beforeZone, meaning),
  };
  if (keepPoint) return { ...food, said: meaning ? q : undefined, foodTyped: undefined, dietSelection: beforeZone };
  return { ...food, zona, lat: undefined, lng: undefined, envio: false, radio: undefined };
}

/** The whole of what was typed when it may also be the name of a place ("La Pasiva Pocitos", "Pizzas Delivery") and only part of it is searched as food. */
export function typedName(state: SearchState): string | undefined {
  return state.said && (state.foodTyped || askedFood(state.said)) ? state.said : undefined;
}

/** Filters the catalog cannot apply: they are read from the dish index after the search. */
export function hasDishFilters(state: SearchState): boolean {
  return Boolean(state.cat.length || state.bebida.length || state.cocina.length || state.rareza || state.dieta.length);
}

/**
 * A search with no words but a type of food or drink, a cuisine or a rarity:
 * the catalog has no words to look for, so the lines come from the matching
 * dishes' own searches (kindLines), not from the newest lines filtered after.
 * A diet is written in the menus, so it has words of its own (lineSearches).
 */
export function searchesByKind(state: SearchState): boolean {
  return !state.q && state.dieta.length === 0 && hasDishFilters(state);
}

/** Filters applied to the rows after the search (dish index, direct-order contacts, card discounts): results are not paged then. */
export function hasPostFilters(state: SearchState): boolean {
  return hasDishFilters(state) || state.directo || state.tarjeta;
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

/** Query string with list commas left readable (`bebida=cervezas,vinos`, not `%2C`): commas are valid in a query. */
export function readableQuery(params: URLSearchParams): string {
  return params.toString().replace(/%2C/gi, ',');
}

/** Orders a visitor can choose, for the select beside "Filtros": the nearest first needs a point to measure from. */
export function sortOptions(hasPoint: boolean): { value: Sort; label: string }[] {
  return (Object.keys(SORTS) as Sort[]).filter((key) => key !== 'distance' || hasPoint).map((value) => ({ value, label: SORTS[value] }));
}

type HrefValue = string | number | boolean | readonly string[] | undefined;

type SearchOverrides = Partial<Record<keyof SearchState, HrefValue>>;

/**
 * The state plus overrides as query parameters, for links and the hidden
 * fields of a form; undefined, false or an empty list removes a parameter.
 * The page number only stays when it is asked for: another search starts at the first.
 */
export function searchFields(state: Partial<SearchState>, overrides: SearchOverrides = {}): Record<string, string> {
  const merged: Record<string, HrefValue> = {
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
    apto: state.apto,
    foto: state.foto,
    oferta: state.oferta,
    directo: state.directo,
    tarjeta: state.tarjeta,
    entrega: state.entrega,
    orden: state.orden,
    vista: state.vista,
    ...overrides,
  };
  if (!('pagina' in overrides)) merged.pagina = undefined;
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === false || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length > 0) fields[key] = value.join(',');
      continue;
    }
    fields[key] = value === true ? '1' : String(value);
  }
  return fields;
}

/** The hidden fields of the search box. A filter that was typed in it stays out: the box still says it, and other words must take its place. */
export function searchBoxFields(state: SearchState): Record<string, string> {
  const typed = state.said ? searchMeaning(state.foodTyped ?? askedFood(state.said) ?? state.said) : null;
  const chosen = state.dietSelection ?? state;
  const keepApto = state.apto && chosen.apto;
  return searchFields(state, {
    q: undefined,
    ...(state.foodTyped ? { zona: undefined } : {}),
    ...(typed && 'cocina' in typed ? { cocina: undefined } : {}),
    dieta: keepApto && !chosen.dieta.includes('sin-tacc') ? [...chosen.dieta, 'sin-tacc'] : chosen.dieta,
    apto: keepApto,
  });
}

/** /buscar link with the current state plus overrides (see `searchFields`). */
export function searchHref(state: Partial<SearchState>, overrides: SearchOverrides = {}): string {
  const query = readableQuery(new URLSearchParams(searchFields(state, overrides)));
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
  if (state.lat && state.lng)
    add('lat', state.envio ? 'Envío a tu dirección' : state.vista ? 'Zona del mapa' : 'Cerca tuyo', {
      lat: undefined,
      lng: undefined,
      envio: undefined,
      // The radius of a zone of the map came with it: it is the size of what was in view.
      ...(state.vista && !state.envio ? { radio: undefined } : {}),
    });
  else if (state.zona && placeLabel) add('zona', placeLabel);
  if (state.radio) add('radio', `${state.radio} km`);
  if (state.min) add('min', `Desde $${state.min}`);
  if (state.max) add('max', `Hasta $${state.max}`);
  if (state.unidades) add('unidades', UNITS[state.unidades].label);
  // One chip per chosen value; removing it keeps the others.
  for (const slug of state.cat) add('cat', CATEGORIES[slug], { cat: toggled(state.cat, slug) });
  for (const slug of state.bebida) add('bebida', DRINK_TYPES[slug], { bebida: toggled(state.bebida, slug) });
  for (const slug of state.cocina) add('cocina', `Cocina ${CUISINES[slug].toLowerCase()}`, { cocina: toggled(state.cocina, slug) });
  if (state.rareza) add('rareza', RARITIES[state.rareza]);
  for (const slug of state.dieta) add('dieta', DIETS[slug], tapDiet(state, slug));
  if (state.apto) add('apto', APTO_LABEL);
  if (state.foto) add('foto', 'Con foto');
  if (state.oferta) add('oferta', 'Con descuento');
  if (state.directo) add('directo', 'Pedido directo');
  if (state.tarjeta) add('tarjeta', 'Descuento con tarjeta');
  if (state.entrega) add('entrega', 'Con delivery');
  return items;
}
