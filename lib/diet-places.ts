import { barriosAround, type Barrio } from './barrios';
import type { Place, PlaceProductHit, ProductHit } from './catalog';
import { isWarnedMenu, type WarnedMenus } from './coeliac-menus';
import { distanceMeters, fixMojibake } from './contact-match';
import { appHandover } from './delivery';
import { APTO_LABEL, dietPath } from './diet-pages';
import { cityName } from './format';
import { median } from './insights';
import type { DietMenus } from './offer-table';
import { KINDS, kindInfo, placePath } from './places';
import { manyOf, readableQuery } from './search';
import { coeliacNote, dietsOf, statedDiets, type CoeliacNote, type MenuWords } from './taxonomy/diets';
import { DIET_SLUGS, DIETS, rarestDiet, type DietSlug } from './taxonomy/schema';
import { normalize, productKey } from './text';
import { hitRef, placeRef, type LineRef } from './taxonomy/line-labels';

/**
 * The places with something to eat for a diet (/sin-gluten, /vegetariano,
 * /vegano): made from the menu lines that state it, and the filters the
 * browser applies to them. Pure, tested in tests/diet-places.test.ts; the
 * reads are lib/diet-reads.ts.
 *
 * Nothing here is worked out from ingredients: a place counts because its menu
 * says "sin gluten" somewhere. One whose menu warns people with coeliac
 * disease on any line (lib/coeliac-menus.ts) carries that warning, and is not
 * among the ones of "Apto celíacos".
 */

/** The catalog answers at most these lines of one place for one search. */
export const LINES_PER_PLACE = 20;
const EXAMPLES = 3;
/** A place whose menu is nearly all of the diet is about it, whatever Google calls it; a menu of four lines proves nothing. */
const DEDICATED_SHARE = 0.8;
const DEDICATED_LINES = 5;

export interface DietExample {
  name: string;
  /** Pesos; null when its menu prices it in dollars. */
  price: number | null;
  /** On the gluten-free list, what the line warns people with coeliac disease about. */
  coeliac?: Exclude<CoeliacNote, 'apto'>;
}

export interface DietPlace {
  /** 'app:<branch id>' or 'carta:<Google id>'. */
  id: string;
  /** The page whose menu has these options: a place on the app may write them only on its own menu, which is on another page. */
  path: string;
  name: string;
  logo: string | null;
  city: string | null;
  street: string | null;
  /** Slugs of its city and, in Montevideo, of the barrios it is in or next to. */
  zones: string[];
  lat: number | null;
  lng: number | null;
  /** URL word of its kind of place, when Google Maps lists it. */
  kind: string | null;
  rating: number | null;
  /** The app lists a delivery mode; null when no source says. */
  delivers: boolean | null;
  /** The place is about this food: Google's category, its own name or nearly its whole menu says so. */
  dedicated?: true;
  /** Different things to eat whose menu line states the diet. */
  options: number;
  /** There may be more: the catalog cut its lines. */
  more?: true;
  /** The other diets some of those places' lines state. */
  also: DietSlug[];
  examples: DietExample[];
  /** Of the gluten-free options, how many the menu calls fit for people with coeliac disease; absent when it also warns them. */
  apt?: number;
  /** Some menu of the business warns people with coeliac disease; only beside its gluten-free options. */
  warned?: true;
}

export interface DietSources {
  lines: readonly ProductHit[];
  own: readonly PlaceProductHit[];
  /** Places on Google Maps that are also on the app: their kind and rating. */
  listed: readonly Place[];
  /** Places whose category on Google Maps is the diet's. */
  dedicated: Readonly<Record<DietSlug, readonly Place[]>>;
  barrios: readonly Barrio[];
  /** The menus that warn people with coeliac disease. */
  warned: WarnedMenus;
  /** Whether a product is something to eat, not a drink nor an ingredient from a shop. */
  isFood: (line: LineRef) => boolean;
}

interface Line {
  key: string;
  name: string;
  /** Per diet it states, its lowest price among the lines that state it: the ordinary medialuna is not the price of the gluten-free one. */
  prices: Partial<Record<DietSlug, number | null>>;
  coeliac: CoeliacNote | null;
  /** Which diets each menu actually names, even for dishes of the same name. */
  app: Set<DietSlug>;
  own: Set<DietSlug>;
}

