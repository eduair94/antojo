import 'server-only';
import { appBranches } from './app-branches';
import type { Spot } from './card-discounts';
import { cardDiscounts } from './card-discounts-data';
import { kindOfCuisines, type CardPlace } from './card-places';
import { catalogAsPage, searchPlaces, type Place } from './catalog';
import { keptRead } from './kept-read';
import { listedWhere } from './listed-places';
import { kindInfo, placePath } from './places';

/**
 * Every place to eat with a card discount, for /descuentos-con-tarjeta: the
 * branches of the delivery app and the places only Google Maps lists, each
 * once. Nothing here is asked place by place: the branches are in memory
 * (lib/app-branches.ts), the places come from the listing the sitemap left on
 * disk, and the discounts of each are looked up in memory. Measured on
 * 2027-01-02 over 3,380 branches and 17,414 places: 1.5 s of matching in all,
 * split by pages of the listing, for 681 branches and 768 other places. The
 * list is kept for three hours, like the discounts; which ones are in force
 * is looked at on every call.
 */

const FRESH_MS = 3 * 3_600_000;
/** The list is on a page of its own and in the answer of its route: a visitor can wait for the first one. */
const FIRST_READ_MS = 12_000;
/** /buscar goes on without the branches after 2.5 s; this list is nothing without them. */
const BRANCHES_MS = 60_000;
/** Pages of 100 read without a stored listing (development, the build): then only places with a menu of their own. */
const MAX_PAGES = 20;

/** Some addresses come as "- Los Meros 28". */
const streetOf = (street: string | null) => street?.replace(/^[\s\-–,.]+/, '') || null;

type Known = Omit<CardPlace, 'cards'>;

const spotOf = ({ name, lat, lng, city }: Spot): Spot => ({ name, lat, lng, city });

async function placesWithMenu(): Promise<Place[]> {
  const places: Place[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { items } = await searchPlaces({ hasMenu: true, sort: 'name', page, limit: 100 });
    places.push(...items);
    if (items.length < 100) break;
  }
  return places;
}

async function read(): Promise<Known[]> {
  const started = Date.now();
  // Nobody waits here longer than FIRST_READ_MS: what is late serves the next visitor.
  const [finder, branches] = await Promise.all([cardDiscounts(), appBranches(BRANCHES_MS)]);
  if (!branches) throw new Error('the branches of the app are not known');
  const has = (spot: Spot) => finder.summary(spotOf(spot)) !== null;
  const wanted = (place: Place) => !place.closed && !kindInfo(place.kind).shop && (place.vendorIds.length > 0 || has(place));
  const listed = await listedWhere(wanted);
  const places = listed.length > 0 ? listed : (await placesWithMenu()).filter(wanted);

  const placeOf = new Map(places.flatMap((place) => place.vendorIds.map((id) => [id, place] as const)));
  const onApp = branches.flatMap(({ id, name, city, street, lat, lng, rating, logo, cuisines }): Known[] => {
    if (!name || lat == null || lng == null || !has({ name, city, lat, lng })) return [];
    const place = placeOf.get(id);
    return [
      {
        id,
        name,
        href: `/local/${id}`,
        city,
        street: streetOf(street),
        lat,
        lng,
        rating: rating ?? place?.rating ?? null,
        kind: place?.kind ?? kindOfCuisines(cuisines),
        logo: logo ?? null,
        menu: true,
      },
    ];
  });
  const shown = new Set(onApp.map(({ id }) => id));
  const offApp = places.flatMap((place): Known[] => {
    if (place.vendorIds.some((id) => shown.has(id)) || !has(place)) return [];
    const { id, name, city, street, lat, lng, rating, ratingCount, kind, logo, menuItems } = place;
    return [
      {
        id: `carta:${id}`,
        name,
        href: placePath(place),
        city,
        street: streetOf(street),
        lat,
        lng,
        rating: ratingCount ? rating : null,
        kind,
        logo: logo ?? null,
        menu: (menuItems ?? 0) > 0,
      },
    ];
  });
  console.info(`[card-places] ${onApp.length} branches and ${offApp.length} other places with a discount, in ${Date.now() - started} ms`);
  return [...onApp, ...offApp];
}

const known = keptRead({ name: 'card-places', read: () => catalogAsPage(read), none: null, freshMs: FRESH_MS, firstReadMs: FIRST_READ_MS });

/** The places with what cards take off there today. Null when it is not known this time. */
export async function cardPlaces(): Promise<CardPlace[] | null> {
  const finder = await cardDiscounts();
  if (finder.size === 0) return null;
  const places = await known();
  return (
    places?.flatMap((place) => {
      const cards = finder.summary(spotOf(place));
      return cards ? [{ ...place, cards }] : [];
    }) ?? null
  );
}
