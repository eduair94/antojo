/**
 * The table of every place and line selling a dish (dish and drink pages).
 * The page loads all the lines once; sorting and filters run in the browser
 * with these rules and mirror into the URL query, like DishExplorer.
 * Pure functions only: no React, no catalog.
 */

import { DELIVERY_RADIUS_KM } from './addresses';
import type { CardSummary } from './card-offers';
import { cardPrice, payPrice, type CardPrice } from './card-price';
import { distanceMeters } from './contact-match';
import { cityName, distance, price } from './format';
import { myDeals } from './my-cards';
import { lowestPrice } from './own-price';
import type { OrderChannels } from './order-channels';
import type { OfferLook } from './photo-insight';
import { aptoOf, manyOf, tapDiet } from './search';
import { fitsDiets, isApto, withDoubts } from './diet-fit';
import { APTO_LABEL } from './diet-pages';
import type { LineDiets } from './taxonomy/diets';
import { DIET_SLUGS, DIETS, type DietSlug } from './taxonomy/schema';

/** One line of a place's menu, as the table shows it. */
export interface OfferRow extends LineDiets {
  /** Unique per line: vendor and product ids. */
  key: string;
  /** 'app': a line of a branch's menu on the delivery app. 'carta': a line of a place's own menu (its website or Instagram) that the app does not have. */
  source: 'app' | 'carta';
  /** A 'carta' row of a place that is also on the app, whose menu there does not show the dish; absent otherwise. */
  onApp?: true;
  /** The place's page on this site (/local/… or /restaurante/…). */
  href: string;
  /** The place: the app branch id, or 'carta:<Google id>' for a row of its own menu. */
  vendorId: string;
  vendor: string | null;
  /** The catalog's id of the line, to say which one is wrong (lib/reports.ts). */
  productId: string;
  product: string;
  /** The app's price; for a 'carta' row, the price on the place's own menu. */
  price: number;
  /** An app row whose place also publishes this line on its own menu: that price (lib/own-price.ts); null otherwise. */
  ownPrice: number | null;
  /** Where that own menu is on this site; null without `ownPrice`. */
  ownHref: string | null;
  /** Price before a discount; null when there is none. */
  originalPrice: number | null;
  /** Pieces when the line sells more than one; null otherwise. */
  units: number | null;
  /** Price per piece when `units` is set. */
  unitPrice: number | null;
  image: string | null;
  observedAt: string;
  street: string | null;
  /** Distance from the page's point (barrio pages) or, in the browser, from the visitor's address; null elsewhere. */
  distanceMeters: number | null;
  /** The branch, so the browser can measure it against the visitor's address. */
  lat: number | null;
  lng: number | null;
  /** True when the app lists a delivery mode, false when pickup only; null when no source says (every own-menu row). */
  delivers: boolean | null;
  city: string | null;
  /** The app's rating (0-5), only when it has votes. */
  rating: number | null;
  /** Takes orders by phone or WhatsApp. */
  direct: boolean;
  /** Ways to order in one tap from the quick view (lib/order-channels.ts). */
  order: OrderChannels;
  /** Google Maps was searched for the place and has no phone for it (lib/phone-search.ts); absent otherwise. */
  noPhone?: true;
  /** What paying with a card takes off at the place (lib/card-discounts.ts), never off `price`; absent when none is known. */
  cards?: CardSummary;
  /** Added in the browser when the visitor chose their cards: whether one of them has a discount here, and the price it makes. */
  mine?: boolean;
  card?: CardPrice;
  /** Added in the browser when the visitor chose a diet: of those to ask about (`ask`), the ones the place's menu states on other lines. */
  menuDiets?: DietSlug[];
  /** What the photo model saw in `image`; null when it has not looked at it yet (or there is no photo). */
  look: OfferLook | null;
}

export const OFFER_SORTS = {
  dieta: 'Lo confirmado primero',
  precio: 'Más barato primero',
  'precio-desc': 'Más caro primero',
  unidad: 'Precio por unidad',
  descuento: 'Mayor descuento',
  cerca: 'Más cerca',
  puntaje: 'Mejor puntuados',
  foto: 'Mejor foto primero',
  reciente: 'Precio más reciente',
  local: 'Local (A a Z)',
} as const;
export type OfferSort = keyof typeof OFFER_SORTS;