interface Seller {
  base: Omit<DietPlace, 'dedicated' | 'options' | 'more' | 'also' | 'examples' | 'apt' | 'warned'>;
  /** Google's own entries for it. */
  google: Set<string>;
  lines: Map<string, Line>;
  appLines: number;
  /** Lines of its whole menu. */
  menu: number;
  /** The page with its own menu. */
  ownPath?: string;
  /** One of its menus warns people with coeliac disease. */
  warned: boolean;
}

/** A line's warning to people with coeliac disease, if it has one. */
const warningOf = ({ coeliac }: Pick<Line, 'coeliac'>) => (coeliac && coeliac !== 'apto' ? coeliac : null);

/** About 10 metres: enough for "a 300 m", and the list travels whole to the browser. */
const shortPoint = (degrees: number | null) => (degrees == null ? null : Math.round(degrees * 1e4) / 1e4);

function lineOf(product: MenuWords, price: number | null, source: 'app' | 'own'): Line {
  const diets = dietsOf(product);
  return {
    key: productKey(product.name),
    name: product.name,
    prices: Object.fromEntries(diets.map((diet) => [diet, price])),
    coeliac: coeliacNote(product),
    app: new Set(source === 'app' ? diets : []),
    own: new Set(source === 'own' ? diets : []),
  };
}

const statesDiet = (line: Line, diet: DietSlug): boolean => line.prices[diet] !== undefined;

