import type { OfferRow } from './offer-table';
import { parseChannels, type OrderChannels } from './order-channels';
import { lowestPrice } from './own-price';
import { dropItem, hasItem, parseItems, parsePending, putItem, resolveItems, settleItems, storedText as text, storedTime, type SavedBook } from './saved-list';

/**
 * The visitor's favorites: places, lines of a place's menu ("la muzza de
 * Trouville") and dishes in general, each with what it takes to order again
 * in one tap. Pure functions only, on top of lib/saved-list.ts;
 * components/favorites/favorite-store.ts keeps them in the browser and in the
 * account.
 */

export type FavoriteKind =
  /** A place to eat. */
  | 'lugar'
  /** One line of one place's menu. */
  | 'linea'
  /** A dish or drink, wherever it is sold. */
  | 'plato';

export interface Favorite {
  /** `lugar:app:12`, `linea:carta:<Google id>:<product id>`, `plato:/plato/ramen`. */
  id: string;
  kind: FavoriteKind;
  name: string;
  /** The place that sells a line, or a place's address. */
  detail?: string;
  /** Its page on this site. */
  href: string;
  image?: string;
  /** UYU, as last seen, with its date. */
  price?: number;
  seenAt?: string;
  order: OrderChannels;
  /** Milliseconds since the epoch. */
  savedAt: number;
}

/** What a page hands to the heart button; the time is added on the tap. */
export type NewFavorite = Omit<Favorite, 'savedAt'>;

export type FavoriteBook = SavedBook<Favorite>;

export const EMPTY_FAVORITES: FavoriteBook = { items: [], pending: [] };
/** firestore.rules enforces the same number. */
export const MAX_FAVORITES = 100;

/** A place as the ids name it: a delivery-app branch or a Google Maps place. */
export type PlaceRef = `app:${string}` | `carta:${string}`;

export const placeId = (place: PlaceRef) => `lugar:${place}`;
export const lineId = (place: PlaceRef, product: string) => `linea:${place}:${product}`;
export const dishId = (path: string) => `plato:${path}`;

/** A line of a dish's list, ready to save: what it costs at its cheapest and how to order it. */
export function rowFavorite(
  row: Pick<OfferRow, 'key' | 'source' | 'vendorId' | 'vendor' | 'product' | 'href' | 'image' | 'price' | 'ownPrice' | 'observedAt' | 'order'>,
): NewFavorite {
  // The key is "<branch>-<product>" or "carta-<Google id>-<product>" (offerRows, cartaRows).
  const place: PlaceRef = row.source === 'carta' ? (row.vendorId as PlaceRef) : `app:${row.vendorId}`;
  const product = row.key.slice(row.vendorId.length + 1);
  return {
    id: lineId(place, product),
    kind: 'linea',
    name: row.product,
    ...(row.vendor ? { detail: row.vendor } : {}),
    href: row.href,
    ...(row.image ? { image: row.image } : {}),
    price: lowestPrice(row),
    seenAt: row.observedAt,
    order: row.order,
  };
}

/** The id analytics know a place by ("12", "g123"), as its own page reports it; undefined for a dish. */
export function contactId(id: string): string | undefined {
  const [kind, source, place] = id.split(':');
  if (kind === 'plato' || !place) return undefined;
  return source === 'carta' ? `g${place}` : place;
}

const KINDS: readonly FavoriteKind[] = ['lugar', 'linea', 'plato'];

/** A path of this site, never another host ("//x.com"). */
const isPath = (value: string) => /^\/(?![/\\])/.test(value);

