import { daysText, type CardOffer, type DiscountPlace } from '../card-offers';
import type { PriceChange, Product, Vendor } from '../catalog';
import { chainOf } from '../chains';
import { videoUrl } from '../creators/player';
import { PLATFORMS, VERDICTS, type CreatorsData } from '../creators/schema';
import type { CardPick, NewLine, PriceMove, TopPickEntry, VideoPick } from './schema';

/**
 * What goes in the week's note, chosen by rules and not by a model. Pure,
 * tested in tests/weekly.test.ts. Every list names a place once.
 */

const DAY_MS = 86_400_000;
/** The first item of each key, in the order given. */
function firstOfEach<T>(items: readonly T[], keyOf: (item: T) => string): T[] {
  const taken = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    return !taken.has(key) && Boolean(taken.add(key));
  });
}

/** The brand of a branch: "KFC - Montevideo Shopping" and "KFC - Aventura Shopping" are one line of a note. */
const brandOf = (name: string): string =>
  chainOf(name)?.name ??
  name
    .split(/\s*-\s+/)[0]
    .trim()
    .toLowerCase();

/** Share of the known ids a new one must be past. On 2027-01-01 the 97th of 100 was id 651,000 and the newest 658,073. */
const MIN_JOINED_SHARE = 0.97;

/**
 * The branches that joined the delivery app. Its ids grow with time: one we
 * never saw with an old id is a place that came back (an ice cream shop after
 * the winter), not a new one. So it must also be past nearly all the ids known.
 */
export function joined<T extends { id: string }>(branches: readonly T[], known: readonly string[]): T[] {
  const ids = known
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (ids.length === 0) return [];
  const recent = ids[Math.floor(ids.length * MIN_JOINED_SHARE)];
  const seen = new Set(known);
  return branches.filter(({ id }) => !seen.has(id) && Number(id) > recent);
}

/** The new branches a note shows, one per brand and per door (one kitchen may sell under three names): the places of their own before the chains, then the longest menus. */
export function shownBranches<T extends Pick<Vendor, 'id' | 'name' | 'menuProducts' | 'address'>>(branches: readonly T[], shown = 8): T[] {
  const isChain = ({ name }: T) => Number(Boolean(chainOf(name)));
  const sorted = [...branches].sort((a, b) => isChain(a) - isChain(b) || b.menuProducts - a.menuProducts);
  const brands = firstOfEach(sorted, ({ name }) => brandOf(name ?? ''));
  return firstOfEach(brands, ({ id, address }) => address?.street?.trim().toLowerCase() || id).slice(0, shown);
}

/** "Promo 3x2", "2 x 1 pan de campo": what such a line holds changes with its price. */
const BUNDLE = /promo|combo|\b\d\s*x\s*\d\b|oferta/i;
export const isBundle = (name: string): boolean => BUNDLE.test(name);

/** A product's name as a menu writes it, without its stray spaces. */
export const tidy = (name: string): string => name.replace(/\s+/g, ' ').trim();

/** Smaller moves are no news; bigger ones are almost always another portion under the same name. */
const MOVE = { min: 5, max: 50 } as const;
const MIN_OFFER = 20;
const MIN_PRICE = 150;

type Priced = Pick<
  PriceChange,
  'kind' | 'at' | 'product' | 'vendor' | 'price' | 'previousPrice' | 'originalPrice' | 'previousOriginalPrice' | 'discountKnown' | 'previousObservedAt'
>;

/**
 * Price changes told apart: the list price went up or down, or it stayed and
 * an offer began. A change the source cannot tell apart is left out.
 */
