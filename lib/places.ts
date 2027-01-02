/**
 * Places to eat from Google Maps (the catalog's /v1/places): kinds, URLs,
 * opening hours and the directory's search parameters. Pure, tested in
 * tests/places.test.ts.
 */
import type { Place, PlaceKind, PlaceQuery, PlaceSort } from './catalog';
import { cityName } from './format';
import { slugify } from './text';

export interface KindInfo {
  kind: PlaceKind;
  /** URL value ("pizzerias"). */
  slug: string;
  /** Plural, for chips and titles. */
  label: string;
  /** Singular, for a card. */
  one: string;
  /** Heading of its page in a city, when the plural label does not read well there ("Sushi en Montevideo"). */
  heading?: string;
  /** The other word people search for the same thing, said once on that page. */
  also?: string;
  /** Curated dishes (lib/dishes.ts) whose price in the city that page shows. */
  dishes: string[];
  /** Not a place to eat: left out of what is said of those (totals, shares, "lugares para comer"). */
  shop?: true;
}

/** Display order: what people look for first. */
export const KINDS: KindInfo[] = [
  { kind: 'restaurant', slug: 'restaurantes', label: 'Restaurantes', one: 'Restaurante', dishes: ['milanesa-napolitana', 'chivito-al-plato', 'ravioles'] },
  { kind: 'parrilla', slug: 'parrillas', label: 'Parrillas', one: 'Parrilla', also: 'parrilladas', dishes: ['asado', 'entrecot', 'bondiola'] },
  { kind: 'pizzeria', slug: 'pizzerias', label: 'Pizzerías', one: 'Pizzería', dishes: ['pizza-muzzarella', 'pizzeta', 'faina'] },
  { kind: 'burger', slug: 'hamburgueserias', label: 'Hamburgueserías', one: 'Hamburguesería', dishes: ['hamburguesa', 'papas-fritas', 'nuggets'] },
  { kind: 'sushi', slug: 'sushi', label: 'Sushi y japonesa', one: 'Sushi', heading: 'Sushi', also: 'comida japonesa', dishes: ['rolls-de-sushi', 'poke'] },
  {
    kind: 'rotiseria',
    slug: 'rotiserias',
    label: 'Rotiserías',
    one: 'Rotisería',
    also: 'casas de comida',
    dishes: ['milanesa-al-pan', 'tortilla-de-papas', 'canelones'],
  },
  {
    kind: 'takeaway',
    slug: 'para-llevar',
    label: 'Comida para llevar',
    one: 'Para llevar',
    also: 'viandas',
    dishes: ['empanadas', 'tortilla-de-papas', 'canelones'],
  },
  { kind: 'fast_food', slug: 'comida-rapida', label: 'Comida rápida', one: 'Comida rápida', dishes: ['pancho', 'hamburguesa', 'papas-fritas'] },
  { kind: 'cafe', slug: 'cafeterias', label: 'Cafeterías', one: 'Cafetería', also: 'cafés', dishes: ['medialunas', 'sandwich-caliente', 'tiramisu'] },
  { kind: 'bar', slug: 'bares', label: 'Bares', one: 'Bar', dishes: ['chivito-al-pan', 'hamburguesa', 'papas-fritas'] },
  { kind: 'bakery', slug: 'panaderias', label: 'Panaderías y confiterías', one: 'Panadería', dishes: ['medialunas', 'alfajor'] },
  { kind: 'ice_cream', slug: 'heladerias', label: 'Heladerías', one: 'Heladería', dishes: ['helado'] },
  {
    kind: 'liquor_store',
    slug: 'licorerias',
    label: 'Licorerías y vinotecas',
    one: 'Licorería',
    heading: 'Licorerías y vinotecas',
    also: 'venta de bebidas',
    dishes: [],
    shop: true,
  },
];

/** The kinds of place to eat. */
export const EATING_KINDS = KINDS.filter((info) => !info.shop);

const BY_KIND = new Map(KINDS.map((info) => [info.kind, info]));
const BY_SLUG = new Map(KINDS.map((info) => [info.slug, info]));

export function kindInfo(kind: PlaceKind): KindInfo {
  return BY_KIND.get(kind) ?? KINDS[0];
}

/** What a place is, in Google's words. Its Spanish calls some liquor stores "Tienda de licores del estado", and Uruguay has none of those. */
export function placeCategory(place: Pick<Place, 'category' | 'kind'>): string {
  return place.category && !/ del estado$/i.test(place.category) ? place.category : kindInfo(place.kind).one;
}

export function kindBySlug(slug: string | undefined): KindInfo | undefined {
  return slug ? BY_SLUG.get(slug) : undefined;
}

/**
 * How the sitemap lists every place, 100 a page: the places to eat, then the
 * shops, which the catalog lists only when asked. lib/listed-places.ts finds
 * the stored pages by the same requests, so both must ask alike.
 */