/** The places of each diet, the ones about that food first and then those with more to choose from. */
export function dietPlaces({ lines, own, listed, dedicated, barrios, warned, isFood }: DietSources): Record<DietSlug, DietPlace[]> {
  const sellers = new Map<string, Seller>();
  const branchGoogle = new Map(listed.flatMap((place) => place.vendorIds.map((branch) => [branch, place] as const)));
  const zonesOf = (city: string | null, lat: number | null, lng: number | null) => [
    ...(city ? [city] : []),
    ...(city === 'montevideo' && lat != null && lng != null ? barriosAround({ lat, lng }, barrios).map(({ slug }) => slug) : []),
  ];
  const add = (seller: Seller, line: Line) => {
    const stated = DIET_SLUGS.filter((diet) => statesDiet(line, diet));
    if (stated.length === 0) return;
    if (warningOf(line)) seller.warned = true;
    const known = seller.lines.get(line.key);
    // One dish in two sections or two menus is one option, at its lowest price; what either line warns stays.
    if (!known) return void seller.lines.set(line.key, line);
    for (const diet of stated) {
      const [before, price] = [known.prices[diet] ?? null, line.prices[diet] ?? null];
      known.prices[diet] = before === null || price === null ? (before ?? price) : Math.min(before, price);
      if (line.app.has(diet)) known.app.add(diet);
      if (line.own.has(diet)) known.own.add(diet);
    }
    known.coeliac = warningOf(known) ?? warningOf(line) ?? known.coeliac ?? line.coeliac;
  };
  const googleSeller = (place: Place): Seller => {
    const id = `carta:${place.id}`;
    const known = place.vendorIds.map((branch) => sellers.get(`app:${branch}`)).find(Boolean) ?? sellers.get(id);
    if (known) {
      known.warned ||= isWarnedMenu(warned, { place });
      return known;
    }
    const seller: Seller = {
      base: {
        id,
        path: placePath(place),
        name: place.name,
        logo: place.logo ?? null,
        city: place.city,
        street: place.street,
        zones: zonesOf(place.city, place.lat, place.lng),
        lat: shortPoint(place.lat),
        lng: shortPoint(place.lng),
        kind: kindInfo(place.kind).slug,
        rating: place.rating || null,
        delivers: null,
      },
      google: new Set(),
      lines: new Map(),
      appLines: 0,
      menu: 0,
      warned: isWarnedMenu(warned, { place }),
    };
    sellers.set(id, seller);
    return seller;
  };

  for (const { product, vendor } of lines) {
    if (product.price == null || product.price <= 0 || !isFood(hitRef({ product, vendor }))) continue;
    const id = `app:${vendor.id}`;
    let seller = sellers.get(id);
    if (!seller) {
      const google = branchGoogle.get(vendor.id);
      seller = {
        base: {
          id,
          path: `/local/${vendor.id}`,
          name: vendor.name ? fixMojibake(vendor.name) : 'Local sin nombre',
          logo: vendor.logo ?? google?.logo ?? null,
          city: vendor.city,
          street: vendor.address?.street ?? null,
          zones: zonesOf(vendor.city, vendor.lat, vendor.lng),
          lat: shortPoint(vendor.lat),
          lng: shortPoint(vendor.lng),
          kind: google ? kindInfo(google.kind).slug : null,
          rating: google?.rating || (vendor.ratingCount ? vendor.rating : null) || null,
          delivers: appHandover(vendor.deliveryMethods)?.delivery ?? null,
        },
        google: new Set(google ? [google.id] : []),
        lines: new Map(),
        appLines: 0,
        menu: vendor.menuProducts,
        warned: isWarnedMenu(warned, { vendor }) || (google !== undefined && isWarnedMenu(warned, { place: google })),
      };
      sellers.set(id, seller);
    }
    seller.appLines++;
    add(seller, lineOf(product, product.price, 'app'));
  }
  for (const { product, place } of own) {
    if (!place || place.closed === 'permanent' || !isFood(placeRef(product, place))) continue;
    const seller = googleSeller(place);
    seller.google.add(place.id);
    // The larger of its two menus is its menu: the same dishes are in both.
    seller.menu = Math.max(seller.menu, place.menuItems ?? 0);
    seller.ownPath ??= placePath(place);
    add(seller, lineOf(product, product.currency === 'UYU' && product.price > 0 ? product.price : null, 'own'));
  }
  const about = Object.fromEntries(DIET_SLUGS.map((diet) => [diet, new Set<Seller>()])) as Record<DietSlug, Set<Seller>>;
  for (const diet of DIET_SLUGS)
    for (const place of dedicated[diet]) {
      if (place.closed === 'permanent') continue;
      const seller = googleSeller(place);
      about[diet].add(seller);
      // Vegan food is vegetarian too.
      if (diet === 'vegano') about.vegetariano.add(seller);
    }

  const placesOf = (diet: DietSlug): DietPlace[] =>
    [...sellers.values()]
      .flatMap((seller): DietPlace[] => {
        const stated = [...seller.lines.values()].filter((line) => statesDiet(line, diet));
        const wholeMenu = stated.length >= DEDICATED_LINES && stated.length >= seller.menu * DEDICATED_SHARE;
        const isAbout = about[diet].has(seller) || statedDiets(seller.base.name).includes(diet) || wholeMenu;
        if (stated.length === 0 && !about[diet].has(seller)) return [];
        const apt = stated.filter((line) => line.coeliac === 'apto').length;
        const diets = new Set([...seller.lines.values()].flatMap((line) => DIET_SLUGS.filter((other) => statesDiet(line, other))));
        const also = DIET_SLUGS.filter((other) => other !== diet && (diets.has(other) || about[other].has(seller)));
        const glutenFree = diet === 'sin-tacc';
        return [
          {
            ...seller.base,
            ...(seller.ownPath && stated.filter((line) => line.own.has(diet)).length > stated.filter((line) => line.app.has(diet)).length ? { path: seller.ownPath } : {}),
            ...(isAbout ? { dedicated: true as const } : {}),
            options: stated.length,
            ...(seller.appLines >= LINES_PER_PLACE ? { more: true as const } : {}),
            also,
            // Those that say it in their own name first: "Pan de molde" alone would not look like an answer.
            examples: [...stated]
              .sort((a, b) => Number(statedDiets(b.name).includes(diet)) - Number(statedDiets(a.name).includes(diet)))
              .slice(0, EXAMPLES)
              .map((line) => {
                const warning = glutenFree ? warningOf(line) : null;
                return { name: line.name, price: line.prices[diet] ?? null, ...(warning ? { coeliac: warning } : {}) };
              }),
            ...(seller.warned && (glutenFree || also.includes('sin-tacc')) ? { warned: true as const } : glutenFree && apt ? { apt } : {}),
          },
        ];
      })
      .sort(COMPARE.opciones);
  return Object.fromEntries(DIET_SLUGS.map((diet) => [diet, placesOf(diet)])) as Record<DietSlug, DietPlace[]>;
}

/** Cities with places of a diet, most places first. */
export function dietCities(places: readonly DietPlace[]): { city: string; places: number }[] {
  const counts = new Map<string, number>();
  for (const { city } of places) if (city) counts.set(city, (counts.get(city) ?? 0) + 1);
  return [...counts].map(([city, total]) => ({ city, places: total })).sort((a, b) => b.places - a.places || a.city.localeCompare(b.city));
}

/* ---------- Filters ---------- */

/** Where a map of these places opens: the middle one of each coordinate, so one far away does not pull it. */
export function middlePoint(places: readonly DietPlace[]): { lat: number; lng: number } | null {
  const lat = median(places.flatMap((place) => place.lat ?? []));
  const lng = median(places.flatMap((place) => place.lng ?? []));
  return lat === null || lng === null ? null : { lat, lng };
}

