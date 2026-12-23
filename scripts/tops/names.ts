/**
 * From the name people write ("lo de marcos", "Burgertime") to the places of
 * the catalog it may be. Pure, tested in tests/tops-names.test.ts; Claude
 * picks among these candidates (resolve.ts).
 */
import { normalize } from '../../lib/text';
import type { CatalogPlaces } from './common';

/** Words that say what a place is, not which one: they never decide a match alone. */
const GENERIC = new Set(
  `the el la los las lo le de del da di y e en al a con
  burger burgers burguer burguers hamburguesa hamburguesas hamburgueseria pizza pizzas pizzeria chivito chivitos chiviteria milanesa milanesas empanada empanadas
  sushi helado helados heladeria parrilla parrillada parrilladas asador pasta pastas fabrica panaderia confiteria bizcochos rotiseria cafe cafeteria coffee bakery
  bar restaurante restaurant resto restobar pub grill comidas comida food carrito carro foodtruck delivery casa rincon sucursal local montevideo uruguay uy alfajor alfajores`
    .split(/\s+/)
    .filter(Boolean),
);

const words = (name: string) =>
  normalize(name)
    .split(/[^a-z0-9ñ&]+/)
    .filter(Boolean);

const LINKING = new Set(['the', 'el', 'la', 'los', 'las', 'lo', 'le', 'de', 'del', 'da', 'di', 'y', 'e', 'en', 'al', 'a', 'con']);

/** Says what it is and nothing else: "Fábrica de pastas". Two places called so are not the same business. */
export const isGenericName = (name: string): boolean => words(name).every((word) => GENERIC.has(word));

/** A branch adds its street or neighbourhood to the name: "Makai Helados Gorlero", of "Makai Helados". One word in common is not enough. */
export function isBranchName(name: string, of: string): boolean {
  const [long, short] = [name, of].map((text) => words(text).filter((word) => !LINKING.has(word)));
  return short.length >= 2 && long.length > short.length && !isGenericName(of) && short.every((word, index) => long[index] === word);
}

/** The words that tell a place from the others; all of them when every word is generic ("La Parrilla"). */
export function ownWords(name: string): string[] {
  const all = words(name);
  const own = all.filter((word) => !GENERIC.has(word));
  return own.length ? own : all;
}

/** Same name however it is written: "Rudy Burgers", "rudy" and "Lo de Rudy" share it. */
export function nameKey(name: string): string {
  return ownWords(name).join(' ');
}

const squash = (name: string) => words(name).join('');

function bigrams(text: string): Set<string> {
  const result = new Set<string>();
  for (let index = 0; index < text.length - 1; index++) result.add(text.slice(index, index + 2));
  return result;
}

function alike(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const pair of a) if (b.has(pair)) shared++;
  return a.size + b.size ? (2 * shared) / (a.size + b.size) : 0;
}

/** Places of the catalog with the same name: one, or a chain's branches. */
export interface NameGroup {
  key: string;
  name: string;
  placeIds: string[];
  vendorIds: string[];
  kinds: string[];
  cities: string[];
  /** Google reviews of all of them: the known one among namesakes. */
  reviews: number;
  closed: boolean;
}

/** The catalog by name: Google places, and delivery branches no place is linked to. */
export function nameGroups({ places, vendors }: CatalogPlaces): NameGroup[] {
  const groups = new Map<string, NameGroup>();
  const group = (name: string, city: string | null) => {
    // Namesakes of different towns are different places until somebody says otherwise; a chain writes its name the same.
    const key = squash(name);
    const known = groups.get(key) ?? { key, name, placeIds: [], vendorIds: [], kinds: [], cities: [], reviews: 0, closed: true };
    if (city && !known.cities.includes(city)) known.cities.push(city);
    groups.set(key, known);
    return known;
  };
  const linked = new Set<string>();
  for (const place of places) {
    const into = group(place.name, place.city);
    into.placeIds.push(place.id);
    into.vendorIds.push(...place.vendorIds);
    for (const id of place.vendorIds) linked.add(id);
    if (!into.kinds.includes(place.kind)) into.kinds.push(place.kind);
    into.reviews += place.ratingCount ?? 0;
    if (place.closed !== 'permanent') into.closed = false;
  }
  for (const vendor of vendors) {
    if (linked.has(vendor.id) || !vendor.name) continue;
    const into = group(vendor.name, vendor.city);
    into.vendorIds.push(vendor.id);
    into.closed = false;
  }
  return [...groups.values()];
}

export class NameIndex {
  private readonly entries: { group: NameGroup; own: Set<string>; squashed: string; pairs: Set<string> }[];

  constructor(groups: NameGroup[]) {
    this.entries = groups.map((group) => ({ group, own: new Set(ownWords(group.name)), squashed: squash(group.name), pairs: bigrams(ownWords(group.name).join('')) }));
  }

  /** The groups a written name may be, likeliest first. */
  candidates(name: string, limit = 10): NameGroup[] {
    const own = ownWords(name);
    const squashed = squash(name);
    const pairs = bigrams(own.join(''));
    const scored: { group: NameGroup; score: number }[] = [];
    for (const entry of this.entries) {
      const shared = own.filter((word) => entry.own.has(word)).length;
      const likeness = alike(pairs, entry.pairs);
      let score = 0;
      if (entry.squashed === squashed) score = 4;
      else if (shared === own.length) score = 3;
      else if (squashed.length >= 5 && entry.squashed.includes(squashed)) score = 2.5;
      else if (likeness >= 0.6) score = 1 + likeness;
      else if (shared > 0 && entry.own.size === shared) score = 1.5;
      if (score > 0) scored.push({ group: entry.group, score: score + likeness + Math.log10(1 + entry.group.reviews) / 4 });
    }
    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ group }) => group);
  }
}