export const PLACE_LISTINGS: readonly PlaceQuery[] = [
  { sort: 'name', limit: 100 },
  { sort: 'name', limit: 100, kinds: KINDS.filter((info) => info.shop).map((info) => info.kind) },
];

/** Fewer places of a kind than this in a city, and its page is too thin to index or to list in the sitemap. */
export const MIN_KIND_PLACES = 5;

/**
 * "/restaurantes/montevideo/parrillas": the page of one kind of place in a
 * city. Plain restaurants have none: the city's own page is theirs.
 */
export function kindPath(city: string, kind: PlaceKind): string {
  return kind === 'restaurant' ? `/restaurantes/${city}` : `/restaurantes/${city}/${kindInfo(kind).slug}`;
}

/** Where a kind's chip goes on a city's page: its own page when that is worth reading, else the filtered directory. */
export function kindChipHref(city: string, kind: PlaceKind, places: number): string {
  return kind !== 'restaurant' && places >= MIN_KIND_PLACES ? kindPath(city, kind) : directoryHref({ city, kind: kindInfo(kind) });
}

/** The kind pages worth listing in the sitemap, counted from the places themselves. */
export function kindPages(places: Pick<Place, 'city' | 'kind'>[]): string[] {
  const counts = new Map<string, number>();
  for (const { city, kind } of places) {
    if (!city || kind === 'restaurant') continue;
    const path = kindPath(city, kind);
    counts.set(path, (counts.get(path) ?? 0) + 1);
  }
  return [...counts].filter(([, total]) => total >= MIN_KIND_PLACES).map(([path]) => path);
}

/**
 * Whether the page of a place has prices: its own menu's or the delivery app's.
 * Without them it has an address, hours and a phone, often less: it stays open,
 * linked and indexable, but out of the sitemap and without ads (owner, 2027-01-01,
 * after AdSense found the site of little value). 14,747 of 17,491 places that day.
 */
export const hasPrices = ({ menuItems, vendorIds }: Pick<Place, 'menuItems' | 'vendorIds'>): boolean => (menuItems ?? 0) > 0 || vendorIds.length > 0;

/** "/restaurante/tsubo-cafe-y-bar-asiatico-1234567890": a readable name, then the Google id. */
export function placePath(place: Pick<Place, 'id' | 'name'>): string {
  return `/restaurante/${slugify(place.name) || 'lugar'}-${place.id}`;
}

/** The Google id at the end of a place slug, or null. */
export function placeIdFromSlug(slug: string): string | null {
  return slug.match(/(?:^|-)(\d{1,20})$/)?.[1] ?? null;
}

const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/**
 * Opening hours as rows, Monday first, consecutive days with the same hours
 * folded ("Lunes a viernes"). Google writes the times itself ("12–3 p. m.").
 */
export function hoursRows(hours: Record<string, string[]> | null | undefined): { days: string; times: string }[] {
  if (!hours) return [];
  const known = DAYS.filter((day) => hours[day]?.length);
  if (!known.length) return [];
  const rows: { from: string; to: string; times: string }[] = [];
  for (const day of DAYS) {
    const times = hours[day]?.length ? hours[day].join(', ') : 'Cerrado';
    const last = rows[rows.length - 1];
    if (last && last.times === times) last.to = day;
    else rows.push({ from: day, to: day, times });
  }
  return rows.map((row) => {
    const span =
      row.from === row.to
        ? capitalize(row.from)
        : DAYS.indexOf(row.to) - DAYS.indexOf(row.from) === 1
          ? `${capitalize(row.from)} y ${row.to}`
          : `${capitalize(row.from)} a ${row.to}`;
    return { days: span, times: row.times };
  });
}

