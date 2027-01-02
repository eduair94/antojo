/**
 * The /mapa model: its URL (every filter is a query parameter, so a map is a
 * link that can be shared), the pins made from catalog answers, and the
 * filters the browser applies to the pins it already has. Pure, tested in
 * tests/map.test.ts.
 */
import { DELIVERY_RADIUS_KM, inUruguay } from './addresses';
import type { Location, Place, PlaceProductHit, ProductHit, Vendor, Zone } from './catalog';
import { distanceMeters, fixMojibake } from './contact-match';
import { appHandover } from './delivery';
import { isApto } from './diet-fit';
import type { KitchenOf } from './diet-lines';
import type { Place as SearchPlace } from './location';
import { discountPct, rowPrice, type OfferFilters, type OfferRow } from './offer-table';
import { aptoOf, manyOf, readableQuery, type SearchState } from './search';
import { lineDiets, type LineDiets } from './taxonomy/diets';
import { DIETS, type DietSlug } from './taxonomy/schema';
import { priceFilter, searchWords } from './text';

type Params = Record<string, string | string[] | undefined>;

/** 20 km is for the countryside, where the nearest places are far apart (10 km around Canelón Chico holds 19 places, 20 km 592). */
export const MAP_RADII = [1, 2, 3, 5, 10, 20] as const;
export type Radius = (typeof MAP_RADII)[number];

/** Where the map opens without a point: Montevideo's centre (Plaza Independencia, a little east). */
export const MONTEVIDEO_POINT = { lat: -34.9058, lng: -56.164 } as const;

export const MAP_ORDERS = { cerca: 'Más cerca', barato: 'Más barato' } as const;
export type MapOrder = keyof typeof MAP_ORDERS;

export const MAP_MODES = { delivery: 'Delivery', retiro: 'Retiro en el local' } as const;
export type MapMode = keyof typeof MAP_MODES;

/** One-tap price ceilings. */
export const MAP_MAX_PRICES = [300, 500, 800] as const;

export interface MapState {
  /** Words typed by the visitor. */
  q?: string;
  /** A dish or drink page slug: the map searches that dish the way its page does. */
  plato?: string;
  /** Diets the line's menu states, all of them; without a dish, every place with such a line. */
  dieta: DietSlug[];
  /** With gluten free: only what is fit for people with coeliac disease (isApto in lib/diet-fit.ts). */
  apto: boolean;
  /** No dish: every place to eat around the point, with a menu or without one. */
  lugares: boolean;
  lat: number;
  lng: number;
  /** The point came from the link (the visitor's location, address or a moved map), not the default. */
  located: boolean;
  radio: Radius;
  orden: MapOrder;
  max?: number;
  modo?: MapMode;
  oferta: boolean;
  directo: boolean;
  abierto: boolean;
}

export interface MapPin extends LineDiets {
  /** 'app:<branch id>' for a delivery-app branch, 'carta:<Google id>' for a place on Google Maps (its own menu, or none). */
  id: string;
  /** 'lugar': a place shown for itself (no dish searched), priced or not. */
  source: 'app' | 'carta' | 'lugar';
  name: string;
  lat: number;
  lng: number;
  /** Cheapest price of the dish at this place (UYU): the lower of the app's and its own menu's. Null for a 'lugar' pin. */
  price: number | null;
  /** The app's price for that line, when `price` is the lower one from the place's own menu; null otherwise. */
  appPrice: number | null;
  /** The menu line that has that price; for a 'lugar' pin, what kind of place it is. */
  product: string;
  /** A 'lugar' pin's place has a menu with prices here (its own or on a delivery app). */
  hasMenu?: boolean;
  /** Metres from the searched point, when known. */
  distance: number | null;
  rating: number | null;
  href: string;
  image: string | null;
  /** Takes orders by phone or WhatsApp. */
  direct: boolean;
  /** Google Maps was searched for the place and has no phone for it; absent otherwise. */
  noPhone?: true;
  /** The app lists a delivery mode; null when no source says. */
  delivery: boolean | null;
  /** The app lists pickup; null when no source says. */
  pickup: boolean | null;
  /** Best discount among its lines, in percent. */
  discount: number | null;
}

