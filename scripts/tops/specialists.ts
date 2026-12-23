/**
 * Places that are about one food, whether or not people name them on the
 * Internet: their score on Google Maps is one about that food. Pure, tested
 * in tests/tops-specialists.test.ts.
 */
import type { Entity } from './entities';
import type { CatalogPlace, CatalogPlaces } from './common';
import { isBranchName, isGenericName, nameGroups } from './names';

/** By what Google calls them or, for a food with no kind of its own, by their name. */
const SPECIALISTS: Record<string, { kind?: CatalogPlace['kind']; name?: RegExp }> = {
  hamburguesa: { kind: 'burger' },
  pizza: { kind: 'pizzeria' },
  helado: { kind: 'ice_cream' },
  sushi: { kind: 'sushi' },
  parrilla: { kind: 'parrilla' },
  bizcochos: { kind: 'bakery' },
  cafe: { kind: 'cafe' },
  chivito: { name: /chivit/i },
  milanesa: { name: /milanes/i },
  empanadas: { name: /empanad/i },
  pasta: { name: /\bpastas?\b|raviol/i },
  shawarma: { name: /shawar|kebab|[aá]rabe|armeni|lehmey/i },
  ramen: { name: /ramen|\bwok\b|corean|\bchin[ao]s?\b|asi[aá]tic|\bthai/i },
  torta: { name: /\btortas?\b(?! frita)|postre|pasteler|(?<!para )reposter|cheesecake/i },
};

/** Foods people buy packaged more than they go out for: Google Maps has no score for a brand. */
export const PACKAGED = new Set(['alfajor', 'pancho']);

export function isSpecialist(food: string, { kind, name }: Pick<CatalogPlace, 'kind' | 'name'>): boolean {
  const rule = SPECIALISTS[food];
  return rule !== undefined && (rule.kind === kind || rule.name?.test(name) === true);
}

const capital = (word: string) => word.charAt(0).toLocaleUpperCase('es') + word.slice(1).toLocaleLowerCase('es');

/** The name alone: without what comes after it ("Lu-Café | Pocitos"), decorative letters or shouting ("JOFI CAFÉ"). */
export function shortName(name: string): string {
  const plain = name.normalize('NFKC').trim();
  const short = plain.split(/\s+[-–|·•]\s+|\s*[|,(]/)[0].trim() || plain;
  const isShouted = short.length > 5 && /\s/.test(short) && short === short.toLocaleUpperCase('es');
  return isShouted ? short.split(' ').map(capital).join(' ') : short;
}

/**
 * Businesses of the catalog nobody named, by food; the ones people name
 * (`named`) keep the places they have. The catalog is read once for every food.
 */
export function unnamedSpecialists(catalog: CatalogPlaces, named: readonly Entity[]): (food: string) => Entity[] {
  const taken = new Set(named.flatMap(({ placeIds }) => placeIds));
  const byId = new Map(catalog.places.map((place) => [place.id, place]));
  const groups = nameGroups({ places: catalog.places.filter((place) => !place.closed), vendors: [] })
    // "Pastelería" alone tells nobody where to go, and there are several.
    .filter(({ name, placeIds }) => !placeIds.some((id) => taken.has(id)) && !isGenericName(name))
    .map(({ key, name, placeIds }) => {
      // Nobody said that its namesakes of other towns are the same business: only those of the best known one's.
      const known = placeIds.map((id) => byId.get(id)!).sort((a, b) => (b.ratingCount ?? 0) - (a.ratingCount ?? 0));
      const places = known.filter(({ city }) => city === known[0].city);
      return { key, name: shortName(name), places, reviews: places.reduce((sum, { ratingCount }) => sum + (ratingCount ?? 0), 0) };
    })
    .sort((a, b) => a.name.length - b.name.length || b.reviews - a.reviews);

  return (food) => {
    const result: Entity[] = [];
    for (const { key, name, places } of groups) {
      if (!places.some((place) => isSpecialist(food, place))) continue;
      // A branch of one people name is already judged with it.
      if (named.some((entity) => isBranchName(name, entity.name))) continue;
      const placeIds = places.map(({ id }) => id);
      const vendorIds = places.flatMap((place) => place.vendorIds);
      const chain = result.find((entity) => isBranchName(name, entity.name));
      if (chain) {
        chain.placeIds.push(...placeIds);
        chain.vendorIds.push(...vendorIds);
      } else result.push({ id: `catalog:${key}`, name, kind: 'local', placeIds, vendorIds });
    }
    return result;
  };
}
