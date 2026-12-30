/**
 * The ranking of a food made from the menus: who sells it, what Google Maps'
 * reviewers score the place, how much the place is about it, and what people
 * say when somebody did. Pure, tested in tests/tops-carta.test.ts; the rules
 * are written for readers in components/tops/top-method.tsx: change both.
 */
import { TOP_TIER_ORDER, type TopEntry, type TopTier } from '../../lib/tops/schema';
import { distanceMeters } from '../../lib/contact-match';
import { productKey, slugify } from '../../lib/text';
import { googleScore, type Reviews } from './broad';
import type { CatalogBranch, CatalogPlace, CatalogPlaces, MenuLine } from './common';
import type { Entity } from './entities';
import { isBranchName, isGenericName, ownWords } from './names';
import { MIN_APPROVAL, MIN_PEOPLE, SHARE_FOR, tally, type Opinion, type Tally } from './rank';
import { shortName } from './specialists';

export interface Seller {
  entity: Entity;
  lines: MenuLine[];
}

/** The app writes some branches without the first space: "Donut City- Las Piedras". */
const businessName = (name: string) => shortName(name.replace(/(\S)- /g, '$1 - '));
/** One business writes "Vegan & Vegetarian" on a branch and "Vegan y Vegetarian" on another. */
const sameName = (name: string) => slugify(name.replace(/&/g, ' y '));

const SAME_DOOR_METRES = 40;
/** Shorter than this, two names that start alike prove nothing. */
const MIN_ALIKE = 6;
/** What a business is, not its name: "La Cantina" is not the "Cantina del Olivol" next door. */
const KINDS = new Set(['cantina', 'marisqueria']);

/**
 * The place on Google Maps an app branch works in when the catalog does not
 * link them: the same door, and a name that starts alike ("Yin Yang" and
 * "YinYang Café"). Only a branch without a place of its own is looked up.
 */