/** Whether a place is known to deliver. 'sin': no source confirms it (pickup only, or a place off the app). */
export const OFFER_DELIVERY = { delivery: 'Con delivery', sin: 'Sin delivery confirmado' } as const;
export type OfferDelivery = keyof typeof OFFER_DELIVERY;

export interface OfferFilters {
  orden?: OfferSort;
  /** Words to find in the place's or the line's name. */
  texto: string;
  ciudad?: string;
  min?: number;
  max?: number;
  /** Only places known to deliver, or only the others. */
  entrega?: OfferDelivery;
  /** Every line of each place; off = its first line in the current order. */
  variantes: boolean;
  foto: boolean;
  directo: boolean;
  oferta: boolean;
  /** Only places where a card has a discount: the visitor's, once they chose theirs. */
  tarjeta: boolean;
  /** Only places within DELIVERY_RADIUS_KM of the visitor's address that are not pickup only. Unset: the page decides (yes, on a dish's own page). */
  cerca?: boolean;
  /** Only lines whose photo shows a portion to share (a big tray, a whole pizza for several). */
  compartir: boolean;
  /** Ingredients that must be in sight in the photo (plain, accent-free: "palta", "salmon"). */
  con: string[];
  /** Diets the line states or may be of: all of them. */
  dieta: DietSlug[];
  /** With gluten free: only what is fit for people with coeliac disease (isApto in lib/diet-fit.ts). */
  apto: boolean;
  /** The list shown as a map. A view, not a filter: it never counts as one, and "Quitar filtros" keeps it. */
  mapa: boolean;
}

export const EMPTY_OFFER_FILTERS: OfferFilters = {
  texto: '',
  variantes: false,
  foto: false,
  directo: false,
  oferta: false,
  tarjeta: false,
  compartir: false,
  con: [],
  dieta: [],
  apto: false,
  mapa: false,
};

const FLAGS = ['variantes', 'foto', 'directo', 'oferta', 'tarjeta', 'compartir'] as const;
/** The switches as chips. "Every line of each place" is not a filter. */
const FLAG_CHIPS = {
  foto: 'Con foto',
  directo: 'Pedido directo',
  oferta: 'Con descuento',
  tarjeta: 'Descuento con tarjeta',
  compartir: 'Para compartir',
} as const satisfies Partial<Record<(typeof FLAGS)[number], string>>;

