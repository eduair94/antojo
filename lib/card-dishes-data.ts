import 'server-only';
import { idBatches } from './branch-search';
import { DISHES_SHOWN, packRows, showcase, type CardPlace, type PackedRows } from './card-places';
import { cardPlaces } from './card-places-data';
import { searchPlaceProducts, searchProducts, type PlaceProductHit, type ProductHit } from './catalog';
import { cartaIsDish, cartaRows, kitchensOf, offerRows, onlyPriced } from './data';
import { limitConcurrency } from './limit';
import type { OfferRow } from './offer-table';
import { ownMenus } from './own-menus';
import { isDishProduct } from './taxonomy';
import { placeRef } from './taxonomy/line-labels';
import { normalize } from './text';

/**
 * The dishes of the places on /descuentos-con-tarjeta. A place's are read the
 * first time somebody sees it and kept for six hours, so nothing is read for
 * the places nobody looks at: 28 branches are 4 requests, about half a second.
 * A dish searched is asked of every branch with a discount, 28 a request:
 * "milanesa" was 24 requests, 2.4 s and 469 lines of 189 branches (2027-01-02);
 * the answer is the same for everybody, so it is kept too. Two searches run at
 * once at most: every page of the site shares the catalog client's slots.
 */

const FRESH_MS = 6 * 3_600_000;
const PAGE = 100;
/** Lines read of each branch to pick its dishes from: the newest with a photo. */
const LINES = 12;
/** For a branch whose newest lines are drinks or have no photo: its dearest ones, which are dishes. */
const DEEPER = { lines: 20, branches: 5 };
/** Lines read of a place's own menu. */
const OWN_LINES = 60;
/** Words searched whose answer is kept. */
const MAX_SEARCHES = 80;
const SEARCH_FRESH_MS = 30 * 60_000;
const searchTurns = limitConcurrency(2);
/** Searches that may wait for their turn: about 10 s for the last one. */
const MAX_WAITING = 6;
/** Dishes this old still serve while the catalog does not answer, and how soon they are asked for again. */
const STALE_MS = 24 * 3_600_000;
const RETRY_MS = 5 * 60_000;

/** More new searches at once than the catalog should take. */
export class SearchesBusy extends Error {}

const OWN = 'carta:';
const isOwn = (id: string) => id.startsWith(OWN);

async function everyLine(vendorId: string, perVendor: number): Promise<ProductHit[]> {
  const ask = (page: number) => searchProducts({ vendorId, perVendor, withImage: true, sort: 'newest', limit: PAGE, page });
  const first = await ask(1);
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.total / PAGE) - 1) }, (_, index) => ask(index + 2)));
  return [first, ...rest].flatMap(({ items }) => items);
}

/** Lines as rows, each with whether the app says it is among the most ordered. */
async function appRows(hits: ProductHit[]): Promise<(OfferRow & { popular: boolean })[]> {
  const [own, kitchens] = await Promise.all([ownMenus(), kitchensOf(hits)]);
  return offerRows(hits, own, kitchens).map((row, index) => ({ ...row, popular: hits[index].product.mostOrdered === true }));
}

async function appDishes(ids: string[]): Promise<[string, OfferRow[]][]> {
  const lines = (await Promise.all(idBatches(ids).map((batch) => everyLine(batch, LINES)))).flat();
  const dishes = onlyPriced(lines);
  const found = new Set(dishes.map(({ vendor }) => vendor.id));
  const without = ids.filter((id) => !found.has(id));
  const again = Array.from({ length: Math.ceil(without.length / DEEPER.branches) }, (_, index) =>
    searchProducts({ vendorId: without.slice(index * DEEPER.branches, (index + 1) * DEEPER.branches).join(','), perVendor: DEEPER.lines, sort: 'price_desc', limit: PAGE }),
  );
  // A café may sell nothing but coffee.
  const deeper = onlyPriced(
    (await Promise.all(again)).flatMap(({ items }) => items),
    { drinks: true },
  );
  const byBranch = Map.groupBy(await appRows([...dishes, ...deeper]), ({ vendorId }) => vendorId);
  return ids.map((id) => [id, showcase(byBranch.get(id) ?? [])]);
}

const priced = (hits: PlaceProductHit[]) => hits.filter((hit) => cartaIsDish(undefined, hit));

async function ownDishes(id: string): Promise<[string, OfferRow[]]> {
  const { items } = await searchPlaceProducts({ placeIds: [id.slice(OWN.length)], sort: 'price_desc', limit: OWN_LINES });
  const lines = priced(items);
  const dishes = lines.filter(({ product, place }) => place && isDishProduct(placeRef(product, place)));
  const shown = dishes.length > 0 ? dishes : lines;
  return [id, showcase(cartaRows(shown, await kitchensOf(shown)))];
}

