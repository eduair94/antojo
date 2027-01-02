import type { CardDeal, CardSummary } from './card-offers';
import { cardPrice, weekdayInUruguay, type CardPrice } from './card-price';
import type { PlaceKind } from './catalog';
import { distanceMeters } from './contact-match';
import { cityName, price as pesos } from './format';
import type { Bounds } from './map';
import type { MultiOption } from './multi-select';
import { CARD_BANKS, dealNumber, myDeals, type MyDeal } from './my-cards';
import type { OfferRow } from './offer-table';
import { lowestPrice } from './own-price';
import { KINDS } from './places';
import { manyOf } from './search';
import { normalize, searchWords } from './text';

/**
 * /descuentos-con-tarjeta: the places to eat where a card has a discount, with
 * the dishes it makes cheaper, as a list or on the map. The browser holds every
 * place (1,449 on 2027-01-02) and works out here which ones the visitor's cards
 * get, on which day and at what price: which cards they have never leaves it.
 * Pure, tested in tests/card-places.test.ts; lib/card-places-data.ts reads the places.
 */

export const CARD_PLACES_PATH = '/descuentos-con-tarjeta';

/** A place to eat with a discount. */
export interface CardPlace {
  /** As its rows name it (`OfferRow.vendorId`): the app branch, or `carta:<Google id>` for a place off the app. */
  id: string;
  name: string;
  /** Its page on this site. */
  href: string;
  city: string | null;
  street: string | null;
  lat: number;
  lng: number;
  rating: number | null;
  /** Null when neither Google nor the app says what it is. */
  kind: PlaceKind | null;
  logo: string | null;
  /** Its menu has prices here. */
  menu: boolean;
  cards: CardSummary;
}

/** The places as they travel: 123 different discounts serve 1,449 of them, so each goes once and the places point at it. */
export interface CardBoard {
  discounts: CardSummary[];
  places: (Omit<CardPlace, 'cards'> & { cards: number })[];
}

/** To the metre: nobody needs the catalog's 15 decimals in the browser. */
const metre = (degrees: number) => Number(degrees.toFixed(5));

export function packBoard(places: readonly CardPlace[]): CardBoard {
  const at = new Map<string, number>();
  const discounts: CardSummary[] = [];
  return {
    discounts,
    places: places.map((place) => {
      const key = JSON.stringify(place.cards);
      const known = at.get(key) ?? discounts.push(place.cards) - 1;
      at.set(key, known);
      return { ...place, lat: metre(place.lat), lng: metre(place.lng), cards: known };
    }),
  };
}

export const openBoard = ({ discounts, places }: CardBoard): CardPlace[] => places.map((place) => ({ ...place, cards: discounts[place.cards] }));

/* ---------- Dishes ---------- */

/** What every line of a place repeats: it travels once per place. */
const OF_PLACE = [
  'source',
  'onApp',
  'href',
  'vendor',
  'street',
  'lat',
  'lng',
  'delivers',
  'city',
  'rating',
  'direct',
  'order',
  'noPhone',
] as const satisfies readonly (keyof OfferRow)[];
type PlacePart = Pick<OfferRow, (typeof OF_PLACE)[number]>;
type LinePart = Omit<OfferRow, (typeof OF_PLACE)[number] | 'cards' | 'distanceMeters'>;

/** Dishes on their way to the browser, which already has the discounts of their place. */
export interface PackedRows {
  places: Record<string, PlacePart>;
  lines: LinePart[];
}

export function packRows(rows: readonly OfferRow[]): PackedRows {
  const packed: PackedRows = { places: {}, lines: [] };
  for (const { cards, distanceMeters: away, ...row } of rows) {
    void cards;
    void away;
    const place: Record<string, unknown> = {};
    const line: Record<string, unknown> = { ...row };
    for (const field of OF_PLACE) {
      if (row[field] !== undefined) place[field] = row[field];
      delete line[field];
    }
    packed.places[row.vendorId] ??= place as unknown as PlacePart;
    packed.lines.push(line as unknown as LinePart);
  }
  return packed;
}

