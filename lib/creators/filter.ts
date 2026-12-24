import { KINDS, kindBySlug } from '../places';
import { manyOf, readableQuery } from '../search';
import { normalize } from '../text';
import { byCreators, newest, person, type Business, type BusinessVideo } from './businesses';
import { PLATFORMS, type Platform, type Verdict } from './schema';

/** Filters of /videos. They run in the browser over the whole list; the URL keeps them shareable. Pure, tested in tests/creators-businesses.test.ts. */

export const VIDEO_SORTS = { influencers: 'Más influencers primero', nuevos: 'Últimos videos primero', nombre: 'Por nombre' } as const;
export type VideoSort = keyof typeof VIDEO_SORTS;

/** What they thought, in the choices worth offering: hardly any opinion is plainly bad. */
export const VIDEO_VERDICTS = { favoritos: 'De sus favoritos', peros: 'Con peros o no le gustó' } as const;
export type VideoVerdict = keyof typeof VIDEO_VERDICTS;
const VERDICTS_OF: Record<VideoVerdict, readonly Verdict[]> = { favoritos: ['mejor'], peros: ['regular', 'malo'] };

export interface VideoFilters {
  texto: string;
  /** Slugs of cities and barrios (any of them). */
  zona: string[];
  /** URL words of kinds of place (any of them). */
  tipo: string[];
  red?: Platform;
  /** Creators, by a name their videos carry (any of them); `person` knows their other ones. */
  quien: string[];
  opinion?: VideoVerdict;
  orden?: VideoSort;
}

export const EMPTY_VIDEO_FILTERS: VideoFilters = { texto: '', zona: [], tipo: [], quien: [] };

const KIND_SLUGS = Object.fromEntries(KINDS.map(({ slug, label }) => [slug, label]));
const oneOf = <T extends string>(value: string | null, options: Record<T, unknown>): T | undefined => (value && Object.hasOwn(options, value) ? (value as T) : undefined);
const MAX_VALUES = 30;

export function parseVideoFilters(query: URLSearchParams): VideoFilters {
  return {
    texto: (query.get('texto') ?? '').slice(0, 80),
    zona: [...new Set(query.getAll('zona').flatMap((value) => value.split(',')))].filter((slug) => /^[a-z0-9-]{2,80}$/.test(slug)).slice(0, MAX_VALUES),
    tipo: manyOf(query.getAll('tipo'), KIND_SLUGS),
    red: oneOf(query.get('red'), PLATFORMS),
    // One parameter each: a channel's name may have a comma.
    quien: [...new Set(query.getAll('quien'))].filter(Boolean).slice(0, MAX_VALUES),
    opinion: oneOf(query.get('opinion'), VIDEO_VERDICTS),
    orden: oneOf(query.get('orden'), VIDEO_SORTS),
  };
}

export function videoQuery({ texto, zona, tipo, red, quien, opinion, orden }: VideoFilters): string {
  const params = new URLSearchParams();
  const set = (key: string, value: string | undefined) => value && params.set(key, value);
  set('texto', texto.trim());
  set('zona', zona.join(','));
  set('tipo', tipo.join(','));
  set('red', red);
  for (const creator of quien) params.append('quien', creator);
  set('opinion', opinion);
  set('orden', orden);
  return readableQuery(params);
}

/** The filters in use, by name: what analytics get, never the words typed. */
export const videoFilterNames = (filters: VideoFilters): string[] =>
  (['texto', 'zona', 'tipo', 'red', 'quien', 'opinion'] as const).filter((key) => (key === 'texto' ? filters.texto.trim() : filters[key]?.length));

/** Nothing chosen, the order kept. */
export const withoutVideoFilters = ({ orden }: VideoFilters): VideoFilters => ({ ...EMPTY_VIDEO_FILTERS, orden });

export interface VideoChip {
  key: string;
  label: string;
  remove: Partial<VideoFilters>;
}

/** Everything chosen in the panel, one removable chip per value. */
export function videoChips({ zona, tipo, red, quien, opinion }: VideoFilters, zones: Record<string, string>): VideoChip[] {
  const without = (values: string[], value: string) => values.filter((item) => item !== value);
  return [
    ...zona.map((value) => ({ key: `zona-${value}`, label: Object.hasOwn(zones, value) ? zones[value] : value, remove: { zona: without(zona, value) } })),
    ...tipo.map((value) => ({ key: `tipo-${value}`, label: kindBySlug(value)?.label ?? value, remove: { tipo: without(tipo, value) } })),
    ...(red ? [{ key: 'red', label: PLATFORMS[red], remove: { red: undefined } }] : []),
    ...quien.map((value) => ({ key: `quien-${value}`, label: value, remove: { quien: without(quien, value) } })),
    ...(opinion ? [{ key: 'opinion', label: VIDEO_VERDICTS[opinion], remove: { opinion: undefined } }] : []),
  ];
}

