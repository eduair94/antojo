import type { OfferRow } from './offer-table';
import { parseChannels, type OrderChannels } from './order-channels';
import { lowestPrice } from './own-price';

/**
 * The visitor's favorites: places, lines of a place's menu ("la muzza de
 * Trouville") and dishes in general, each with what it takes to order again
 * in one tap. Pure functions only; components/favorites/favorite-store.ts
 * keeps them in the browser and favorite-sync.ts in the account.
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

export interface FavoriteBook {
  /** Newest first. */
  items: Favorite[];
  /** Ids saved or removed here that the account does not have yet. */
  pending: string[];
}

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

function text(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;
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
  const savedAt = Number(raw.savedAt);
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
    savedAt: Number.isFinite(savedAt) ? savedAt : 0,
  };
}

/** A stored list, cleaned: broken rows and repeated ids dropped, newest first. */
export function parseFavorites(value: unknown): Favorite[] {
  const byId = new Map<string, Favorite>();
  for (const row of Array.isArray(value) ? value : []) {
    const favorite = toFavorite(row);
    if (favorite && !byId.has(favorite.id)) byId.set(favorite.id, favorite);
  }
  return newestFirst([...byId.values()]);
}

export function parseFavoriteBook(value: unknown): FavoriteBook {
  if (!value || typeof value !== 'object') return EMPTY_FAVORITES;
  const raw = value as Record<string, unknown>;
  return {
    items: parseFavorites(raw.items),
    pending: Array.isArray(raw.pending) ? [...new Set(raw.pending.filter((id): id is string => typeof id === 'string'))] : [],
  };
}

function newestFirst(items: Favorite[]): Favorite[] {
  return items.sort((a, b) => b.savedAt - a.savedAt).slice(0, MAX_FAVORITES);
}

const withPending = (pending: string[], id: string) => [...pending.filter((other) => other !== id), id];

export function isFavorite(book: FavoriteBook, id: string): boolean {
  return book.items.some((item) => item.id === id);
}

/** Saves it, first in the list. The oldest goes when the list is full. */
export function addFavorite(book: FavoriteBook, favorite: Favorite): FavoriteBook {
  return { items: newestFirst([favorite, ...book.items.filter((item) => item.id !== favorite.id)]), pending: withPending(book.pending, favorite.id) };
}

export function removeFavorite(book: FavoriteBook, id: string): FavoriteBook {
  if (!isFavorite(book, id)) return book;
  return { items: book.items.filter((item) => item.id !== id), pending: withPending(book.pending, id) };
}

/**
 * The list to keep, from this device's and the account's: the account's,
 * except for what changed here and has not reached it (saved here: kept;
 * removed here: gone). So a heart tapped before the account was read, or
 * without a connection, is not lost, and one removed on another device does
 * not come back from this one's copy.
 */
export function resolveFavorites(local: FavoriteBook, account: Favorite[]): Favorite[] {
  const changed = new Set(local.pending);
  return newestFirst([...local.items.filter((item) => changed.has(item.id)), ...account.filter((item) => !changed.has(item.id))]);
}

/**
 * The book after the account took what `sent` had pending: `merged` is what it
 * holds now. What changed here while that was on its way stays pending.
 */
export function settleFavorites(sent: FavoriteBook, current: FavoriteBook, merged: Favorite[]): FavoriteBook {
  const find = (book: FavoriteBook, id: string) => book.items.find((item) => item.id === id);
  const pending = current.pending.filter((id) => !sent.pending.includes(id) || find(sent, id) !== find(current, id));
  return { items: resolveFavorites({ items: current.items, pending }, merged), pending };
}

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