/** The dishes of each place, with the discounts of the place they are from. Those of a place nobody listed are left out. */
export function openRows({ places, lines }: PackedRows, cardsOf: (id: string) => CardSummary | undefined): Map<string, OfferRow[]> {
  const byPlace = new Map<string, OfferRow[]>();
  for (const line of lines) {
    const cards = cardsOf(line.vendorId);
    const place = places[line.vendorId];
    if (!cards || !place) continue;
    const row: OfferRow = { ...place, ...line, distanceMeters: null, cards };
    byPlace.set(line.vendorId, [...(byPlace.get(line.vendorId) ?? []), row]);
  }
  return byPlace;
}

/** Dishes a place's card offers; the list shows the first SHOWN and the rest wait behind "Ver más platos". */
export const DISHES_KEPT = 6;
export const DISHES_SHOWN = 3;
/** Places whose dishes are asked for at once: about what fits in one catalog request. */
export const DISHES_BATCH = 24;

/** Words that do not tell a dish from another of the same menu: "2 Muzzarella" and "Promo - Muzzarella x2" are one. */
const SAME_DISH = /\b(promo|combo|para|por|con|sin|al|de|del|la|el|los|las|y|grande|chica|chico|mediana|individual|unidad|unidades|x?\d+\w*)\b/g;
const dishWords = (name: string) =>
  normalize(name)
    .replace(SAME_DISH, ' ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 2)
    .join(' ');

/** The dishes that show what a place makes: what its customers order most, then the best photos; two alike only when there is nothing else. */
export function showcase(rows: readonly (OfferRow & { popular?: boolean })[], most = DISHES_KEPT): OfferRow[] {
  const worth = (row: OfferRow & { popular?: boolean }) => (row.image ? 4 : 0) + (row.popular ? 2 : 0) + (row.look?.appeal ?? 3) - (row.look && row.look.kind !== 'foto' ? 2 : 0);
  const sorted = [...rows].sort((a, b) => worth(b) - worth(a));
  const seen = new Set<string>();
  const [first, again]: OfferRow[][] = [[], []];
  for (const { popular, ...row } of sorted) {
    void popular;
    const words = dishWords(row.product);
    (seen.has(words) ? again : first).push(row);
    seen.add(words);
  }
  return [...first, ...again].slice(0, most);
}

/* ---------- What the visitor's cards get ---------- */

/** Before anybody says which cards they have, every bank counts: the page shows what there is. */
export const EVERY_BANK: ReadonlySet<string> = new Set(CARD_BANKS.map(({ id }) => id));
export const countedCards = (ids: ReadonlySet<string>): ReadonlySet<string> => (ids.size > 0 ? ids : EVERY_BANK);

export const WEEK = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
const DAY_SLUGS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];

/** The seven days from today on, ISO (1 = Monday). */
export const daysFrom = (today: number): number[] => Array.from({ length: 7 }, (_, index) => ((today - 1 + index) % 7) + 1);

/** Said to hold that day. One whose days nobody knows is never promised for a day. */
export const holdsOn = ({ daysKnown, days }: Pick<CardDeal, 'daysKnown' | 'days'>, day: number): boolean => daysKnown && (days == null || days.includes(day));

/** What these cards get at a place, best first; with a day, only what holds then. */
export function dealsOn(cards: Pick<CardSummary, 'deals'>, ids: ReadonlySet<string>, day?: number): MyDeal[] {
  const mine = myDeals(cards.deals, ids);
  return day ? mine.filter((deal) => holdsOn(deal, day)) : mine;
}

/** One line per thing to know: a bank may publish the same number for two kinds of card. */
export function distinctDeals(deals: readonly MyDeal[]): MyDeal[] {
  return [...new Map(deals.map((deal) => [JSON.stringify([deal.bank, dealNumber(deal), deal.daysKnown, deal.days, deal.cap]), deal])).values()];
}

/** What a dish costs on this page: with the card when one makes it cheaper, and then the price without it. */
export interface DishPrice {
  price: number;
  /** Without the card; null when none makes it cheaper. */
  without: number | null;
  card: CardPrice | null;
}