export function priceMoves(changes: readonly Priced[], shown = 4): { ups: PriceMove[]; downs: PriceMove[]; offers: PriceMove[] } {
  const ups: PriceMove[] = [];
  const downs: PriceMove[] = [];
  const offers: PriceMove[] = [];
  // Only the newest change of a line counts: an offer that began and ended is no news.
  const latest = firstOfEach(
    [...changes].sort((a, b) => b.at.localeCompare(a.at)),
    ({ vendor, product }) => `${vendor.id}|${product.id}`,
  );
  for (const change of latest) {
    const { price, previousPrice, product, vendor } = change;
    if (change.kind !== 'price' || change.discountKnown !== true || !change.previousObservedAt || !price || !previousPrice || !vendor.name || isBundle(product.name)) continue;
    const list = Math.max(change.originalPrice ?? price, price);
    const before = Math.max(change.previousOriginalPrice ?? previousPrice, previousPrice);
    if (before < MIN_PRICE) continue;
    const line = { href: `/local/${vendor.id}`, place: vendor.name, city: vendor.city, product: tidy(product.name) };
    const moved = Math.round(((list - before) / before) * 100);
    const off = Math.round(((price - list) / list) * 100);
    if (Math.abs(moved) >= MOVE.min && Math.abs(moved) <= MOVE.max) (moved > 0 ? ups : downs).push({ ...line, before, price: list, pct: moved });
    else if (list === before && previousPrice === before && off <= -MIN_OFFER && off >= -70) offers.push({ ...line, before, price, pct: off });
  }
  const best = (moves: PriceMove[]) => {
    const sorted = moves.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct) || b.before - a.before || a.place.localeCompare(b.place, 'es'));
    // The branches of a brand move together, whatever each is called: one is enough.
    const brands = firstOfEach(sorted, ({ place }) => brandOf(place));
    return firstOfEach(brands, ({ product, before, price }) => `${product.toLowerCase()}|${before}|${price}`).slice(0, shown);
  };
  return { ups: best(ups), downs: best(downs), offers: best(offers) };
}

/** A line that a menu gained, before we know whether it is new or came back. */
export interface AddedLine extends Omit<NewLine, 'image'> {
  vendorId: string;
  productId: string;
}

/** Lines the menus gained, newest first and two of each place: no bundles and no extras of a few pesos. */
export function addedLines(changes: readonly Pick<PriceChange, 'kind' | 'at' | 'product' | 'vendor' | 'price' | 'previousObservedAt'>[], shown = 45): AddedLine[] {
  const perPlace = new Map<string, number>();
  return [...changes]
    .sort((a, b) => b.at.localeCompare(a.at))
    .flatMap(({ kind, at, product, vendor, price, previousObservedAt }): AddedLine[] => {
      // Without a reading before, the whole menu is new to us, not to the place.
      if (kind !== 'added' || !previousObservedAt || !vendor.name || !price || price < MIN_PRICE || isBundle(product.name)) return [];
      const taken = perPlace.get(vendor.id) ?? 0;
      if (taken >= 2) return [];
      perPlace.set(vendor.id, taken + 1);
      return [{ vendorId: vendor.id, productId: product.id, href: `/local/${vendor.id}`, place: vendor.name, city: vendor.city, product: tidy(product.name), price, at }];
    })
    .slice(0, shown);
}

const HOUR_MS = 3_600_000;

/**
 * Of the lines a menu gained, the ones it never had. Two of three came back
 * after some days off (sold out, or out of season): `found` is the line as the
 * menu has it, with the day we first saw it. One line of each brand.
 */
export function neverSeen(lines: readonly (AddedLine & { found: Pick<Product, 'firstSeenAt' | 'image'> | null })[], shown = 9): NewLine[] {
  const fresh = lines.filter(({ at, found }) => found?.firstSeenAt && Date.parse(found.firstSeenAt) >= Date.parse(at) - HOUR_MS);
  return firstOfEach(fresh, ({ place }) => brandOf(place))
    .slice(0, shown)
    .map(({ href, place, city, product, price, at, found }) => ({ href, place, city, product, price, at, image: found!.image }));
}

/** A branch joined in these days when no line of its menu was seen before them: the list of known ids may lack one. */
export const joinedSince = (menu: readonly Pick<Product, 'firstSeenAt'>[], from: string): boolean =>
  menu.length > 0 && menu.every(({ firstSeenAt }) => firstSeenAt !== undefined && firstSeenAt >= from);

/** A place of the site with the discounts in force there. */
export interface DiscountedPlace {
  href: string;
  name: string;
  city: string | null;
  /** How many people rated it: between two alike, the one more people know. */
  known: number;
  /** What it sells, in the delivery app's words ("Panchos", "Helados"): the first is not always the main one. */
  kinds: readonly string[];
  discount: DiscountPlace;
}

