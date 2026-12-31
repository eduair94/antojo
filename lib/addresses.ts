/**
 * Saved delivery addresses: the visitor's list, which one is in use, and the
 * search parameters an address adds. Pure functions only; the browser store
 * (components/address/address-store.ts) persists the list.
 */

export const ADDRESS_LABELS = ['Casa', 'Trabajo', 'Otra'] as const;
export const MAX_ADDRESSES = 8;
/** The longest name an address may have (the dialog's input and stored rows share it). */
export const MAX_LABEL_LENGTH = 30;

/** Distance a delivery search covers by default: most branches in the catalog deliver about this far. */
export const DELIVERY_RADIUS_KM = 3;
/** How far a dish's list looks when nothing within that distance fits: a short drive, past what places deliver. */
export const WIDE_RADIUS_KM = 20;

export interface Address {
  id: string;
  /** What the visitor calls it: "Casa", "Trabajo", or their own word. */
  label: string;
  /** Street and number as the visitor will recognize it. */
  line: string;
  /** Barrio and city, when known. */
  area?: string;
  lat: number;
  lng: number;
  /** Milliseconds since the epoch; the newest edit wins when two lists merge. */
  updatedAt: number;
}

export interface AddressBook {
  items: Address[];
  selectedId: string | null;
}

export const EMPTY_BOOK: AddressBook = { items: [], selectedId: null };

/** The kind of an address for analytics: its own name only when it is one of the offered labels. */
export function addressKind(label: string): (typeof ADDRESS_LABELS)[number] {
  return (ADDRESS_LABELS as readonly string[]).includes(label) ? (label as (typeof ADDRESS_LABELS)[number]) : 'Otra';
}

/** The name a new address gets, so adding one asks for nothing else: the first is "Casa", the next ones go by their street. */
export function freeLabel(book: AddressBook, line: string): string {
  if (!book.items.some((item) => item.label === ADDRESS_LABELS[0])) return ADDRESS_LABELS[0];
  return line.trim().slice(0, MAX_LABEL_LENGTH).trim() || 'Otra';
}

/** Uruguay's bounding box, a little wider than the coast. */
export function inUruguay(lat: number, lng: number): boolean {
  return lat < -30 && lat > -35.2 && lng < -53 && lng > -58.6;
}

function text(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;
}

/** One address from untrusted storage; null when anything needed is missing or outside Uruguay. */
export function toAddress(value: unknown): Address | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const id = text(raw.id, 40);
  const label = text(raw.label, MAX_LABEL_LENGTH);
  const line = text(raw.line, 120);
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  if (!id || !label || !line || !Number.isFinite(lat) || !Number.isFinite(lng) || !inUruguay(lat, lng)) return null;
  const updatedAt = Number(raw.updatedAt);
  return { id, label, line, area: text(raw.area, 120), lat, lng, updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0 };
}

/** The stored book, cleaned: bad rows dropped, duplicates by id removed, selection kept only if it exists. */
export function parseBook(value: unknown): AddressBook {
  if (!value || typeof value !== 'object') return EMPTY_BOOK;
  const raw = value as Record<string, unknown>;
  const seen = new Set<string>();
  const items: Address[] = [];
  for (const row of Array.isArray(raw.items) ? raw.items : []) {
    const address = toAddress(row);
    if (!address || seen.has(address.id)) continue;
    seen.add(address.id);
    items.push(address);
    if (items.length >= MAX_ADDRESSES) break;
  }
  const selectedId = typeof raw.selectedId === 'string' && seen.has(raw.selectedId) ? raw.selectedId : null;
  return { items, selectedId };
}

/** Adds or replaces an address and selects it. The oldest one goes when the list is full. */
export function saveAddress(book: AddressBook, address: Address): AddressBook {
  const others = book.items.filter((item) => item.id !== address.id);
  const items = [address, ...others].slice(0, MAX_ADDRESSES);
  return { items, selectedId: address.id };
}

/**
 * Replaces an edited address where it was: order and selection stay, unlike
 * saveAddress (which puts a new one first and selects it). An unknown id
 * changes nothing.
 */