export const DIET_SORTS = { opciones: 'Más opciones primero', cerca: 'Más cerca', puntaje: 'Mejor puntuados', nombre: 'Por nombre' } as const;
export type DietSort = keyof typeof DIET_SORTS;

export interface DietFilters {
  texto: string;
  /** Slugs of cities and barrios (any of them). */
  zona: string[];
  /** URL words of kinds of place (any of them). */
  tipo: string[];
  /** Other diets the place also has something for: all of them. */
  tambien: DietSlug[];
  especializados: boolean;
  /** Some option its menu calls fit for people with coeliac disease, and nothing it warns them about. */
  apto: boolean;
  entrega: boolean;
  orden?: DietSort;
}

export const EMPTY_DIET_FILTERS: DietFilters = { texto: '', zona: [], tipo: [], tambien: [], especializados: false, apto: false, entrega: false };
const FLAGS = ['especializados', 'apto', 'entrega'] as const;
const KIND_LABELS = Object.fromEntries(KINDS.map(({ slug, label }) => [slug, label]));
const MAX_VALUES = 30;

export function parseDietFilters(query: URLSearchParams): DietFilters {
  const orden = query.get('orden');
  return {
    texto: (query.get('texto') ?? '').slice(0, 80),
    zona: [...new Set(query.getAll('zona').flatMap((value) => value.split(',')))].filter((slug) => /^[a-z0-9-]{2,80}$/.test(slug)).slice(0, MAX_VALUES),
    tipo: manyOf(query.getAll('tipo'), KIND_LABELS),
    tambien: manyOf(query.getAll('tambien'), DIETS),
    especializados: query.get('especializados') === '1',
    apto: query.get('apto') === '1',
    entrega: query.get('entrega') === '1',
    orden: orden && Object.hasOwn(DIET_SORTS, orden) ? (orden as DietSort) : undefined,
  };
}

export function dietQuery(filters: Partial<DietFilters>): string {
  const params = new URLSearchParams();
  if (filters.texto?.trim()) params.set('texto', filters.texto.trim());
  for (const key of ['zona', 'tipo', 'tambien'] as const) if (filters[key]?.length) params.set(key, filters[key].join(','));
  for (const flag of FLAGS) if (filters[flag]) params.set(flag, '1');
  if (filters.orden) params.set('orden', filters.orden);
  return readableQuery(params);
}

/** A diet's page with some filters on. */
export function dietHref(diet: DietSlug, filters: Partial<DietFilters> = {}): string {
  const query = dietQuery(filters);
  return query ? `${dietPath(diet)}?${query}` : dietPath(diet);
}

/** The filters in use, by name: what analytics get, never the words typed. */
export const dietFilterNames = (filters: DietFilters): string[] =>
  (['texto', 'zona', 'tipo', 'tambien', ...FLAGS] as const).filter((key) =>
    key === 'texto' ? filters.texto.trim() : Array.isArray(filters[key]) ? filters[key].length : filters[key],
  );

/** Nothing chosen, the order kept. */
export const withoutDietFilters = ({ orden }: DietFilters): DietFilters => ({ ...EMPTY_DIET_FILTERS, orden });

export const DIET_FLAG_LABELS: Record<(typeof FLAGS)[number], string> = { especializados: 'Especializados', apto: APTO_LABEL, entrega: 'Con delivery' };

export interface DietChip {
  key: string;
  label: string;
  remove: Partial<DietFilters>;
}

/** Everything chosen in the panel, one removable chip per value. */
export function dietChips(filters: DietFilters, zones: Readonly<Record<string, string>>): DietChip[] {
  const many = <K extends 'zona' | 'tipo' | 'tambien'>(key: K, label: (value: string) => string): DietChip[] =>
    filters[key].map((value) => ({ key: `${key}-${value}`, label: label(value), remove: { [key]: filters[key].filter((item) => item !== value) } }));
  return [
    ...many('zona', (slug) => zones[slug] ?? cityName(slug)),
    ...many('tipo', (slug) => KIND_LABELS[slug] ?? slug),
    ...many('tambien', (slug) => `También ${DIETS[slug as DietSlug].toLowerCase()}`),
    ...FLAGS.filter((flag) => filters[flag]).map((flag) => ({ key: flag, label: DIET_FLAG_LABELS[flag], remove: { [flag]: false } })),
  ];
}

const byName = (a: DietPlace, b: DietPlace) => a.name.localeCompare(b.name, 'es');
const byOptions = (a: DietPlace, b: DietPlace) =>
  Number(b.dedicated ?? false) - Number(a.dedicated ?? false) || b.options - a.options || (b.rating ?? 0) - (a.rating ?? 0) || byName(a, b);