/** One favorite from untrusted storage; null when anything needed is missing. */
export function toFavorite(value: unknown): Favorite | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const id = text(raw.id, 200);
  const name = text(raw.name, 200);
  const href = text(raw.href, 300);
  const kind = KINDS.find((known) => known === raw.kind);
  if (!id || !name || !href || !kind || !id.startsWith(`${kind}:`) || !isPath(href)) return null;
  const image = text(raw.image, 1000);
  const detail = text(raw.detail, 200);
  const price = Number(raw.price);
  const seenAt = text(raw.seenAt, 40);
  return {
    id,
    kind,
    name,
    ...(detail ? { detail } : {}),
    href,
    ...(image && (isPath(image) || /^https:\/\//.test(image)) ? { image } : {}),
    ...(raw.price != null && Number.isFinite(price) && price > 0 ? { price } : {}),
    ...(seenAt && !Number.isNaN(Date.parse(seenAt)) ? { seenAt } : {}),
    order: parseChannels(raw.order),
    savedAt: storedTime(raw.savedAt),
  };
}

/** A stored list, cleaned: broken rows and repeated ids dropped, newest first. */
export function parseFavorites(value: unknown): Favorite[] {
  return parseItems(value, toFavorite, MAX_FAVORITES);
}

export function parseFavoriteBook(value: unknown): FavoriteBook {
  if (!value || typeof value !== 'object') return EMPTY_FAVORITES;
  const raw = value as Record<string, unknown>;
  return { items: parseFavorites(raw.items), pending: parsePending(raw.pending) };
}

export const isFavorite = (book: FavoriteBook, id: string): boolean => hasItem(book, id);
/** Saves it, first in the list. The oldest goes when the list is full. */
export const addFavorite = (book: FavoriteBook, favorite: Favorite): FavoriteBook => putItem(book, favorite, MAX_FAVORITES);
export const removeFavorite = (book: FavoriteBook, id: string): FavoriteBook => dropItem(book, id);
export const resolveFavorites = (local: FavoriteBook, account: Favorite[]): Favorite[] => resolveItems(local, account, MAX_FAVORITES);
export const settleFavorites = (sent: FavoriteBook, current: FavoriteBook, merged: Favorite[]): FavoriteBook => settleItems(sent, current, merged, MAX_FAVORITES);

/** What the server knows today about a favorite (`/api/favoritos`); absent fields were not read. */
export interface FavoriteUpdate {
  price?: number;
  seenAt?: string;
  order?: OrderChannels;
  /** Where it is and whether it delivers, to say if it reaches the visitor's address. */
  place?: { lat: number; lng: number; delivers: boolean | null };
  /** Google Maps says it closed for good: nothing to order there. */
  closed?: true;
}

/**
 * The favorite with today's price and contacts over the ones it was saved
 * with: a phone the place no longer has goes. Only the saved link to the
 * delivery app stays when the answer has none, because the read of a Google
 * Maps place does not look for it.
 */
export function freshen(favorite: Favorite, update: FavoriteUpdate | undefined): Favorite & Pick<FavoriteUpdate, 'closed' | 'place'> {
  if (!update) return favorite;
  if (update.closed) return { ...favorite, closed: true, order: {} };
  const { app } = favorite.order;
  return { ...favorite, ...update, order: update.order ? { ...(app ? { app } : {}), ...update.order } : favorite.order };
}

/** Favorites the server is asked about in one request. */
export const REFRESH_BATCH = 20;

export interface FavoriteQuery {
  place: { source: 'app' | 'carta'; id: string };
  /** The menu line: its product id and the name to look it up by. */
  line?: { id: string; name: string };
}

/** What to read for a favorite; null for a dish (nothing to refresh) and for an id that is not one. */
export function favoriteQuery(id: unknown, name: unknown): FavoriteQuery | null {
  if (typeof id !== 'string' || id.length > 200) return null;
  const match = /^(lugar|linea):(app|carta):(\d{1,20})(?::(.+))?$/.exec(id);
  if (!match || (match[1] === 'linea') !== Boolean(match[4])) return null;
  const place = { source: match[2] as 'app' | 'carta', id: match[3] };
  if (match[1] === 'lugar') return { place };
  const line = text(name, 200);
  return line ? { place, line: { id: match[4], name: line } } : null;
}