/** A price the card makes is the big number here even when it is a "desde" or of another day: the words beside it say so. */
export function dishPrice(row: OfferRow, ids: ReadonlySet<string>, day?: number, today = weekdayInUruguay()): DishPrice {
  const deals = day ? row.cards?.deals.filter((deal) => holdsOn(deal, day)) : row.cards?.deals;
  const card = row.cards && deals ? cardPrice(row, { ...row.cards, deals }, ids, day ?? today) : null;
  return card ? { price: card.price, without: lowestPrice(row), card } : { price: lowestPrice(row), without: null, card: null };
}

/* ---------- The list ---------- */

export const CARD_SORTS = {
  descuento: 'Mayor descuento',
  cerca: 'Más cerca',
  puntaje: 'Mejor puntuados',
  precio: 'Plato más barato',
} as const;
export type CardSort = keyof typeof CARD_SORTS;

export interface CardFilters {
  /** A dish or a place, as typed. */
  q: string;
  /** ISO day of the week; unset = any. */
  dia?: number;
  ciudad?: string;
  /** Kinds of place, by their URL word. */
  tipo: string[];
  orden?: CardSort;
  mapa: boolean;
}

export const EMPTY_CARD_FILTERS: CardFilters = { q: '', tipo: [], mapa: false };

const EATING = Object.fromEntries(KINDS.filter((info) => !info.shop).map((info) => [info.slug, info.label]));

export function parseCardFilters(params: URLSearchParams): CardFilters {
  const orden = params.get('orden');
  const day = DAY_SLUGS.indexOf(params.get('dia') ?? '') + 1;
  return {
    q: (params.get('q') ?? '').slice(0, 80),
    dia: day || undefined,
    ciudad: /^[a-z0-9-]{2,60}$/.exec(params.get('ciudad') ?? '')?.[0],
    tipo: manyOf(params.getAll('tipo'), EATING),
    orden: orden && Object.hasOwn(CARD_SORTS, orden) ? (orden as CardSort) : undefined,
    mapa: params.get('vista') === 'mapa',
  };
}

/** The URL query of the filters. The cards never go in it. */
export function cardQuery({ q, dia, ciudad, tipo, orden, mapa }: CardFilters): string {
  const params = new URLSearchParams();
  if (mapa) params.set('vista', 'mapa');
  if (q.trim()) params.set('q', q.trim());
  if (dia) params.set('dia', DAY_SLUGS[dia - 1]);
  if (ciudad) params.set('ciudad', ciudad);
  if (tipo.length > 0) params.set('tipo', tipo.join(','));
  if (orden) params.set('orden', orden);
  return params.toString();
}

/** Names of the filters in use, for analytics: never their values. */
export const cardFilterNames = ({ q, dia, ciudad, tipo }: CardFilters): string[] =>
  Object.entries({ q: q.trim(), dia, ciudad, tipo: tipo.length }).flatMap(([name, value]) => (value ? [name] : []));

/** A place in the list: what the cards chosen get there. */
export interface ListedPlace extends CardPlace {
  /** Never empty, best first. */
  offers: MyDeal[];
  /** Meters from the visitor's address; null without one. */
  away: number | null;
  /** The dishes found, when one was searched. */
  found?: OfferRow[];
}

interface ListOptions extends Pick<CardFilters, 'q' | 'dia' | 'ciudad' | 'tipo'> {
  ids: ReadonlySet<string>;
  from: { lat: number; lng: number } | null;
  /** Lines of each place with the words searched; null without a search, or while it runs. */
  found: ReadonlyMap<string, OfferRow[]> | null;
}

const KIND_OF = new Map(KINDS.map((info) => [info.slug, info.kind]));

/** Every word typed is in the place's name. */
export function nameHas(name: string, q: string): boolean {
  const words = normalize(q)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const text = normalize(name);
  return words.length > 0 && words.every((word) => text.includes(word));
}