/** Discounts of one brand once, the ones that end soon first, then the biggest. Only those with a number, the cards and the days, and published for that very branch. */
export function cardPicks(places: readonly DiscountedPlace[], today: string, shown = 6): CardPick[] {
  const inDays = (days: number) => new Date(Date.parse(today) + days * DAY_MS).toISOString().slice(0, 10);
  // One that ends before the reader can go is no help.
  const [inTime, soon] = [inDays(3), inDays(10)];
  const endsSoon = ({ until }: CardOffer) => until !== null && until <= soon;
  const all = places.flatMap(({ href, name, city, known, kinds, discount }) =>
    (discount.otherBranches ? [] : discount.banks).flatMap(({ bank, offers }) =>
      offers
        .filter((offer) => offer.label && offer.pct && offer.daysKnown && (!offer.until || offer.until >= inTime))
        .map((offer) => ({ href, place: name, city, known, kinds, brand: brandOf(name), bank, offer })),
    ),
  );
  all.sort((a, b) => Number(endsSoon(b.offer)) - Number(endsSoon(a.offer)) || b.offer.pct! - a.offer.pct! || b.known - a.known || a.place.localeCompare(b.place, 'es'));
  const once = firstOfEach(all, ({ brand }) => brand);
  // At most two of a bank and two of a kind of place: one campaign, or the ice cream shops, would fill the list.
  const taken = new Map<string, number>();
  const varied = once.filter(({ bank, kinds }) => {
    const groups = [`bank ${bank}`, ...kinds.map((kind) => `kind ${kind}`)];
    if (groups.some((group) => (taken.get(group) ?? 0) >= 2)) return false;
    groups.forEach((group) => taken.set(group, (taken.get(group) ?? 0) + 1));
    return true;
  });
  return varied.slice(0, shown).map(({ href, place, city, bank, offer }) => ({
    href,
    place,
    city,
    bank,
    label: offer.label!,
    cards: offer.text,
    days: daysText(offer.days) || null,
    cap: offer.cap,
    until: offer.until,
  }));
}

/** The newest videos of creators, one per creator and place, the ones that were not paid first. */
export function videoPicks({ videos, opinions, places }: CreatorsData, hrefOf: (place: CreatorsData['places'][number]) => string, from: string, shown = 6): VideoPick[] {
  const byId = new Map(places.map((place) => [place.id, place]));
  const found = opinions.flatMap((opinion): VideoPick[] => {
    const video = videos[opinion.video];
    const place = [...opinion.placeIds, ...opinion.vendorIds].map((id) => byId.get(id)).find(Boolean);
    if (!video || !place || video.at < from) return [];
    return [
      {
        href: hrefOf(place),
        place: place.name,
        city: place.city,
        creator: video.creator,
        platform: PLATFORMS[video.platform],
        at: video.at,
        url: videoUrl(video, opinion.second),
        verdict: VERDICTS[opinion.verdict],
        product: opinion.product,
        said: opinion.said,
        ad: opinion.ad,
      },
    ];
  });
  found.sort((a, b) => Number(a.ad) - Number(b.ad) || b.at.localeCompare(a.at) || a.place.localeCompare(b.place, 'es'));
  return firstOfEach(
    firstOfEach(found, ({ place }) => place),
    ({ creator }) => creator,
  ).slice(0, shown);
}

/** What the picks need of a ranking (lib/tops/schema.ts). */
export interface Ranking {
  food: string;
  href: string;
  entries: { slug: string; name: string; kind: string; tier: string; people: number; inFavour: number; why: string | null; href: string | null }[];
}

/**
 * Three places people recommend, each from another ranking: the best placed
 * that no note named yet. The rankings take turns by the number of the week.
 */
export function topPicks(rankings: readonly Ranking[], named: ReadonlySet<string>, week: number, shown = 3): TopPickEntry[] {
  const turns = rankings.map((_, index) => rankings[(week * shown + index) % rankings.length]);
  const picks: TopPickEntry[] = [];
  for (const { food, href, entries } of turns) {
    if (picks.length === shown) break;
    const position = entries.findIndex(
      (entry) => entry.kind === 'local' && entry.href && entry.why && 'SA'.includes(entry.tier) && !named.has(entry.href) && !picks.some((pick) => pick.href === entry.href),
    );
    const entry = entries[position];
    if (!entry) continue;
    picks.push({
      href: entry.href!,
      place: entry.name,
      food,
      topHref: `${href}#${entry.slug}`,
      position: position + 1,
      people: entry.people,
      inFavour: entry.inFavour,
      why: entry.why!,
    });
  }
  return picks;
}

/** Weeks since a fixed Monday: it only gives the rankings their turn. */
export const weekNumber = (date: string): number => Math.floor((Date.parse(date) - Date.parse('2026-12-28')) / (7 * DAY_MS));
