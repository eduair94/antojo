import type { Zone } from '../catalog';
import { distanceKm, nearestZone } from '../insights';
import { kindInfo, placePath, ratingText } from '../places';
import { normalize, slugify } from '../text';
import type { CreatorPlace, CreatorsData } from './schema';
import { byUse, withVideo, type PlaceVideo } from './select';

/**
 * The list of /videos: one card per business that some creator gives an
 * opinion of. The branches a video talks about at once are one business, or
 * ten cards of a chain would show the same video; so are those of `CHAINS`,
 * which different videos went to. Pure, tested in
 * tests/creators-businesses.test.ts.
 */

export interface BusinessVideo extends PlaceVideo {
  /** Which branch they went to, when the business has several and the video is about one. */
  where: string | null;
}

export interface Business {
  /** Path of its page: also its identity on the list. */
  path: string;
  /** Id for analytics, as the place pages send it. */
  contextId: string;
  name: string;
  /** URL word of its kind of place ("cafeterias"); null when unknown. */
  kind: string | null;
  /** "Cafetería · Av. Brasil 2912, Montevideo". */
  about: string;
  rating: string | null;
  /** Slugs of its cities and, in Montevideo, of the barrios it is in or next to. */
  zones: string[];
  /** Its branches, when there are several. */
  branches: { path: string; name: string; where: string }[];
  /** People who made the videos. */
  creators: number;
  /** The same, without paid videos: what the order counts. */
  unpaid: number;
  /** YYYY-MM-DD of the newest video. */
  latest: string;
  videos: BusinessVideo[];
}

/** Around a barrio's center, as its own page looks for places (lib/zone-places.ts). */
const IN_BARRIO_KM = 1;
/** A place between barrios goes to the closest one. */
const NEXT_TO_BARRIO_KM = 3;

type Barrio = Pick<Zone, 'name' | 'lat' | 'lng'> & { slug: string };

/**
 * Chains whose branches are one card even when no video names them together,
 * by the start of their name (as `normalize` leaves it). Looked at one by one:
 * two places called "Flora" have nothing to do with each other.
 */
const CHAINS = ['baipa', 'freddo', 'il mondo della pizza', 'kfc', 'la pasiva', 'la tabla de tere', 'wantan'];

const pathOf = (place: CreatorPlace): string => (place.branch ? `/local/${place.id}` : placePath(place));
const keyOf = (id: string, branch: boolean): string => `${branch ? 'v' : 'g'}${id}`;
const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** Google's street without its code for a point ("4W6V+3CC, Av. Arocena"), its coordinates nor the postal code; the number of a door or a kilometer stays. */
const streetOf = ({ street }: CreatorPlace): string | null =>
  street
    ?.replace(/^[2-9C-X]{4,8}\+[2-9C-X]{2,3}\b,?\s*/, '')
    .replace(/^[1-9]\d{4}\s+(?=\p{L})/u, '')
    .split(/,\s+/)
    .map((part) => part.trim())
    .filter((part) => /\p{L}/u.test(part) || /^\d{1,4}$/.test(part))
    .join(', ') || null;
/** What two entries of Google for one door share, however each writes the street: "San Jose 1193" and "S. José 1193". */
const doorOf = (place: CreatorPlace): string | null => {
  const door = /([a-zñ]+) (\d{2,5})\b/.exec(normalize(streetOf(place) ?? ''));
  return door && place.city ? `${door[0]} ${normalize(place.city)}` : null;
};
const joined = (parts: (string | null | undefined | false)[], by: string): string => parts.filter(Boolean).join(by);
const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/** "@re_comiendo_" on TikTok and "@re_comiendo___" on Instagram are one person. */
export const person = (creator: string): string => creator.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** YYYY-MM-DD of the newest of some videos; there is at least one. */
export const newest = (videos: readonly BusinessVideo[]): string => videos.reduce((latest, { at }) => (at > latest ? at : latest), '');

function barriosOf({ city, lat, lng }: CreatorPlace, barrios: readonly Barrio[]): Barrio[] {
  if (city !== 'Montevideo' || lat == null || lng == null) return [];
  const point = { lat, lng };
  const closest = nearestZone(point, [...barrios], NEXT_TO_BARRIO_KM);
  return barrios.filter((barrio) => barrio === closest || distanceKm(point, barrio) <= IN_BARRIO_KM);
}