/** The places where these cards get something and every other filter holds. */
export function listPlaces(places: readonly CardPlace[], { ids, dia, ciudad, tipo, q, from, found }: ListOptions): ListedPlace[] {
  const kinds = new Set(tipo.map((slug) => KIND_OF.get(slug)));
  const words = searchWords(q);
  // One discount serves many places: it is worked out once.
  const offersOf = new Map<CardSummary, MyDeal[]>();
  return places.flatMap((place): ListedPlace[] => {
    if (ciudad && place.city !== ciudad) return [];
    if (kinds.size > 0 && !(place.kind && kinds.has(place.kind))) return [];
    const offers = offersOf.get(place.cards) ?? dealsOn(place.cards, ids, dia);
    offersOf.set(place.cards, offers);
    if (offers.length === 0) return [];
    const lines = words ? found?.get(place.id) : undefined;
    if (words && !lines && !nameHas(place.name, words)) return [];
    return [{ ...place, offers, away: from ? Math.round(distanceMeters(from, place)) : null, ...(lines ? { found: lines } : {}) }];
  });
}

/** How many places have something for these cards on each day, by ISO day; 0 holds all of them. */
export function placesByDay(places: readonly CardPlace[], options: Omit<ListOptions, 'dia'>): number[] {
  const counts = Array<number>(8).fill(0);
  for (const { offers } of listPlaces(places, options)) {
    counts[0]++;
    for (let day = 1; day <= 7; day++) if (offers.some((deal) => holdsOn(deal, day))) counts[day]++;
  }
  return counts;
}

/** The order of the list until somebody picks one: what is near, for who gave an address. */
export const effectiveCardSort = ({ orden, q }: Pick<CardFilters, 'orden' | 'q'>, hasAddress: boolean): CardSort =>
  (orden === 'cerca' && !hasAddress) || (orden === 'precio' && !searchWords(q)) || !orden ? (hasAddress ? 'cerca' : 'descuento') : orden;

/** Cheapest dish found at a place, as the list prices it. */
const cheapest = ({ found }: ListedPlace, priceOf: (row: OfferRow) => number) => Math.min(Infinity, ...(found ?? []).map(priceOf));

/** Words a place's name opens with that do not tell one business from another. */
const COMMON_OPENING = new Set(
  'heladeria cafe cafeteria restaurante restaurant resto pizzeria parrilla parrillada bar panaderia confiteria rotiseria hamburgueseria sushi casa club don dona san santa la el los las lo de del y the'.split(
    ' ',
  ),
);
/** The word a chain's branches share: "Heladería La Cigale Pocitos" and "La Cigale" are both "cigale". Only for the order, so a coincidence costs nothing. */
const brandWord = (name: string) => {
  const words = normalize(name)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return words.find((word) => word.length > 2 && !COMMON_OPENING.has(word)) ?? words.join(' ');
};

/** The same list with the second branch of a chain after the first of the others, the third after the seconds, and so on, within places that `same` puts level. */
function spread(places: ListedPlace[], same: (a: ListedPlace, b: ListedPlace) => boolean): ListedPlace[] {
  const turns = new Map<string, number>();
  let group = 0;
  const keyed = places.map((place, index) => {
    if (index > 0 && !same(places[index - 1], place)) {
      group++;
      turns.clear();
    }
    const brand = brandWord(place.name);
    const turn = turns.get(brand) ?? 0;
    turns.set(brand, turn + 1);
    return { place, group, turn };
  });
  return keyed.sort((a, b) => a.group - b.group || a.turn - b.turn).map(({ place }) => place);
}

/** Places without a menu here go after the others, whatever the order: this page is about dishes. */
export function sortPlaces(places: readonly ListedPlace[], sort: CardSort, priceOf: (row: OfferRow) => number): ListedPlace[] {
  const away = (place: ListedPlace) => place.away ?? Infinity;
  const best = ({ offers: [deal], cards }: ListedPlace) => deal.pct + (deal.sure ? 0.2 : 0) - (cards.ask ? 0.5 : 0);
  const near = (a: ListedPlace, b: ListedPlace) => (away(a) === away(b) ? 0 : away(a) - away(b));
  const rated = (a: ListedPlace, b: ListedPlace) => (b.rating ?? 0) - (a.rating ?? 0);
  const discount = (a: ListedPlace, b: ListedPlace) => best(b) - best(a);
  const price = new Map(sort === 'precio' ? places.map((place) => [place.id, cheapest(place, priceOf)] as const) : []);
  const cost = (a: ListedPlace, b: ListedPlace) => {
    const [x, y] = [price.get(a.id)!, price.get(b.id)!];
    return x === y ? 0 : x - y;
  };
  const orders = { descuento: [discount, near, rated], cerca: [near, discount], puntaje: [rated, discount], precio: [cost, near, discount] }[sort];
  const sorted = [...places].sort((a, b) => Number(b.menu) - Number(a.menu) || orders.reduce((order, by) => order || by(a, b), 0));
  // A chain with the biggest discount would fill the first screen with one menu; near somebody, the nearest branch is already first.
  return sort === 'descuento' ? spread(sorted, (a, b) => a.menu === b.menu && discount(a, b) === 0) : sorted;
}