const COMPARE = { opciones: byOptions, puntaje: (a: DietPlace, b: DietPlace) => (b.rating ?? 0) - (a.rating ?? 0) || byOptions(a, b), nombre: byName } as const;

const any = (chosen: readonly string[], values: readonly (string | null)[]): boolean => chosen.length === 0 || values.some((value) => value !== null && chosen.includes(value));

export interface ListedDietPlace extends DietPlace {
  /** Metres from the visitor's address; null without one. */
  distance: number | null;
}

/** The places that pass every filter, ordered. `from`: the visitor's address, worked out in the browser. */
export function filterDietPlaces(places: readonly DietPlace[], filters: DietFilters, from: { lat: number; lng: number } | null): ListedDietPlace[] {
  const words = normalize(filters.texto).split(' ').filter(Boolean);
  const kept = places
    .filter((place) => {
      if (!any(filters.zona, place.zones) || !any(filters.tipo, [place.kind])) return false;
      if (!filters.tambien.every((diet) => place.also.includes(diet))) return false;
      if (filters.especializados && !place.dedicated) return false;
      if (filters.apto && !place.apt) return false;
      if (filters.entrega && place.delivers !== true) return false;
      if (words.length === 0) return true;
      const text = normalize([place.name, place.street, cityName(place.city), ...place.examples.map(({ name }) => name)].filter(Boolean).join(' '));
      return words.every((word) => text.includes(word));
    })
    .map((place) => ({ ...place, distance: from && place.lat != null && place.lng != null ? Math.round(distanceMeters(from, { lat: place.lat, lng: place.lng })) : null }));
  const orden = filters.orden === 'cerca' && !from ? 'opciones' : (filters.orden ?? 'opciones');
  return kept.sort(orden === 'cerca' ? (a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) || byOptions(a, b) : COMPARE[orden]);
}

/** Something on its menu states the diet: a place may be here only for what Google calls it. */
const servesDiet = ({ options }: DietPlace): boolean => options > 0;

/** The places whose menu states every one of some diets, not always on the same dish: the nearest to a point first, or without one those with most to choose from. `apto`: only those of "Apto celíacos". */
export function dietShortlist(
  lists: Record<DietSlug, readonly DietPlace[]>,
  { dieta, apto = false }: { dieta: readonly DietSlug[]; apto?: boolean },
  from: { lat: number; lng: number } | null,
  limit: number,
): ListedDietPlace[] {
  const lead = rarestDiet(dieta);
  if (!lead) return [];
  const filters: DietFilters = { ...EMPTY_DIET_FILTERS, apto, tambien: dieta.filter((diet) => diet !== lead), orden: 'cerca' };
  return filterDietPlaces(lists[lead].filter(servesDiet), filters, from).slice(0, limit);
}

/** The places whose menu states each diet, by the id a dish's row gives them (`OfferRow.vendorId`). */
export const dietMenus = (lists: Record<DietSlug, readonly DietPlace[]>): DietMenus =>
  Object.fromEntries(DIET_SLUGS.map((diet) => [diet, lists[diet].filter(servesDiet).map(({ id }) => id.replace(/^app:/, ''))]));

export interface DietFacet {
  value: string;
  label: string;
  count: number;
}

/** What the list can be filtered by, with how many places each choice has, the most common first; a filter that changes nothing is left out. */
export function dietFacets(places: readonly DietPlace[], zones: Readonly<Record<string, string>>) {
  const count = (valuesOf: (place: DietPlace) => readonly (string | null)[], label: (value: string) => string): DietFacet[] => {
    const counts = new Map<string, number>();
    for (const place of places) for (const value of valuesOf(place)) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].map(([value, total]) => ({ value, label: label(value), count: total })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'));
  };
  const some = (test: (place: DietPlace) => unknown) => {
    const passing = places.filter(test).length;
    return passing > 0 && passing < places.length;
  };
  return {
    zones: count(
      (place) => place.zones,
      (slug) => zones[slug] ?? cityName(slug),
    ).filter(({ count: total }) => total < places.length),
    kinds: count(
      (place) => [place.kind],
      (slug) => KIND_LABELS[slug] ?? slug,
    ),
    also: DIET_SLUGS.filter((diet) => some((place) => place.also.includes(diet))),
    dedicated: some((place) => place.dedicated),
    apt: some((place) => place.apt),
    delivery: some((place) => place.delivers === true),
  };
}