function one(params: Params, key: string): string | undefined {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

function isRadius(value: number): value is Radius {
  return (MAP_RADII as readonly number[]).includes(value);
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function parseMapState(params: Params): MapState {
  const plato = one(params, 'plato');
  const words = searchWords(one(params, 'q')?.replace(/\s+/g, ' '));
  const dish = plato && /^[a-z0-9-]{1,100}$/.test(plato) ? plato : undefined;
  const dieta = manyOf(params.dieta, DIETS);
  const lat = Number(one(params, 'lat'));
  const lng = Number(one(params, 'lng'));
  const located = Number.isFinite(lat) && Number.isFinite(lng) && one(params, 'lat') !== undefined && one(params, 'lng') !== undefined && inUruguay(lat, lng);
  const radio = Number(one(params, 'radio'));
  const orden = one(params, 'orden');
  const modo = one(params, 'modo');
  // A dish or a diet asked for wins. Places alone have no price or handover controls.
  const lugares = !words && !dish && dieta.length === 0 && one(params, 'lugares') === '1';
  return {
    q: words,
    plato: dish,
    dieta,
    apto: aptoOf(dieta, one(params, 'apto')),
    lugares,
    // About 10 m: nearby searches share the catalog cache, and the link stays short.
    lat: located ? round4(lat) : MONTEVIDEO_POINT.lat,
    lng: located ? round4(lng) : MONTEVIDEO_POINT.lng,
    located,
    radio: isRadius(radio) ? radio : (DELIVERY_RADIUS_KM as Radius),
    orden: orden && orden in MAP_ORDERS ? (orden as MapOrder) : 'cerca',
    max: lugares ? undefined : priceFilter(one(params, 'max')),
    modo: !lugares && modo && modo in MAP_MODES ? (modo as MapMode) : undefined,
    oferta: !lugares && one(params, 'oferta') === '1',
    directo: one(params, 'directo') === '1',
    abierto: one(params, 'abierto') === '1',
  };
}

/** The link for a map state. Defaults stay out; the point only when it is the visitor's (rounded to about 10 m). */
export function mapHref(state: Partial<MapState>, base = '/mapa'): string {
  const params = new URLSearchParams();
  if (state.plato) params.set('plato', state.plato);
  else if (state.q) params.set('q', state.q);
  else if (state.lugares && !state.dieta?.length) params.set('lugares', '1');
  if (state.dieta?.length) params.set('dieta', state.dieta.join(','));
  if (state.apto) params.set('apto', '1');
  if (state.located && state.lat !== undefined && state.lng !== undefined) {
    params.set('lat', state.lat.toFixed(4).replace(/\.?0+$/, ''));
    params.set('lng', state.lng.toFixed(4).replace(/\.?0+$/, ''));
  }
  if (state.radio && state.radio !== DELIVERY_RADIUS_KM) params.set('radio', String(state.radio));
  if (state.orden && state.orden !== 'cerca') params.set('orden', state.orden);
  if (state.max) params.set('max', String(state.max));
  if (state.modo) params.set('modo', state.modo);
  if (state.oferta) params.set('oferta', '1');
  if (state.directo) params.set('directo', '1');
  if (state.abierto) params.set('abierto', '1');
  const query = readableQuery(params);
  return query ? `${base}?${query}` : base;
}

/** Old tabs send oferta but need all the pins to turn it off locally. Only new tabs request sale lines specifically. */
export function mapApiHref(state: MapState): string {
  return mapHref(state, '/api/mapa') + (state.oferta ? '&soloOfertas=1' : '');
}

export function parseMapRequest(params: URLSearchParams): MapState {
  return parseMapState({ ...Object.fromEntries(params), oferta: params.get('soloOfertas') ?? undefined });
}

/** A chosen area wins over a saved address. A search without a point or explicit zone leaves the map free to use it. */
export function areaMapHref(state: Partial<MapState>, location: Location, zone?: Zone): string {
  const { lat, lng } = zone ?? location;
  const { radiusKm } = location;
  return mapHref({ ...state, lat, lng, located: lat != null && lng != null, radio: radiusKm && isRadius(radiusKm) ? radiusKm : undefined });
}

/** Carry across the filters shared by the search results and the map. */
export function searchMapHref(state: SearchState, { location, zone }: SearchPlace): string {
  const { q, dieta, apto, max, oferta, directo, entrega, orden } = state;
  return areaMapHref({ q, dieta, apto, max, oferta, directo, modo: entrega ? 'delivery' : undefined, orden: orden === 'price_asc' ? 'barato' : 'cerca' }, location, zone);
}

/** The table can switch from a barrio to the visitor's address. Let the map read that address locally. */
export function offerMapHref(href: string, filters: OfferFilters, hasAddress: boolean): string {
  const { plato, lat, lng, located, radio } = parseMapState(Object.fromEntries(new URLSearchParams(href.split('?')[1])));
  const { dieta, apto, max, oferta, directo, entrega, orden } = filters;
  const area = filters.cerca && hasAddress ? {} : { lat, lng, located, radio };
  return mapHref({ plato, ...area, dieta, apto, max, oferta, directo, modo: entrega === 'delivery' ? 'delivery' : undefined, orden: orden === 'precio' ? 'barato' : 'cerca' });
}

/** Whether there is something to look for: a dish, a diet, or every place around. */
export const hasMapSearch = (state: MapState): boolean => Boolean(state.q || state.plato || state.lugares || state.dieta.length);

/** True when nothing but the default view is asked for (what search engines may index). */
export function isPlainMap(params: Params): boolean {
  return Object.values(params).every((value) => value === undefined);
}

/**
 * One pin per place: its cheapest line of the dish. Lines without a point or
 * a price are left out, and so are own-site menus priced in dollars (Punta del
 * Este), which a peso price tag would misstate. `ownPrice` answers what the
 * place's own menu charges for an app line (null when it does not list it):
 * the pin then carries the lower of the two. `kitchenOf`: only for a list
 * of gluten-free food, what each business warns.
 */
export function pinsFromHits(
  hits: ProductHit[],
  placeHits: PlaceProductHit[],
  {
    direct,
    noPhone,
    placeHref,
    ownPrice,
    kitchenOf,
  }: {
    direct: (vendor: Vendor) => boolean;
    noPhone?: (vendor: Vendor) => boolean;
    placeHref: (place: Place) => string;
    ownPrice?: (hit: ProductHit) => number | null;
    kitchenOf?: KitchenOf;
  },
): MapPin[] {
  const pins = new Map<string, MapPin>();
  const dietsOf = (hit: ProductHit | PlaceProductHit) => {
    const kitchen = kitchenOf?.(hit);
    return { ...lineDiets(hit.product), ...(kitchen ? { kitchen } : {}) };
  };
  const keep = (next: MapPin) => {
    const current = pins.get(next.id);
    if (!current) return pins.set(next.id, next);
    const discount = Math.max(current.discount ?? 0, next.discount ?? 0) || null;
    pins.set(next.id, (next.price ?? Infinity) < (current.price ?? Infinity) ? { ...next, discount } : { ...current, discount });
  };
  for (const hit of hits) {
    const { product, vendor } = hit;
    if (vendor.lat == null || vendor.lng == null || product.price == null || product.price <= 0) continue;
    const handover = appHandover(vendor.deliveryMethods);
    const own = ownPrice?.(hit) ?? null;
    const cheaperOwn = own != null && own < product.price;
    keep({
      id: `app:${vendor.id}`,
      source: 'app',
      name: vendor.name ? fixMojibake(vendor.name) : 'Local sin nombre',
      lat: vendor.lat,
      lng: vendor.lng,
      price: cheaperOwn ? own : product.price,
      appPrice: cheaperOwn ? product.price : null,
      product: product.name,
      distance: vendor.distanceMeters,
      rating: vendor.rating,
      href: `/local/${vendor.id}`,
      image: product.image ?? vendor.logo,
      direct: direct(vendor),
      ...(noPhone?.(vendor) ? { noPhone: true as const } : {}),
      delivery: handover?.delivery ?? null,
      pickup: handover?.pickup ?? null,
      discount: product.discountPct && product.discountPct > 0 ? product.discountPct : null,
      ...dietsOf(hit),
    });
  }
  for (const hit of placeHits) {
    const { product, place } = hit;
    if (!place || product.currency !== 'UYU' || !(product.price > 0)) continue;
    keep({
      id: `carta:${place.id}`,
      source: 'carta',
      name: place.name,
      lat: place.lat,
      lng: place.lng,
      price: product.price,
      appPrice: null,
      product: product.name,
      distance: place.distanceMeters,
      rating: place.rating,
      href: placeHref(place),
      image: product.image ?? null,
      direct: Boolean(place.phone),
      ...(place.phone ? {} : { noPhone: true as const }),
      delivery: null,
      pickup: null,
      discount: null,
      ...dietsOf(hit),
    });
  }
  return [...pins.values()];
}

/**
 * One pin per place to eat around the point, with a menu or without one (the
 * map without a dish). Its tag says whether the place has a menu with prices
 * here: on a delivery app or its own (website, Instagram).
 */
export function pinsFromPlaces(places: Place[], { placeHref, kindLabel }: { placeHref: (place: Place) => string; kindLabel: (place: Place) => string }): MapPin[] {
  return places.map((place) => ({
    id: `carta:${place.id}`,
    source: 'lugar' as const,
    name: place.name,
    lat: place.lat,
    lng: place.lng,
    price: null,
    appPrice: null,
    product: place.category ?? kindLabel(place),
    hasMenu: place.vendorIds.length > 0 || (place.menuItems ?? 0) > 0,
    distance: place.distanceMeters,
    rating: place.rating,
    href: placeHref(place),
    image: null,
    direct: Boolean(place.phone),
    ...(place.phone ? {} : { noPhone: true as const }),
    delivery: null,
    pickup: null,
    discount: null,
  }));
}

/**
 * A list of lines as pins: one per place, with its cheapest line, so a map
 * shows the places of the list it replaces. `rowOf` answers the line of a pin.
 * `unplaced`: places without a point, which no map can show.
 */
export function pinsFromRows(rows: readonly OfferRow[]): { pins: MapPin[]; rowOf: ReadonlyMap<string, OfferRow>; unplaced: number } {
  const rowOf = new Map<string, OfferRow>();
  const unplaced = new Set<string>();
  for (const row of rows) {
    if (row.lat == null || row.lng == null) {
      unplaced.add(row.vendorId);
      continue;
    }
    const current = rowOf.get(row.vendorId);
    if (!current || rowPrice(row) < rowPrice(current)) rowOf.set(row.vendorId, row);
  }
  const pins = [...rowOf.values()].map((row): MapPin => ({
    id: row.vendorId,
    source: row.source,
    name: row.vendor ?? 'Local sin nombre',
    lat: row.lat!,
    lng: row.lng!,
    price: rowPrice(row),
    appPrice: null,
    product: row.product,
    distance: row.distanceMeters,
    rating: row.rating,
    href: row.href,
    image: row.image,
    direct: row.direct,
    delivery: row.delivers,
    pickup: null,
    discount: discountPct(row) || null,
  }));
  return { pins, rowOf, unplaced: [...unplaced].filter((id) => !rowOf.has(id)).length };
}

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

const median = (sorted: readonly number[]): number => sorted[Math.floor(sorted.length / 2)];

/** Points this near the middle of the list are always in view. */
const FRAME_KM = 6;

/** So few that all of them are in view, wherever they are. */
const FRAME_ALL = 4;

/**
 * The box a map opens with: where at least half of the points are, and what is
 * around them. A dish sold all over the country by 351 places, 224 of them
 * near Montevideo, opens on Montevideo, where its prices can be read; the
 * others are a pinch away. One with no such place opens on the country.
 */
export function pinsFrame(points: readonly { lat: number; lng: number }[]): Bounds | null {
  if (points.length === 0) return null;
  const ascending = (values: number[]) => values.sort((a, b) => a - b);
  const middle = { lat: median(ascending(points.map(({ lat }) => lat))), lng: median(ascending(points.map(({ lng }) => lng))) };
  const away = points.map((point) => distanceMeters(middle, point) / 1000);
  const reach = points.length <= FRAME_ALL ? Infinity : Math.max(FRAME_KM, median(ascending([...away])) * 2);
  const shown = points.filter((_, index) => away[index] <= reach);
  return {
    west: Math.min(...shown.map(({ lng }) => lng)),
    south: Math.min(...shown.map(({ lat }) => lat)),
    east: Math.max(...shown.map(({ lng }) => lng)),
    north: Math.max(...shown.map(({ lat }) => lat)),
  };
}

/** Room a chosen pin keeps under it on a map that is mostly covered. */
const PIN_ROOM = 40;

/** What covers the foot of a map, cut to the map's height: on a short phone the place's card would push its pin out at the top. */
export function paddingWithin<P extends { top: number; bottom: number }>(padding: P, height: number): P {
  return { ...padding, bottom: Math.min(padding.bottom, Math.max(0, height - padding.top - PIN_ROOM)) };
}

/** A pin's tag on the map: its price, or for a place shown for itself whether it has a menu. */
export function pinLabel(pin: Pick<MapPin, 'price' | 'hasMenu'>, formatPrice: (value: number) => string): string {
  if (pin.price != null) return formatPrice(pin.price);
  return pin.hasMenu ? 'Carta' : 'Sin carta';
}

/**
 * The pins that pass the browser-side filters. With "abierto" on, `open`
 * answers per pin id: true, false, null when the place publishes no hours,
 * absent when its hours were not read (yet, or beyond the nearest the map
 * reads). Neither kind is shown as open; each is counted apart.
 */
export function filterPins(pins: MapPin[], state: MapState, open?: ReadonlyMap<string, boolean | null>): { pins: MapPin[]; unknownHours: number; unread: number } {
  let unknownHours = 0;
  let unread = 0;
  const kept = pins.filter((pin) => {
    // A change of diet reaches the controls before the new pins arrive.
    if (state.apto && !isApto(pin)) return false;
    // A 'lugar' pin has no price: price filters do not apply to it.
    if (state.max && pin.price != null && pin.price > state.max) return false;
    if (state.oferta && !pin.discount) return false;
    if (state.directo && !pin.direct) return false;
    if (state.modo === 'delivery' && pin.delivery !== true) return false;
    if (state.modo === 'retiro' && pin.pickup !== true) return false;
    if (state.abierto) {
      if (!open?.has(pin.id)) {
        unread++;
        return false;
      }
      const answer = open.get(pin.id);
      if (answer == null) {
        unknownHours++;
        return false;
      }
      return answer;
    }
    return true;
  });
  return { pins: kept, unknownHours, unread };
}

export function sortPins(pins: MapPin[], orden: MapOrder): MapPin[] {
  const byDistance = (a: MapPin, b: MapPin) => (a.distance ?? Infinity) - (b.distance ?? Infinity);
  const byPrice = (a: MapPin, b: MapPin) => (a.price ?? Infinity) - (b.price ?? Infinity);
  return [...pins].sort(orden === 'barato' ? (a, b) => byPrice(a, b) || byDistance(a, b) : (a, b) => byDistance(a, b) || byPrice(a, b));
}

/** The search radius for a map view: the smallest that covers most of it (70 % of centre-to-corner), at most 10 km (20 only when picked). */
export function radiusForView(center: { lat: number; lng: number }, corner: { lat: number; lng: number }): Radius {
  const km = (distanceMeters(center, corner) / 1000) * 0.7;
  return MAP_RADII.find((radius) => radius >= km && radius <= 10) ?? 10;
}

/** Names of the filters in use, for analytics (never values). */
export function activeFilters(state: MapState): string[] {
  const names: string[] = [];
  if (state.max) names.push('max');
  if (state.modo) names.push('modo');
  if (state.oferta) names.push('oferta');
  if (state.directo) names.push('directo');
  if (state.abierto) names.push('abierto');
  if (state.dieta.length) names.push('dieta');
  if (state.apto) names.push('apto');
  return names;
}

/** Most pins one hours request may ask about (the browser batches by it, the route refuses more). */
export const HOURS_BATCH = 30;

/**
 * Whether the selected delivery address should move the map. `seen` is the
 * address id the map last saw (undefined before the first look). At first the
 * saved address wins unless the link names a point. Later, an explicit choice
 * can recenter even on the same address. A background sync must respect a
 * point chosen on the link or on the map itself.
 */
export function addressMove(
  seen: string | null | undefined,
  address: { id: string } | null,
  linkHasPoint: boolean,
  { restored, moved, chosen }: { restored?: boolean; moved?: boolean; chosen?: boolean } = {},
): { move: boolean; seen: string | null } {
  const id = address?.id ?? null;
  if (!address || (id === seen && !chosen)) return { move: false, seen: id };
  if (seen === undefined || restored) return { move: !linkHasPoint && !moved, seen: id };
  return { move: true, seen: id };
}

export type SearchSubmit = { kind: 'search'; state: MapState } | { kind: 'hint'; message: string };

/**
 * What the search box's button does with what was typed. Two letters or more
 * search that text (a chosen dish or the list of places gives way to it); an
 * empty box repeats the search on screen, which shows the dish only as the
 * placeholder, instead of wiping it; anything else answers with a hint, never
 * with silence.
 */
export function submitSearch(text: string, state: MapState): SearchSubmit {
  const q = text.trim();
  if (q.length >= 2) return { kind: 'search', state: { ...state, q, plato: undefined, lugares: false } };
  if (!q && hasMapSearch(state)) return { kind: 'search', state };
  return { kind: 'hint', message: q ? 'Escribí al menos 2 letras.' : 'Escribí qué querés comer o elegí uno de abajo.' };
}