/* ---------- Choices and words ---------- */

function counted<T extends string>(values: (T | null)[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/** The cities and kinds of place to choose from, each with its places. */
export function cardFacets(places: readonly CardPlace[]): { cities: MultiOption[]; kinds: MultiOption[] } {
  const cities = counted(places.map(({ city }) => city));
  const kinds = counted(places.map(({ kind }) => kind));
  return {
    cities: [...cities].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, label: cityName(value), count })),
    kinds: KINDS.flatMap(({ kind, slug, label, shop }) => (!shop && kinds.has(kind) ? [{ value: slug, label, count: kinds.get(kind)! }] : [])),
  };
}

/** A place on the map: the price of the dish searched, or else its discount. */
export function cardPin(place: ListedPlace, priceOf: (row: OfferRow) => number) {
  const { id, lat, lng, offers, found, menu } = place;
  const least = found ? cheapest(place, priceOf) : Infinity;
  if (least < Infinity) return { id, lat, lng, price: least, hasMenu: menu };
  // Crowded tags give way: the biggest discount stays, and a place with a menu before one without.
  return { id, lat, lng, price: null, hasMenu: menu, tag: offers[0].label.replace(/\u00a0/g, ' '), rank: 200 - offers[0].pct + (menu ? 0 : 100) };
}

export const inBounds = ({ lat, lng }: { lat: number; lng: number }, { west, south, east, north }: Bounds): boolean => lng >= west && lng <= east && lat >= south && lat <= north;

/** A limit cut after its first figure, for one line: "Tope de devolución UYU 2.000 por mes…". The card's conditions hold it whole. */
export const shortCap = (cap: string | null): string | null => {
  const head = cap?.match(/^.*? por (?:mes|compra)/)?.[0];
  return head && head.length < cap!.length ? `${head}…` : cap;
};

/** Around a point, 4 km to each side: about what someone looks at from home. */
const AROUND_KM = 4;

/** What the map opens on for who gave an address, while they have something near. Without it the map frames its pins (`pinsFrame`). */
export function aroundHome(places: readonly { lat: number; lng: number }[], from: { lat: number; lng: number } | null): Bounds | null {
  if (!from) return null;
  const lat = AROUND_KM / 111;
  const lng = lat / Math.cos((from.lat * Math.PI) / 180);
  const around = { west: from.lng - lng, south: from.lat - lat, east: from.lng + lng, north: from.lat + lat };
  return places.some((place) => inBounds(place, around)) ? around : null;
}

/** What the app says a branch cooks, as a kind of place, for those Google does not list. */
const KIND_OF_CUISINE: Record<string, PlaceKind> = {
  Helados: 'ice_cream',
  Cafetería: 'cafe',
  Desayunos: 'cafe',
  Pizzas: 'pizzeria',
  Hamburguesas: 'burger',
  Sushi: 'sushi',
  Poke: 'sushi',
  'Comida Japonesa': 'sushi',
  Panaderías: 'bakery',
  Empanadas: 'takeaway',
  Tartas: 'takeaway',
  Panchos: 'fast_food',
  Milanesas: 'restaurant',
  Pastas: 'restaurant',
  Carnes: 'restaurant',
  Chivitos: 'restaurant',
};
export const kindOfCuisines = (cuisines: readonly string[] = []): PlaceKind | null => {
  const known = cuisines.find((name) => Object.hasOwn(KIND_OF_CUISINE, name));
  return known ? KIND_OF_CUISINE[known] : null;
};