/** `due`: when to read them again. */
interface KeptDishes {
  readAt: number;
  due: number;
  rows: Promise<OfferRow[]>;
}
const kept = new Map<string, KeptDishes>();

/** The dishes of a place from a read on its way; if it fails, the ones before it. */
function keep(id: string, read: Promise<[string, OfferRow[]][]>, now: number): void {
  const before = kept.get(id);
  const entry: KeptDishes = {
    readAt: now,
    due: now + FRESH_MS,
    rows: read.then(
      (dishes) => dishes.find(([of]) => of === id)?.[1] ?? [],
      (error: unknown) => {
        if (!before || now - before.readAt >= STALE_MS) {
          // Not kept: the next visitor asks again.
          if (kept.get(id) === entry) kept.delete(id);
          throw error;
        }
        entry.readAt = before.readAt;
        entry.due = Date.now() + RETRY_MS;
        return before.rows;
      },
    ),
  };
  kept.set(id, entry);
}

/** The dishes to show of some places of the page; an id that is not one of them, or whose read failed, is left out. `missed`: the ones to ask for again. Throws when none could be read. */
export async function dishesOf(ids: readonly string[]): Promise<PackedRows & { missed: string[] }> {
  const known = new Set((await cardPlaces())?.flatMap((place) => (place.menu ? [place.id] : [])));
  const wanted = [...new Set(ids)].filter((id) => known.has(id));
  const now = Date.now();
  const missing = wanted.filter((id) => now >= (kept.get(id)?.due ?? 0));
  const app = missing.filter((id) => !isOwn(id));
  const reads = [
    ...(app.length > 0 ? [{ ids: app, read: appDishes(app) }] : []),
    ...missing.filter(isOwn).map((id) => ({ ids: [id], read: ownDishes(id).then((entry) => [entry]) })),
  ];
  for (const { ids: asked, read } of reads) {
    for (const id of asked) keep(id, read, now);
  }
  const answers = await Promise.allSettled(wanted.map((id) => kept.get(id)!.rows));
  const read = answers.filter((answer) => answer.status === 'fulfilled');
  const failure = answers.find((answer) => answer.status === 'rejected');
  if (failure && read.length === 0) throw failure.reason;
  return { ...packRows(read.flatMap(({ value }) => value)), missed: wanted.filter((_, index) => answers[index].status === 'rejected') };
}

const searches = new Map<string, { at: number; rows: Promise<PackedRows> }>();

async function search(q: string, places: readonly CardPlace[]): Promise<PackedRows> {
  const menus = places.filter(({ menu }) => menu).map(({ id }) => id);
  const [app, own] = await Promise.all([
    Promise.all(
      idBatches(menus.filter((id) => !isOwn(id))).map((vendorId) => searchProducts({ vendorId, q, match: 'name', perVendor: DISHES_SHOWN, sort: 'price_asc', limit: PAGE })),
    ),
    Promise.all(
      idBatches(menus.filter(isOwn).map((id) => id.slice(OWN.length))).map((batch) =>
        searchPlaceProducts({ placeIds: batch.split(','), q, match: 'name', sort: 'price_asc', limit: PAGE }),
      ),
    ),
  ]);
  // Somebody may look for a coffee or a beer.
  const lines = onlyPriced(
    app.flatMap(({ items }) => items),
    { drinks: true },
  );
  const ownLines = [...Map.groupBy(priced(own.flatMap(({ items }) => items)), ({ place }) => place?.id).values()].flatMap((hits) => hits.slice(0, DISHES_SHOWN));
  const kitchens = await kitchensOf(lines, ownLines);
  return packRows([...offerRows(lines, await ownMenus(), kitchens), ...cartaRows(ownLines, kitchens)]);
}

/** The lines with these words (`searchWords`) at every place of the page, cheapest first. Throws when the catalog does not answer, and `SearchesBusy` when too many wait. */
export async function dishesNamed(q: string): Promise<PackedRows> {
  const words = normalize(q);
  const before = searches.get(words);
  if (before && Date.now() - before.at < SEARCH_FRESH_MS) return before.rows;
  const places = await cardPlaces();
  if (!places) throw new Error('the places with a discount are not known');
  if (searchTurns.waiting() >= MAX_WAITING) throw new SearchesBusy('too many searches at once');
  const entry = { at: Date.now(), rows: searchTurns(() => search(words, places)) };
  searches.delete(words);
  searches.set(words, entry);
  if (searches.size > MAX_SEARCHES) searches.delete(searches.keys().next().value!);
  entry.rows.catch(() => searches.get(words) === entry && searches.delete(words));
  return entry.rows;
}
