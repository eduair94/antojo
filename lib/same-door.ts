import { isGenericName, ownWords } from './business-name';
import type { Place } from './catalog';
import { distanceMeters } from './contact-match';
import { slugify } from './text';

const SAME_DOOR_METRES = 40;
/** Shorter than this, two names that start alike prove nothing. */
const MIN_ALIKE = 6;
/** What a business is, not its name: "La Cantina" is not the "Cantina del Olivol" next door. */
const KINDS = new Set(['cantina', 'marisqueria']);

/** Where an app branch is and how it is called. */
export interface Branch {
  name: string | null;
  lat: number | null;
  lng: number | null;
}

/**
 * The place on Google Maps an app branch works in when the catalog does not
 * link them: the same door, and a name that starts alike ("Yin Yang" and
 * "YinYang Café"). Only a branch without a place of its own is looked up.
 */
export function placeAtDoor<P extends Pick<Place, 'name' | 'lat' | 'lng' | 'vendorIds' | 'closed'>>({ name, lat, lng }: Branch, places: readonly P[]): P | null {
  if (!name || lat == null || lng == null) return null;
  const key = (text: string) => slugify(text).replace(/-/g, '');
  const alike = (other: string) => {
    const [short, long] = [key(name), key(other)].sort((a, b) => a.length - b.length);
    const [first, second] = [ownWords(name)[0], ownWords(other)[0]];
    return (
      (short.length >= MIN_ALIKE && !isGenericName(name) && !isGenericName(other) && long.startsWith(short)) ||
      (first === second && first.length >= MIN_ALIKE && !isGenericName(first) && !KINDS.has(first))
    );
  };
  const near = places.flatMap((place) => {
    // A thousandth of a degree is about 100 m: most places are left out without a distance.
    if (place.vendorIds.length > 0 || place.closed || place.lat == null || place.lng == null || Math.abs(place.lat - lat) > 0.001 || Math.abs(place.lng - lng) > 0.001) return [];
    const metres = distanceMeters({ lat, lng }, { lat: place.lat, lng: place.lng });
    return metres <= SAME_DOOR_METRES && alike(place.name) ? [{ place, metres }] : [];
  });
  return near.sort((a, b) => a.metres - b.metres)[0]?.place ?? null;
}
