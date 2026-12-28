import type { Zone } from './catalog';
import { branchLabel, chainOf, chainPath } from './chains';
import { cityName } from './format';
import { nearestZone } from './insights';
import { DEFAULT_ZONE, zoneLabel, zonePath, zoneSlug, type Place } from './location';
import { directoryHref, KINDS, kindPath } from './places';
import { normalize } from './text';

/**
 * Searches that name a place and not a dish: "pocitos", "punta del este",
 * "heladerías", "la pasiva". The menus hold no such product, so they found
 * nothing ("pocitos" was corrected to "ojitos") or a stray dish of that name.
 * Each has its own page: these are the links to it. Pure, tested.
 */
export interface NamedLink {
  href: string;
  label: string;
}

/** Zones of one name in several cities ("Centro"): Montevideo's first, and no more than these. */
const MOST_ZONES = 3;

const plain = (word: string) => normalize(word).replace(/s$/, '');

function kindLinks(q: string, city: string): NamedLink[] {
  const word = plain(q);
  const info = KINDS.find(({ slug, label, one, heading, also }) => [slug.replaceAll('-', ' '), label, one, heading, also].some((name) => name && plain(name) === word));
  // Montevideo has a page of every kind of place to eat; elsewhere, and for shops, the directory filters by it.
  const href = info && (city === DEFAULT_ZONE && !info.shop ? kindPath(city, info.kind) : directoryHref({ city, kind: info }));
  return info && href ? [{ href, label: `${info.heading ?? info.label} en ${cityName(city)}` }] : [];
}

function zoneLinks(q: string, zones: readonly Zone[]): NamedLink[] {
  const name = normalize(q);
  return zones
    .filter((zone) => normalize(zone.name) === name)
    .sort((a, b) => Number(b.city === DEFAULT_ZONE) - Number(a.city === DEFAULT_ZONE))
    .slice(0, MOST_ZONES)
    .flatMap((zone) => [
      { href: zonePath(zone), label: `Dónde comer en ${zoneLabel(zone)}` },
      { href: `/buscar?zona=${zoneSlug(zone)}`, label: `Cartas de ${zoneLabel(zone)}` },
    ]);
}

/** The pages of the city, barrio, kind of place or chain a search names; empty when it names none. `city`: where the visitor is looking. */
export function namedLinks(q: string, zones: readonly Zone[], city: string): NamedLink[] {
  const chain = chainOf(q.trim());
  const itself = chain && branchLabel(chain, q.trim()) === null;
  return [...zoneLinks(q, zones), ...kindLinks(q, city), ...(itself ? [{ href: chainPath(chain), label: `${chain.name}: precios y locales` }] : [])];
}

/** Farther than this from every zone, a point is in no city the catalog knows. */
const CITY_KM = 30;

/** The city a search looks at: its zone's, or the one closest to the visitor's address. */
export function searchCity({ location, zoneId }: Pick<Place, 'location' | 'zoneId'>, zones: readonly Zone[]): string {
  if (zoneId) return zoneId.split('/')[0];
  const { lat, lng } = location;
  return (lat != null && lng != null && nearestZone({ lat, lng }, [...zones], CITY_KM)?.city) || DEFAULT_ZONE;
}

/** What a search that shows nothing says: only that the words are nowhere here when no filter left them out and the menus list no line of them (`listed`: some do, as an extra or without a price). */
export function nothingFound({ q, place, filtered, listed }: { q?: string; place: Pick<Place, 'label' | 'delivery' | 'zoneId'>; filtered: boolean; listed: boolean }): string {
  // The delivery menus only: the places' own menus are listed apart, and may well have it.
  const where = `en las cartas para delivery ${place.zoneId ? `de ${place.label}` : place.delivery ? 'cerca de tu dirección' : place.label}`;
  if (filtered) return q ? `Con esos filtros no hay nada de «${q}» ${where}.` : `No hay productos ${where} con esos filtros.`;
  if (!q) return `No hay productos ${where}.`;
  return listed ? `«${q}» aparece ${where}, pero no como un plato.` : `No encontramos «${q}» ${where}.`;
}