export function updateAddress(book: AddressBook, address: Address): AddressBook {
  if (!book.items.some((item) => item.id === address.id)) return book;
  return { ...book, items: book.items.map((item) => (item.id === address.id ? address : item)) };
}

/** A street line without the door number at its end ("Julián Laguna 4658" → "julián laguna"). */
function streetOf(line: string): string {
  return line
    .trim()
    .replace(/\s+\d{1,5}\s*$/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** True when two lines name the same street, whatever their door numbers. */
export function sameStreet(a: string, b: string): boolean {
  return streetOf(a) === streetOf(b);
}

/**
 * The line to show after the pin moved to `found` (what the map says is
 * there). OpenStreetMap rarely knows door numbers in Uruguay, so on the same
 * street the visitor's own line (with their number) stays; on another street
 * the map's line wins. No answer keeps the line.
 */
export function lineAfterMove(current: { line: string; area?: string }, found: { line: string; area?: string } | null): { line: string; area?: string } {
  if (!found) return current;
  if (sameStreet(found.line, current.line)) return { line: current.line, area: found.area ?? current.area };
  return { line: found.line, area: found.area };
}

export function removeAddress(book: AddressBook, id: string): AddressBook {
  const items = book.items.filter((item) => item.id !== id);
  return { items, selectedId: book.selectedId === id ? (items[0]?.id ?? null) : book.selectedId };
}

export function selectAddress(book: AddressBook, id: string | null): AddressBook {
  return { ...book, selectedId: id && book.items.some((item) => item.id === id) ? id : null };
}

export function selectedAddress(book: AddressBook): Address | null {
  return book.items.find((item) => item.id === book.selectedId) ?? null;
}

/**
 * Two books into one (this device and the account): every address once, the
 * newest edit of each, the account's selection when it has one.
 */
export function mergeBooks(local: AddressBook, remote: AddressBook): AddressBook {
  const byId = new Map<string, Address>();
  for (const address of [...remote.items, ...local.items]) {
    const known = byId.get(address.id);
    if (!known || address.updatedAt > known.updatedAt) byId.set(address.id, address);
  }
  const items = [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_ADDRESSES);
  const ids = new Set(items.map((item) => item.id));
  const selectedId = [remote.selectedId, local.selectedId].find((id) => id && ids.has(id)) ?? items[0]?.id ?? null;
  return { items, selectedId };
}

/**
 * The book to keep after reading the account's. The first time an account
 * syncs on this device, both lists merge (addresses saved before signing in
 * are kept). After that the account is the truth, so an address deleted on
 * another device does not come back from this one's older copy.
 */
export function resolveSync(local: AddressBook, remote: AddressBook | null, firstSyncHere: boolean): AddressBook {
  if (!remote) return local;
  return firstSyncHere ? mergeBooks(local, remote) : remote;
}

/** What the account stores: plain values only (Firestore refuses undefined fields). */
export function toStored(book: AddressBook): { items: Address[]; selectedId: string | null } {
  return { items: book.items.map((item) => JSON.parse(JSON.stringify(item)) as Address), selectedId: book.selectedId };
}

/**
 * Search parameters for "deliver to this address": the point (4 decimals,
 * about 10 m, enough for a 3 km circle) and the delivery flag.
 */
export function deliveryParams(address: Pick<Address, 'lat' | 'lng'>): { lat: string; lng: string; envio: '1' } {
  return { lat: address.lat.toFixed(4), lng: address.lng.toFixed(4), envio: '1' };
}

/** Search parameter that says the address was chosen after typing the words, so a zone among them ("sushi pocitos") gives way to it. Links do not carry it. */
export const NEAR_POINT = 'cerca';

/** True when a search's point is this address (the URL rounds it to 4 decimals). */
export function isAddressPoint(address: Pick<Address, 'lat' | 'lng'>, lat: string | undefined, lng: string | undefined): boolean {
  if (!lat || !lng) return false;
  return Math.abs(Number(lat) - address.lat) < 0.0001 && Math.abs(Number(lng) - address.lng) < 0.0001;
}

/** A short random id that does not depend on crypto.randomUUID (older Safari). */
export function newAddressId(random: () => number = Math.random): string {
  return `d${Date.now().toString(36)}${Math.floor(random() * 1e8).toString(36)}`;
}