/** "4,6 (1.835)" pieces for a rating, or null without one. */
export function ratingText(rating: number | null, count: number | null): string | null {
  // Google sends 0 for a place nobody has rated.
  if (!rating) return null;
  const value = rating.toLocaleString('es-UY', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return count ? `${value} (${count.toLocaleString('es-UY')})` : value;
}

/**
 * Heading of a place's menu, with the words people type to find it: "menú de
 * ombú bar". Search Console, 28 days to 2026-12-25: 160 searches with "menú"
 * (584 impressions), 10 with "carta" (13), and the pages only said "carta".
 * In the 1,000 searches of 2026-12-30, 138 say "precio" or "lista de precios"
 * ("lista de precios confitería carrera", 49 impressions) and 72 "menú".
 */
export function menuHeading(name: string): string {
  return `Menú y lista de precios de ${name.trim()}`;
}

/** The directory's own search parameters (Spanish, short), parsed from the URL. */
export interface DirectorySearch {
  q?: string;
  city?: string;
  kind?: KindInfo;
  /** Only places without a delivery-app branch. */
  offApp: boolean;
  /** Only places known to deliver: the ones with a delivery-app branch (no source says so for the rest). Loses to `offApp`. */
  delivery: boolean;
  /** Only places whose own website or Instagram publishes a priced menu. */
  withMenu: boolean;
  /** Only places with no menu here yet: none of their own and not on a delivery app. Loses to `withMenu`; beats `delivery`. */
  withoutMenu: boolean;
  sort: Extract<PlaceSort, 'score' | 'reviews' | 'name'>;
  page: number;
}

const SORTS = { mejores: 'score', populares: 'reviews', nombre: 'name' } as const;
type SortWord = keyof typeof SORTS;
const SORT_WORDS = Object.fromEntries(Object.entries(SORTS).map(([word, sort]) => [sort, word])) as Record<DirectorySearch['sort'], SortWord>;

type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

export function parseDirectorySearch(params: Params): DirectorySearch {
  const q = first(params.q)?.slice(0, 80);
  const city = first(params.ciudad);
  const page = Number(first(params.pagina));
  const sort = first(params.orden) as SortWord | undefined;
  const offApp = first(params.fuera) === '1';
  const withMenu = first(params.carta) === '1';
  const withoutMenu = !withMenu && first(params.sincarta) === '1';
  return {
    q: q && q.length >= 2 ? q : undefined,
    city: city && /^[a-z0-9-]{2,60}$/.test(city) ? city : undefined,
    kind: kindBySlug(first(params.tipo)),
    offApp,
    // Both ticked would match nothing: "not on the apps" is the narrower wish.
    // A place on a delivery app has its menu there: "without a menu" leaves those out.
    delivery: !offApp && !withoutMenu && first(params.envio) === '1',
    withMenu,
    withoutMenu,
    sort: sort && sort in SORTS ? SORTS[sort] : 'score',
    page: Number.isInteger(page) && page >= 1 && page <= 200 ? page : 1,
  };
}

function directoryParams(search: Partial<DirectorySearch>): URLSearchParams {
  const params = new URLSearchParams();
  if (search.q) params.set('q', search.q);
  if (search.city) params.set('ciudad', search.city);
  if (search.kind) params.set('tipo', search.kind.slug);
  if (search.offApp) params.set('fuera', '1');
  else if (search.delivery) params.set('envio', '1');
  if (search.withMenu) params.set('carta', '1');
  else if (search.withoutMenu) params.set('sincarta', '1');
  if (search.sort && search.sort !== 'score') params.set('orden', SORT_WORDS[search.sort]);
  if (search.page && search.page > 1) params.set('pagina', String(search.page));
  return params;
}

/** The search as hidden fields of a form that changes only `without`; a changed search starts at its first page. */
export function directoryFields(search: DirectorySearch, without: readonly string[]): [name: string, value: string][] {
  return [...directoryParams({ ...search, page: 1 })].filter(([name]) => !without.includes(name));
}

export interface AppliedFilter {
  key: string;
  label: string;
  removeHref: string;
}

/** What is chosen in the panel, each with the link that takes it off. The words and the order have their own controls. */
export function directoryChips(search: DirectorySearch): AppliedFilter[] {
  const chip = (key: string, label: string | undefined | false, patch: Partial<DirectorySearch>) =>
    label ? [{ key, label, removeHref: directoryHref({ ...search, ...patch, page: 1 }) }] : [];
  return [
    ...chip('ciudad', search.city && cityName(search.city), { city: undefined }),
    ...chip('tipo', search.kind?.label, { kind: undefined }),
    ...chip('envio', search.delivery && 'Con delivery', { delivery: false }),
    ...chip('fuera', search.offApp && 'Fuera de apps de delivery', { offApp: false }),
    ...chip('carta', search.withMenu && 'Con carta y precios', { withMenu: false }),
    ...chip('sincarta', search.withoutMenu && 'Sin carta todavía', { withoutMenu: false }),
  ];
}

/** The orders of the directory, as its select shows them. */
export const DIRECTORY_SORTS: readonly { value: SortWord; label: string }[] = [
  { value: 'mejores', label: 'Mejor puntuados' },
  { value: 'populares', label: 'Más opiniones' },
  { value: 'nombre', label: 'Por nombre' },
];
export const directorySortWord = (sort: DirectorySearch['sort']): SortWord => SORT_WORDS[sort];

export function directoryHref(search: Partial<DirectorySearch>): string {
  const query = directoryParams(search).toString();
  return query ? `/restaurantes?${query}` : '/restaurantes';
}

export function directoryQuery(search: DirectorySearch, limit: number): PlaceQuery {
  return {
    q: search.q,
    city: search.city,
    kinds: search.kind ? [search.kind.kind] : undefined,
    onApp: search.offApp || search.withoutMenu ? false : search.delivery ? true : undefined,
    hasMenu: search.withMenu ? true : search.withoutMenu ? false : undefined,
    sort: search.sort,
    page: search.page,
    limit,
  };
}
