/**
 * From written names to businesses: "Rudy", "rudy burgers" and "Rudy (Pocitos)"
 * are one. Pure, tested in tests/tops-names.test.ts.
 */
import { normalize } from '../../lib/text';
import type { CatalogPlace, ResolvedName } from './common';

export interface Entity {
  id: string;
  name: string;
  kind: 'local' | 'marca';
  placeIds: string[];
  vendorIds: string[];
}

/** The part of a name that tells businesses apart: "Pizzería Rodelú" and "Rodelu" are the same. */
const GENERIC =
  /\b(pizzer[ií]a|pizza|chiviter[ií]a|chivitos?|hamburgueser[ií]a|burgers?|burguers?|helader[ií]a|helados?|panader[ií]a|confiter[ií]a|empanadas?|sushi|parrilla(da)?|restaurante?|resto|bar|caf[eé]|cafeter[ií]a|alfajor(es)?|el|la|los|las|lo de)\b/g;

export function entityKey(name: string): string {
  const plain = normalize(name).replace(/[^a-z0-9ñ& ]+/g, ' ');
  const own = plain.replace(GENERIC, ' ').replace(/\s+/g, ' ').trim();
  return (own.length >= 3 ? own : plain).replace(/\s+/g, '');
}

/**
 * Groups resolved names into businesses. Two names are the same business when
 * they share a place or a branch of the catalog, or when one of them is not in
 * the catalog and they are written the same. Returns the business of each
 * name; names that are nothing ("ninguno") are left out.
 */
export function entities(names: Readonly<Record<string, ResolvedName>>, people: (key: string) => number): Map<string, Entity> {
  const parent = new Map<string, string>();
  const find = (node: string): string => {
    const up = parent.get(node) ?? node;
    if (up === node) return node;
    const root = find(up);
    parent.set(node, root);
    return root;
  };
  const join = (a: string, b: string) => parent.set(find(a), find(b));

  const valid = Object.entries(names).filter(([, { status }]) => status !== 'ninguno');
  for (const [key, { name, placeIds, vendorIds }] of valid) {
    for (const id of placeIds) join(`name:${key}`, `place:${id}`);
    for (const id of vendorIds) join(`name:${key}`, `vendor:${id}`);
  }
  // A name Claude found nowhere is still the listed business that is written the same ("burger king."),
  // word by word: "Gaucho Burgers" is not the grill "El Gaucho".
  const listed = new Map<string, string>();
  const sweet = (key: string) => (key.endsWith('|dulce') ? '|dulce' : '');
  const exact = (key: string, name: string) =>
    normalize(name)
      .replace(/[^a-z0-9ñ]+/g, ' ')
      .trim() + sweet(key);
  for (const [key, { name, placeIds, vendorIds }] of valid) {
    const known = listed.get(exact(key, name));
    if (placeIds.length + vendorIds.length > 0 && (!known || people(key) > people(known))) listed.set(exact(key, name), key);
  }
  for (const [key, { name, placeIds, vendorIds }] of valid) {
    if (placeIds.length + vendorIds.length > 0) continue;
    const same = listed.get(exact(key, name));
    join(`name:${key}`, same ? `name:${same}` : `own:${entityKey(name)}${sweet(key)}`);
  }

  const groups = new Map<string, string[]>();
  for (const [key] of valid) {
    const root = find(`name:${key}`);
    groups.set(root, [...(groups.get(root) ?? []), key]);
  }
  const result = new Map<string, Entity>();
  for (const [root, keys] of groups) {
    keys.sort((a, b) => people(b) - people(a) || a.localeCompare(b));
    const members = keys.map((key) => names[key]);
    const brands = keys.filter((key) => names[key].status === 'marca').reduce((sum, key) => sum + people(key), 0);
    const all = keys.reduce((sum, key) => sum + people(key), 0);
    const entity: Entity = {
      id: root,
      name: members[0].name,
      kind: brands * 2 > all ? 'marca' : 'local',
      placeIds: [...new Set(members.flatMap((member) => member.placeIds))],
      vendorIds: [...new Set(members.flatMap((member) => member.vendorIds))],
    };
    for (const key of keys) result.set(key, entity);
  }
  return result;
}

/**
 * The places of a business without its small namesakes: "El Fogón" of Tala, with
 * 3 reviews, is not a branch of the one of Montevideo with 7,000. A place of
 * another town with a tenth of the reviews of the best known one, and no
 * delivery branch of its own, is left out: it would show a ranking nobody gave it.
 */
export function withoutNamesakes<T extends Pick<CatalogPlace, 'city' | 'ratingCount' | 'vendorIds'>>(places: readonly T[]): T[] {
  const reviews = ({ ratingCount }: T) => ratingCount ?? 0;
  const known = places.reduce<T | undefined>((best, place) => (!best || reviews(place) > reviews(best) ? place : best), undefined);
  return places.filter((place) => place.city === known?.city || place.vendorIds.length > 0 || reviews(place) * 10 >= reviews(known!));
}
