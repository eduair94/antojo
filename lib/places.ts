/**
 * Places to eat from Google Maps (the catalog's /v1/places): kinds, URLs,
 * opening hours and the directory's search parameters. Pure, tested in
 * tests/places.test.ts.
 */
import type { Place, PlaceKind, PlaceQuery, PlaceSort } from './catalog';
import { slugify } from './text';

export interface KindInfo {
  kind: PlaceKind;
  /** URL value ("pizzerias"). */
  slug: string;
  /** Plural, for chips and titles. */
  label: string;
  /** Singular, for a card. */
  one: string;
}

/** Display order: what people look for first. */
export const KINDS: KindInfo[] = [
  { kind: 'restaurant', slug: 'restaurantes', label: 'Restaurantes', one: 'Restaurante' },
  { kind: 'parrilla', slug: 'parrillas', label: 'Parrillas', one: 'Parrilla' },
  { kind: 'pizzeria', slug: 'pizzerias', label: 'Pizzerías', one: 'Pizzería' },
  { kind: 'burger', slug: 'hamburgueserias', label: 'Hamburgueserías', one: 'Hamburguesería' },
  { kind: 'sushi', slug: 'sushi', label: 'Sushi y japonesa', one: 'Sushi' },
  { kind: 'takeaway', slug: 'para-llevar', label: 'Rotiserías y para llevar', one: 'Para llevar' },
  { kind: 'fast_food', slug: 'comida-rapida', label: 'Comida rápida', one: 'Comida rápida' },
  { kind: 'cafe', slug: 'cafeterias', label: 'Cafeterías', one: 'Cafetería' },
  { kind: 'bar', slug: 'bares', label: 'Bares', one: 'Bar' },
  { kind: 'bakery', slug: 'panaderias', label: 'Panaderías y confiterías', one: 'Panadería' },
  { kind: 'ice_cream', slug: 'heladerias', label: 'Heladerías', one: 'Heladería' },
];

const BY_KIND = new Map(KINDS.map((info) => [info.kind, info]));
const BY_SLUG = new Map(KINDS.map((info) => [info.slug, info]));

export function kindInfo(kind: PlaceKind): KindInfo {
  return BY_KIND.get(kind) ?? KINDS[0];
}

export function kindBySlug(slug: string | undefined): KindInfo | undefined {
  return slug ? BY_SLUG.get(slug) : undefined;
}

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

export function directoryHref(search: Partial<DirectorySearch>): string {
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
  const query = params.toString();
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