/** Keys that some list names together, as one group each. */
function groups(together: readonly (readonly string[])[]): Map<string, string> {
  const parent = new Map<string, string>();
  const root = (key: string): string => {
    const up = parent.get(key) ?? key;
    if (up === key) return key;
    const top = root(up);
    parent.set(key, top);
    return top;
  };
  for (const keys of together)
    for (const key of keys) {
      if (!parent.has(key)) parent.set(key, key);
      parent.set(root(key), root(keys[0]));
    }
  return new Map([...parent.keys()].map((key) => [key, root(key)]));
}

export interface BusinessList {
  /** The one more people made a video of first. */
  businesses: Business[];
  /** Name of every zone in `Business.zones`. */
  zones: Record<string, string>;
}

/** `barrios`: Montevideo's; with none (the catalog did not answer) only cities tell places apart. */
export function businessList({ videos, opinions, places }: CreatorsData, barrios: readonly Barrio[]): BusinessList {
  const known = new Map(places.map((place) => [keyOf(place.id, place.branch), place]));
  const about = opinions
    .map((opinion) => ({
      opinion,
      keys: (opinion.placeIds.length > 0 ? opinion.placeIds.map((id) => keyOf(id, false)) : opinion.vendorIds.map((id) => keyOf(id, true))).filter((key) => known.has(key)),
    }))
    .filter(({ keys }) => keys.length > 0);
  const named = unique(about.flatMap(({ keys }) => keys));
  const chains = CHAINS.map((chain) => named.filter((key) => `${normalize(known.get(key)!.name)} `.startsWith(`${chain} `)));
  const groupOf = groups([...about.map(({ keys }) => keys), ...chains]);
  const members = Map.groupBy(groupOf.keys(), (key) => groupOf.get(key)!);
  const said = Map.groupBy(about, ({ keys }) => groupOf.get(keys[0])!);
  const zones: Record<string, string> = {};

  const businesses = [...members].map(([group, keys]): Business => {
    // Of the entries Google has for one door, the one people rate. Then the shortest name: it is the business's own, without "Pocitos" or "take away".
    const doors = new Set<string>();
    const branches = keys
      .map((key) => known.get(key)!)
      .sort((a, b) => (b.ratingCount ?? 0) - (a.ratingCount ?? 0))
      .filter((place) => {
        const door = doorOf(place);
        if (door && doors.has(door)) return false;
        if (door) doors.add(door);
        return true;
      })
      .sort((a, b) => a.name.length - b.name.length);
    const [main] = branches;
    const several = branches.length > 1;
    const cities = unique(branches.flatMap(({ city }) => (city ? [capitalize(city)] : [])));
    for (const city of cities) zones[slugify(city)] ??= city;
    const near = unique(branches.flatMap((place) => barriosOf(place, barrios)));
    for (const { slug, name } of near) zones[slug] ??= name;
    const list = said
      .get(group)!
      .map(({ opinion, keys: [key, ...others] }): BusinessVideo => {
        const place = known.get(key)!;
        return { ...withVideo(videos, opinion), where: several && others.length === 0 ? (streetOf(place) ?? place.name) : null };
      })
      .sort(byUse);
    const people = (some: readonly BusinessVideo[]) => new Set(some.map(({ creator }) => person(creator))).size;
    return {
      path: pathOf(main),
      contextId: main.branch ? main.id : `g${main.id}`,
      name: main.name,
      kind: main.kind && kindInfo(main.kind).slug,
      about: joined(
        [
          main.kind && kindInfo(main.kind).one,
          several ? `${branches.length} locales en ${cities.length > 2 ? `${cities.length} ciudades` : cities.join(' y ')}` : joined([streetOf(main), cities[0]], ', '),
        ],
        ' · ',
      ),
      rating: several ? null : ratingText(main.rating, main.ratingCount),
      zones: unique([...cities.map(slugify), ...near.map(({ slug }) => slug)]),
      branches: several ? branches.map((place) => ({ path: pathOf(place), name: place.name, where: joined([streetOf(place), place.city], ', ') })) : [],
      creators: people(list),
      unpaid: people(list.filter(({ ad }) => !ad)),
      latest: newest(list),
      videos: list,
    };
  });
  return { businesses: businesses.sort(byCreators), zones };
}

export const byCreators = (a: Business, b: Business): number => b.unpaid - a.unpaid || b.latest.localeCompare(a.latest) || a.name.localeCompare(b.name, 'es');