/** Whether one video is what they ask for: network, person and opinion hold together, not each in another video. */
function matches({ platform, creator, verdict }: BusinessVideo, { red, quien, opinion }: VideoFilters): boolean {
  return (!red || platform === red) && (quien.length === 0 || quien.some((name) => person(name) === person(creator))) && (!opinion || VERDICTS_OF[opinion].includes(verdict));
}

const any = (chosen: readonly string[], values: readonly (string | null)[]): boolean => chosen.length === 0 || values.some((value) => value !== null && chosen.includes(value));

/** Without apostrophes, of which names have four kinds: "larrys" finds "LARRY´S". */
const searchable = (text: string): string => normalize(text.replace(/['’‘´`]/g, ''));

/** Where the words typed are looked for: the business, its branches, what was eaten and who went. */
const textOf = ({ name, about, branches, videos }: Business): string =>
  searchable([name, about, ...branches.flatMap((branch) => [branch.name, branch.where]), ...videos.flatMap(({ product, creator }) => [product ?? '', creator])].join(' '));

const COMPARE: Record<VideoSort, (a: Business, b: Business) => number> = {
  influencers: byCreators,
  nuevos: (a, b) => b.latest.localeCompare(a.latest) || byCreators(a, b),
  nombre: (a, b) => a.name.localeCompare(b.name, 'es'),
};

/** The businesses that pass every filter, ordered. In each one the videos asked for go first, as the card opens with one of them, and the newest of those is its date. */
export function filterBusinesses(businesses: readonly Business[], filters: VideoFilters): Business[] {
  const words = searchable(filters.texto).split(' ').filter(Boolean);
  const aboutVideos = Boolean(filters.red || filters.opinion || filters.quien.length > 0);
  return businesses
    .filter((business) => {
      if (!any(filters.zona, business.zones) || !any(filters.tipo, [business.kind])) return false;
      if (aboutVideos && !business.videos.some((video) => matches(video, filters))) return false;
      if (words.length === 0) return true;
      const text = textOf(business);
      return words.every((word) => text.includes(word));
    })
    .map((business) => {
      if (!aboutVideos) return business;
      const asked = business.videos.filter((video) => matches(video, filters));
      return { ...business, latest: newest(asked), videos: [...asked, ...business.videos.filter((video) => !matches(video, filters))] };
    })
    .sort(COMPARE[filters.orden ?? 'influencers']);
}

export interface VideoFacet {
  value: string;
  label: string;
  count: number;
}

/** What the list can be filtered by, with how many businesses each choice has; the most common first. */
export function videoFacets(
  businesses: readonly Business[],
  zones: Record<string, string>,
): { zones: VideoFacet[]; kinds: VideoFacet[]; platforms: Platform[]; creators: VideoFacet[] } {
  const count = (valuesOf: (business: Business) => readonly (string | null)[], label: (value: string) => string): VideoFacet[] => {
    const counts = new Map<string, number>();
    for (const business of businesses) for (const value of new Set(valuesOf(business))) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].map(([value, total]) => ({ value, label: label(value), count: total })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'));
  };
  // Someone with a name per network is one choice, under the name most videos carry.
  const called = new Map<string, Map<string, number>>();
  for (const { creator } of businesses.flatMap(({ videos }) => videos)) {
    const names = called.get(person(creator)) ?? new Map<string, number>();
    called.set(person(creator), names.set(creator, (names.get(creator) ?? 0) + 1));
  }
  const nameOf = new Map([...called].map(([who, names]) => [who, [...names].sort(([, a], [, b]) => b - a)[0][0]]));
  const used = new Set(businesses.flatMap(({ videos }) => videos.map(({ platform }) => platform)));
  return {
    zones: count(
      (business) => business.zones,
      (slug) => zones[slug] ?? slug,
    ),
    kinds: count(
      ({ kind }) => [kind],
      (slug) => kindBySlug(slug)?.label ?? slug,
    ),
    platforms: (Object.keys(PLATFORMS) as Platform[]).filter((platform) => used.has(platform)),
    creators: count(
      ({ videos }) => videos.map(({ creator }) => nameOf.get(person(creator))!),
      (creator) => creator,
    ),
  };
}