export function placeAtDoor<P extends Pick<CatalogPlace, 'name' | 'lat' | 'lng' | 'vendorIds' | 'closed'>>(
  { name, lat, lng }: Pick<CatalogBranch, 'name' | 'lat' | 'lng'>,
  places: readonly P[],
): P | null {
  if (lat == null || lng == null) return null;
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

/**
 * The businesses whose menu has the food. The ones people name (`named`) keep
 * the places they have; the rest are grouped by name, only with the places
 * that sell it: "Desmadre - Pocitos" and "Desmadre - Centro" are one.
 */
export function sellers(catalog: CatalogPlaces, named: readonly Entity[], lines: readonly MenuLine[]): Seller[] {
  const places = new Map(catalog.places.map((place) => [place.id, place]));
  const branches = new Map(catalog.vendors.map((branch) => [branch.id, branch]));
  const placeOf = new Map<string, CatalogPlace | null>(catalog.places.flatMap((place) => place.vendorIds.map((id) => [id, place] as const)));
  const owner = new Map<string, Entity>();
  for (const entity of named) for (const id of [...entity.placeIds, ...entity.vendorIds]) owner.set(id, entity);
  const cities = new Map(
    named.map((entity) => [
      entity.id,
      new Set([...entity.placeIds.map((id) => places.get(id)?.city), ...entity.vendorIds.map((id) => branches.get(id)?.city)].flatMap((city) => (city ? [slugify(city)] : []))),
    ]),
  );

  const found = new Map<string, Seller>();
  const add = (entity: Entity, line: MenuLine, placeId: string | undefined, vendorId: string | null) => {
    const seller = found.get(entity.id) ?? { entity: { ...entity, placeIds: [...entity.placeIds], vendorIds: [...entity.vendorIds] }, lines: [] };
    if (placeId && !seller.entity.placeIds.includes(placeId)) seller.entity.placeIds.push(placeId);
    if (vendorId && !seller.entity.vendorIds.includes(vendorId)) seller.entity.vendorIds.push(vendorId);
    seller.lines.push(line);
    found.set(entity.id, seller);
  };

  const rest: { name: string; line: MenuLine; placeId: string | undefined }[] = [];
  for (const line of lines) {
    const branch = line.vendorId ? branches.get(line.vendorId) : undefined;
    if (branch && !placeOf.has(branch.id)) placeOf.set(branch.id, placeAtDoor(branch, catalog.places));
    const place = (line.placeId ? places.get(line.placeId) : placeOf.get(line.vendorId ?? '')) ?? undefined;
    if ((!place && !branch) || place?.closed === 'permanent') continue;
    // The app writes a chain's branches the same way; Google, each one as its owner did.
    const written = branch?.name || place!.name;
    const name = businessName(written);
    // "Donut City - Maldonado" says it is a branch; a namesake of another town does not.
    const isBranch = name !== written.trim();
    const city = slugify(branch?.city ?? place?.city ?? '');
    const known =
      owner.get(line.vendorId ?? '') ??
      owner.get(place?.id ?? '') ??
      named.find((entity) => (slugify(entity.name) === slugify(name) || isBranchName(name, entity.name)) && (isBranch || cities.get(entity.id)!.has(city)));
    if (known) add(known, line, place?.id, line.vendorId);
    else rest.push({ name, line, placeId: place?.id });
  }

  const chains: Entity[] = [];
  for (const { name, line, placeId } of rest.sort((a, b) => a.name.length - b.name.length)) {
    // "Panadería" alone is a different one each time.
    const id = `carta:${isGenericName(name) ? (placeId ?? line.vendorId) : sameName(name)}`;
    let entity = chains.find((chain) => chain.id === id || (placeId && chain.placeIds.includes(placeId)) || isBranchName(name, chain.name));
    if (!entity) chains.push((entity = { id, name, kind: 'local', placeIds: [], vendorIds: [] }));
    if (placeId) entity.placeIds.push(placeId);
    add(entity, line, placeId, line.vendorId);
  }
  return [...found.values()];
}

/**
 * The places and branches of a business whose menu has the food: the ones to
 * send people to. All of them when no menu says so (it is there because people
 * recommend it).
 */
export function whereSold<P extends Pick<CatalogPlace, 'id' | 'vendorIds'>, B extends Pick<CatalogBranch, 'id'>>(
  places: readonly P[],
  branches: readonly B[],
  lines: readonly MenuLine[],
): { places: P[]; branches: B[] } {
  const selling = new Set(lines.flatMap(({ vendorId, placeId }) => [vendorId, placeId]));
  const sold = {
    places: places.filter(({ id, vendorIds }) => selling.has(id) || vendorIds.some((branch) => selling.has(branch))),
    branches: branches.filter(({ id }) => selling.has(id)),
  };
  return sold.places.length + sold.branches.length > 0 ? sold : { places: [...places], branches: [...branches] };
}

/** How many different ones it makes, whatever the size or the pack, and whether it is among its most ordered. */
export function onMenu(lines: readonly MenuLine[]): NonNullable<TopEntry['menu']> {
  return { versions: Math.max(1, new Set(lines.map(({ name }) => productKey(name)).filter(Boolean)).size), popular: lines.some(({ popular }) => popular) };
}

/** Google weighs half. What people say of the food itself, almost a third; how much of the menu it takes, the rest. */
const WEIGHTS = { google: 0.5, talk: 0.3, menu: 0.2 };
/** From these on, more versions or more people prove nothing else. */
const MANY_VERSIONS = 8;
const MANY_PEOPLE = 10;
const upTo = (value: number, many: number) => Math.min(1, Math.log(Math.max(1, value)) / Math.log(many));

/** 0-1: a place with eight cinnamon rolls is about them; one more dessert on a long menu is worth nothing. */
export const menuScore = ({ versions, popular }: NonNullable<TopEntry['menu']>): number => Math.min(1, 0.7 * upTo(versions, MANY_VERSIONS) + (popular ? 0.3 : 0));

/** 0-1. On its own scale, not against the most named: with so few opinions, one person's would be the maximum. */
export const talkScore = ({ support, approval }: Pick<Tally, 'support' | 'approval'>): number => upTo(1 + support, 1 + MANY_PEOPLE) * approval;

export interface CartaCandidate {
  entity: string;
  reviews: Reviews | null;
  /** Null: people name it for this food, and no menu we read has it. */
  menu: TopEntry['menu'] | null;
}

export interface CartaRanked extends CartaCandidate {
  index: number;
  tier: TopTier;
  tally: Tally | null;
}

/** Without a score on Google, what an average place nobody reviewed gets. */
const UNKNOWN: Reviews = { rating: 4.35, count: 0 };

/** How much each source weighs, and what a menu is worth: the rankings by diet have their own (diets.ts). */
export interface CartaScale {
  weights: typeof WEIGHTS;
  menuScore: (menu: NonNullable<TopEntry['menu']>) => number;
}

export function rankCarta(
  candidates: readonly CartaCandidate[],
  opinions: readonly Opinion[],
  today: string,
  { weights, menuScore: worth }: CartaScale = { weights: WEIGHTS, menuScore },
): CartaRanked[] {
  const tallies = new Map(tally(opinions, today).map((row) => [row.entity, row]));
  return candidates
    .flatMap((candidate) => {
      const row = tallies.get(candidate.entity) ?? null;
      if (row && row.people >= MIN_PEOPLE && row.approval < MIN_APPROVAL) return [];
      const [said, sold] = [row && row.support > 0 ? talkScore(row) : 0, candidate.menu ? worth(candidate.menu) : 0];
      // Neither reviewed, nor named, nor about it: nothing to say of the place.
      if (!candidate.reviews && said + sold === 0) return [];
      const index = Math.round(100 * (weights.google * googleScore(candidate.reviews ?? UNKNOWN) + weights.talk * said + weights.menu * sold));
      return [{ ...candidate, index, tally: row }];
    })
    .sort((a, b) => b.index - a.index || (b.reviews?.count ?? 0) - (a.reviews?.count ?? 0) || a.entity.localeCompare(b.entity))
    .map((row, _, rows) => ({ ...row, tier: TOP_TIER_ORDER.find((tier) => row.index >= SHARE_FOR[tier] * rows[0].index)! }));
}