function plain(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function positive(value: string | null): number | undefined {
  const number = Number(value);
  return value && Number.isFinite(number) && number > 0 ? Math.round(number) : undefined;
}

export function parseOfferFilters(params: URLSearchParams): OfferFilters {
  const orden = params.get('orden');
  const entrega = params.get('entrega');
  const dieta = manyOf(params.getAll('dieta'), DIETS);
  return {
    orden: orden && orden in OFFER_SORTS ? (orden as OfferSort) : undefined,
    texto: (params.get('texto') ?? '').slice(0, 80),
    ciudad: params.get('ciudad') || undefined,
    min: positive(params.get('min')),
    max: positive(params.get('max')),
    entrega: entrega && entrega in OFFER_DELIVERY ? (entrega as OfferDelivery) : undefined,
    variantes: params.get('variantes') === '1',
    foto: params.get('foto') === '1',
    directo: params.get('directo') === '1',
    oferta: params.get('oferta') === '1',
    tarjeta: params.get('tarjeta') === '1',
    ...(params.has('cerca') ? { cerca: params.get('cerca') === '1' } : {}),
    compartir: params.get('compartir') === '1',
    con: [...new Set((params.get('con') ?? '').split(',').map(plain).filter(Boolean))].slice(0, 6),
    dieta,
    apto: aptoOf(dieta, params.get('apto')),
    mapa: params.get('vista') === 'mapa',
  };
}

/** The URL query of a filter set ('' when nothing is set). */
export function offerQuery(filters: OfferFilters): string {
  const params = new URLSearchParams();
  if (filters.orden) params.set('orden', filters.orden);
  if (filters.texto.trim()) params.set('texto', filters.texto.trim());
  if (filters.ciudad) params.set('ciudad', filters.ciudad);
  if (filters.min) params.set('min', String(filters.min));
  if (filters.max) params.set('max', String(filters.max));
  if (filters.entrega) params.set('entrega', filters.entrega);
  for (const flag of FLAGS) if (filters[flag]) params.set(flag, '1');
  if (filters.cerca != null) params.set('cerca', filters.cerca ? '1' : '0');
  if (filters.con.length > 0) params.set('con', filters.con.join(','));
  if (filters.dieta.length > 0) params.set('dieta', filters.dieta.join(','));
  if (filters.apto) params.set('apto', '1');
  if (filters.mapa) params.set('vista', 'mapa');
  return params.toString();
}

/** How many filters narrow the list, for "Quitar filtros" (order, "every line" and the visitor's address do not count). */
export function activeOfferCount(filters: OfferFilters): number {
  return (
    [
      filters.texto.trim(),
      filters.ciudad,
      filters.min,
      filters.max,
      filters.entrega,
      filters.foto,
      filters.directo,
      filters.oferta,
      filters.tarjeta,
      filters.compartir,
      filters.apto,
    ].filter(Boolean).length +
    filters.con.length +
    filters.dieta.length
  );
}

/** Names of the parameters in use, for analytics (never the words typed). */
export function offerFilterNames(filters: OfferFilters): string {
  return offerQuery({ ...filters, mapa: false, texto: filters.texto.trim() ? 'x' : '' })
    .split('&')
    .filter(Boolean)
    .map((pair) => pair.split('=')[0])
    .join(',');
}

export interface OfferChip {
  key: string;
  label: string;
  /** What takes the filter off. */
  patch: Partial<OfferFilters>;
}

/** Each filter in use as a chip that takes it off, for where the panel is out of sight (the map in full screen). As many as `activeOfferCount`. */
export function offerChips(filters: OfferFilters): OfferChip[] {
  const { texto, ciudad, min, max, entrega, con, dieta, apto } = filters;
  const words = texto.trim();
  return [
    ...(words ? [{ key: 'texto', label: `«${words}»`, patch: { texto: '' } }] : []),
    ...(ciudad ? [{ key: 'ciudad', label: cityName(ciudad), patch: { ciudad: undefined } }] : []),
    ...(min ? [{ key: 'min', label: `Desde ${price(min)}`, patch: { min: undefined } }] : []),
    ...(max ? [{ key: 'max', label: `Hasta ${price(max)}`, patch: { max: undefined } }] : []),
    ...(entrega ? [{ key: 'entrega', label: OFFER_DELIVERY[entrega], patch: { entrega: undefined } }] : []),
    ...(Object.keys(FLAG_CHIPS) as (keyof typeof FLAG_CHIPS)[]).filter((flag) => filters[flag]).map((flag) => ({ key: flag, label: FLAG_CHIPS[flag], patch: { [flag]: false } })),
    ...con.map((value) => ({ key: `con-${value}`, label: `Con ${value}`, patch: { con: con.filter((other) => other !== value) } })),
    // "Apto celíacos" is a choice inside "Sin gluten": they go together.
    ...dieta.map((diet) => ({ key: `dieta-${diet}`, label: DIETS[diet], patch: tapDiet({ dieta, apto }, diet) })),
    ...(apto ? [{ key: 'apto', label: APTO_LABEL, patch: { apto: false } }] : []),
  ];
}

/**
 * Where a line is, in one phrase: its street and how far it is from the
 * visitor's address ("Guayaquí 2985 · a 1,2 km de Casa"), or from the page's
 * point, plus its city when the list spans several. Null when nothing is known.
 * Shared by the table, the phone cards and the quick view.
 */
export function offerPlace(row: Pick<OfferRow, 'street' | 'distanceMeters' | 'city'>, { from, withCity = false }: { from?: string; withCity?: boolean } = {}): string | null {
  const away = distance(row.distanceMeters);
  const where = away && from ? [row.street, `a ${away} de ${from}`].filter(Boolean).join(' · ') : (away ?? row.street);
  const city = withCity && row.city ? cityName(row.city) : null;
  if (where && city) return `${where}, ${city}`;
  return where ?? city;
}

/** The index one step away within a list of `total`, or null past either end (the quick view does not wrap). */
export function stepIndex(index: number, step: -1 | 1, total: number): number | null {
  const next = index + step;
  return next >= 0 && next < total ? next : null;
}

/**
 * How good the line's photo is, for "Mejor foto primero": the model's 1-5
 * appeal, half a point more for a photo of the prepared dish over a brand's
 * or a drawing; a photo not looked at yet counts as average, no photo as 0.
 */
export function photoScore(row: Pick<OfferRow, 'image' | 'look'>): number {
  if (!row.image) return 0;
  if (!row.look) return 3;
  return row.look.appeal + (row.look.kind === 'foto' ? 0.5 : 0);
}

/** A photo of the dish itself: a brand's picture or a drawing does not count; one not looked at yet does. */
export function realPhoto(row: Pick<OfferRow, 'image' | 'look'>): boolean {
  return row.image != null && (row.look == null || row.look.kind === 'foto');
}

/** Ingredients seen in the photos of at least two places, most places first: the options of "Con". */
export function offerIngredients(rows: OfferRow[], limit = 24): { value: string; label: string; count: number }[] {
  const places = new Map<string, { label: string; vendors: Set<string> }>();
  for (const row of rows) {
    for (const ingredient of row.look?.ingredients ?? []) {
      const value = plain(ingredient);
      const entry = places.get(value) ?? { label: ingredient.charAt(0).toUpperCase() + ingredient.slice(1), vendors: new Set<string>() };
      entry.vendors.add(row.vendorId);
      places.set(value, entry);
    }
  }
  return [...places]
    .map(([value, { label, vendors }]) => ({ value, label, count: vendors.size }))
    .filter((option) => option.count >= 2)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
    .slice(0, limit);
}

export function discountPct(row: Pick<OfferRow, 'price' | 'originalPrice'>): number {
  return row.originalPrice ? Math.round((1 - row.price / row.originalPrice) * 100) : 0;
}

/** What the visitor pays for the line at its cheapest: the app, the place's own menu, or their card when it is for sure and today. */
export const rowPrice = (row: Pick<OfferRow, 'price' | 'ownPrice' | 'card'>): number => payPrice(row, row.card);

/** The same per piece, when the line sells several. */
export function lowestUnitPrice(row: Pick<OfferRow, 'price' | 'ownPrice' | 'units' | 'card'>): number {
  return rowPrice(row) / (row.units ?? 1);
}

/** Percent off the list price: the app's promotion, or the visitor's card when it takes more. */
const bestDiscount = (row: OfferRow): number => Math.max(discountPct(row), row.card?.counts ? Math.round((1 - row.card.price / (row.originalPrice ?? row.price)) * 100) : 0);

/** Every price order ranks a line by the least the visitor can pay for it. */
const cheaper = (a: OfferRow, b: OfferRow) => rowPrice(a) - rowPrice(b);
const byName = (a: OfferRow, b: OfferRow) => (a.vendor ?? '').localeCompare(b.vendor ?? '', 'es') || cheaper(a, b);

/**
 * How far a line is from what the visitor's diets need: 0 its menu states them on it; from 1 on it is a doubt, first in the
 * places whose menu has other things that state them (they know what they are asked about). Among equals of a gluten-free
 * list, a business that warns people with coeliac disease goes after the others.
 */
const doubt = ({ ask = [], menuDiets = [], kitchen }: OfferRow, wanted: readonly DietSlug[]) =>
  (ask.length > 0 ? 1 + ask.filter((diet) => !menuDiets.includes(diet)).length : 0) + (kitchen === 'warns' && wanted.includes('sin-tacc') ? 0.5 : 0);

/** Compare functions; every order falls back to the cheaper line. */
const ORDERS: Record<OfferSort, (a: OfferRow, b: OfferRow, wanted: readonly DietSlug[]) => number> = {
  dieta: (a, b, wanted) => doubt(a, wanted) - doubt(b, wanted) || cheaper(a, b),
  precio: cheaper,
  'precio-desc': (a, b) => cheaper(b, a),
  unidad: (a, b) => lowestUnitPrice(a) - lowestUnitPrice(b),
  descuento: (a, b) => bestDiscount(b) - bestDiscount(a) || cheaper(a, b),
  cerca: (a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity) || cheaper(a, b),
  puntaje: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || cheaper(a, b),
  foto: (a, b) => photoScore(b) - photoScore(a) || cheaper(a, b),
  reciente: (a, b) => b.observedAt.localeCompare(a.observedAt) || cheaper(a, b),
  local: byName,
};

/** Orders that mean something for these rows and diets: no "by piece" when nothing is sold by the piece, and so on. */
export function offerSorts(rows: OfferRow[], dieta: readonly DietSlug[] = []): OfferSort[] {
  return (Object.keys(OFFER_SORTS) as OfferSort[]).filter((sort) => {
    if (sort === 'dieta') return dieta.length > 0;
    if (sort === 'unidad') return rows.some((row) => row.unitPrice != null);
    if (sort === 'descuento') return rows.some((row) => row.originalPrice != null || row.card?.counts);
    if (sort === 'cerca') return rows.some((row) => row.distanceMeters != null);
    if (sort === 'puntaje') return rows.some((row) => row.rating != null);
    if (sort === 'foto') return rows.some((row) => row.look != null);
    return true;
  });
}

/**
 * The rows measured from the visitor's address (worked out in the browser:
 * the address never reaches the server). It replaces the page's own point,
 * since "how far from me" is what the visitor asked. Rows without a position
 * keep null and sort last.
 */
export function measureFrom(rows: OfferRow[], point: { lat: number; lng: number }): OfferRow[] {
  return rows.map((row) => ({ ...row, distanceMeters: row.lat != null && row.lng != null ? Math.round(distanceMeters(point, { lat: row.lat, lng: row.lng })) : null }));
}

/** The rows with the price the visitor's cards make (worked out in the browser: which cards they have never reaches a cached page). */
export function withCardPrices(rows: OfferRow[], ids: ReadonlySet<string>, weekday?: number): OfferRow[] {
  if (ids.size === 0) return rows;
  return rows.map((row) => {
    const card = cardPrice(row, row.cards, ids, weekday);
    return { ...row, mine: myDeals(row.cards?.deals ?? [], ids).length > 0, ...(card ? { card } : {}) };
  });
}

/** The ids of the places whose menu states each diet somewhere (`/api/dietas`). */
export type DietMenus = Partial<Record<DietSlug, string[]>>;

/** The rows with what their place's menu states on other lines, for each diet a row leaves in doubt. */
export function withMenus(rows: OfferRow[], menus: DietMenus): OfferRow[] {
  const known = DIET_SLUGS.map((diet) => [diet, new Set(menus[diet])] as const).filter(([, places]) => places.size > 0);
  if (known.length === 0) return rows;
  return rows.map((row) => {
    const menuDiets = known.filter(([diet, places]) => row.ask?.includes(diet) && places.has(row.vendorId)).map(([diet]) => diet);
    return menuDiets.length > 0 ? { ...row, menuDiets } : row;
  });
}

/** Within the distance places usually deliver, and not pickup only. An estimate: each place sets its own zone. */
export function nearEnough(row: Pick<OfferRow, 'distanceMeters' | 'delivers'>): boolean {
  return row.distanceMeters != null && row.distanceMeters <= DELIVERY_RADIUS_KM * 1000 && row.delivers !== false;
}

/** The delivery choices that change this list: both when some places are known to deliver and some are not, none otherwise. */
export function offerDeliveries(rows: OfferRow[]): OfferDelivery[] {
  const known = rows.some((row) => row.delivers === true);
  const unknown = rows.some((row) => row.delivers !== true);
  return known && unknown ? (Object.keys(OFFER_DELIVERY) as OfferDelivery[]) : [];
}

/** Whether "Apto celíacos" was asked of lines that say they are and whose kitchens nobody could check: its list is short for that, not for lack of places. */
export const isUnchecked = (rows: readonly OfferRow[], { apto }: Pick<OfferFilters, 'apto'>): boolean =>
  apto && rows.some(({ coeliac, kitchen }) => coeliac === 'apto' && kitchen === 'unread');

/** Whether "Apto celíacos" changes this list: some line says it is and not all are. Also where every line is without gluten ("Brownie sin gluten") and that filter says nothing. */
export const offersApto = (rows: readonly OfferRow[]): boolean => rows.some(({ coeliac }) => coeliac === 'apto') && !rows.every(isApto);

/** The diets that change this list: some lines state them, or may be of them, and some do not. */
export function offerDiets(rows: OfferRow[]): DietSlug[] {
  return DIET_SLUGS.filter((diet) => {
    const fit = rows.filter((row) => fitsDiets(row, [diet])).length;
    return fit > 0 && fit < rows.length;
  });
}

/** Cities of the rows with how many places each, most places first. */
export function offerCities(rows: OfferRow[]): { city: string; places: number }[] {
  const places = new Map<string, Set<string>>();
  for (const row of rows) if (row.city) places.set(row.city, (places.get(row.city) ?? new Set()).add(row.vendorId));
  return [...places].map(([city, vendors]) => ({ city, places: vendors.size })).sort((a, b) => b.places - a.places || a.city.localeCompare(b.city));
}

/** True when some place has more than one line, so "every line" changes the list. */
export function hasVariants(rows: OfferRow[]): boolean {
  const vendors = new Set<string>();
  return rows.some((row) => vendors.has(row.vendorId) || !vendors.add(row.vendorId));
}

/** One price per place: the lowest of its lines, the app's or its own menu's. */
export function placePrices(rows: readonly OfferRow[]): number[] {
  const lowest = new Map<string, number>();
  for (const row of rows) lowest.set(row.vendorId, Math.min(lowest.get(row.vendorId) ?? Infinity, lowestPrice(row)));
  return [...lowest.values()];
}

/** Whether a line passes the filters. */
export function offerTest(filters: OfferFilters): (row: OfferRow) => boolean {
  const words = plain(filters.texto).split(/\s+/).filter(Boolean);
  return (row) => {
    if (filters.ciudad && row.city !== filters.ciudad) return false;
    // The price range reads what is paid too: a line at $520 on the app and $480 on its own menu is "hasta $500".
    // A card only adds lines under the most they want to pay: "desde $300" is about what the dish costs, not about the discount.
    if (filters.min && lowestPrice(row) < filters.min) return false;
    if (filters.max && rowPrice(row) > filters.max) return false;
    if (filters.entrega === 'delivery' && row.delivers !== true) return false;
    if (filters.entrega === 'sin' && row.delivers === true) return false;
    if (filters.foto && !realPhoto(row)) return false;
    if (filters.compartir && !row.look?.shared) return false;
    if (filters.con.length > 0 && !filters.con.every((wanted) => row.look?.ingredients.some((seen) => plain(seen) === wanted))) return false;
    if (!fitsDiets(row, filters.dieta) || (filters.apto && !isApto(row))) return false;
    if (filters.directo && !row.direct) return false;
    if (filters.oferta && !row.originalPrice) return false;
    if (filters.tarjeta && !(row.mine ?? row.cards)) return false;
    if (filters.cerca && !nearEnough(row)) return false;
    if (words.length > 0) {
      const text = plain(`${row.vendor ?? ''} ${row.product} ${row.street ?? ''}`);
      if (!words.every((word) => text.includes(word))) return false;
    }
    return true;
  };
}

/** The rows that pass the filters, in the chosen order (or `fallback`), one per place unless `variantes`. */
export function filterOffers(rows: OfferRow[], filters: OfferFilters, fallback: OfferSort): OfferRow[] {
  const kept = rows.filter(offerTest(filters));
  const compare = ORDERS[filters.orden ?? fallback];
  const sorted = kept.map((row) => withDoubts(row, filters.dieta)).sort((a, b) => compare(a, b, filters.dieta));
  if (filters.variantes) return sorted;
  const vendors = new Set<string>();
  return sorted.filter((row) => !vendors.has(row.vendorId) && vendors.add(row.vendorId));
}
