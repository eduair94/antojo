import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PlaceDetail } from './catalog';
import { appOnlyBrand, cleanWebsite, type AppOnlyBrand } from './contact-match';
import type { OrderChannels } from './order-channels';
import { noPhoneOf, type PhoneSearch, type PhoneSearchFile } from './phone-search';

/**
 * How to order from a branch without a delivery app: its phone, WhatsApp,
 * website or Instagram as mapped on OpenStreetMap (data/contacts.json, built
 * by scripts/contacts/osm-contacts.ts) or listed on Google Maps (the
 * catalog's places, and for the branches the catalog never matched to one,
 * our own search by name: data/google-phones.json, built by
 * scripts/contacts/google-phones.ts), or the note that the brand sells only
 * through apps (data/app-only.json, kept by hand). When Google Maps was
 * searched and has no phone, `phoneSearch` says so. Read once per server
 * instance; next.config.ts ships the files with every route.
 */

export interface VendorContact {
  /** The branch's name in the catalog, to audit the match. */
  branch: string;
  /** Where the contact comes from; absent = OpenStreetMap (data/contacts.json). */
  source?: 'osm' | 'google';
  /** OpenStreetMap element, "node/123", for the credit link (OpenStreetMap source). */
  osm?: string;
  /** The place's name at the source, shown in the credit. */
  osmName: string;
  /** Google Maps link, for the credit (Google source). */
  mapsUrl?: string;
  /** The contacts are of the place Google Maps has at the branch's address under another name (`PhoneSearchEntry.host`). */
  host?: true;
  phone?: string;
  whatsapp?: string;
  website?: string;
  instagram?: string;
}

export interface ContactsFile {
  generatedAt: string;
  source: 'OpenStreetMap';
  maxMeters: number;
  vendors: Record<string, VendorContact>;
}

interface AppOnlyFile {
  brands: Array<AppOnlyBrand & { note: string }>;
}

/**
 * The phone shown beside the name of a place: only the place's own. The phone
 * of the kitchen a virtual brand works in (`host`) needs the explanation the
 * "Cómo pedir" card gives, so it stays there.
 */
export function headlinePhone(order: DirectOrder): string | null {
  return order?.kind === 'direct' && !order.contact.host ? (order.contact.phone ?? null) : null;
}

export type DirectOrder = { kind: 'direct'; contact: VendorContact } | { kind: 'app-only'; brand: string; note: string } | null;

const DIR = join(process.cwd(), 'data');

function load<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(join(DIR, file), 'utf8')) as T;
  } catch {
    return fallback;
  }
}

let contactsCache: ContactsFile | null = null;
let appOnlyCache: AppOnlyFile | null = null;
let phonesCache: PhoneSearchFile | null = null;

function contacts(): ContactsFile {
  contactsCache ??= load<ContactsFile>('contacts.json', { generatedAt: '', source: 'OpenStreetMap', maxMeters: 0, vendors: {} });
  return contactsCache;
}

function appOnly(): AppOnlyFile {
  appOnlyCache ??= load<AppOnlyFile>('app-only.json', { brands: [] });
  return appOnlyCache;
}

function phones(): PhoneSearchFile {
  phonesCache ??= load<PhoneSearchFile>('google-phones.json', { generatedAt: '', source: 'Google Maps', vendors: {} });
  return phonesCache;
}

/** A list's place has no link to Google Maps; its own page does. */
type GooglePlace = Pick<PlaceDetail, 'name' | 'phone' | 'website' | 'instagram'> & Partial<Pick<PlaceDetail, 'mapsUrl' | 'lastSeenAt'>>;

/**
 * A branch as a list has it (id and name) or as its own page has it (also
 * `googlePlace`: the catalog's Google Maps place, null when it matched none).
 */
export interface ContactVendor {
  id: string;
  name: string | null;
  googlePlace?: GooglePlace | null;
}

/** A place's Google Maps contacts, or null when it lists none. */
export function googleContact(place: GooglePlace): VendorContact | null {
  if (!place.phone && !place.website && !place.instagram) return null;
  return {
    branch: place.name,
    source: 'google',
    osmName: place.name,
    mapsUrl: place.mapsUrl,
    ...(place.phone ? { phone: place.phone } : {}),
    ...(place.website ? { website: place.website } : {}),
    ...(place.instagram ? { instagram: place.instagram } : {}),
  };
}

/**
 * The branch in data/google-phones.json. A branch page that knows the catalog
 * matched no place (`googlePlace: null`) only trusts our own search: a
 * `catalog` line would be a match the catalog has since dropped.
 */
function phoneEntry(vendor: ContactVendor) {
  const entry = phones().vendors[vendor.id];
  return entry && (vendor.googlePlace === undefined || entry.via === 'search') ? entry : undefined;
}

/** The branch's contacts on Google Maps: the catalog's place when the caller has it, else the line on file. */
function googleOf(vendor: ContactVendor): VendorContact | null {
  if (vendor.googlePlace) return googleContact(vendor.googlePlace);
  const entry = phoneEntry(vendor);
  if (!entry?.name || (!entry.phone && !entry.website && !entry.instagram)) return null;
  return {
    branch: entry.branch ?? vendor.name ?? entry.name,
    source: 'google',
    osmName: entry.name,
    mapsUrl: entry.maps,
    ...(entry.host ? { host: true as const } : {}),
    ...(entry.phone ? { phone: entry.phone } : {}),
    ...(entry.website ? { website: entry.website } : {}),
    ...(entry.instagram ? { instagram: entry.instagram } : {}),
  };
}

function appOnlyOrder(name: string | null): DirectOrder {
  const brand = name ? appOnlyBrand(name, appOnly().brands) : null;
  return brand ? { kind: 'app-only', brand: brand.brand, note: (brand as AppOnlyFile['brands'][number]).note } : null;
}

/**
 * A brand on the app-only list wins over a mapped phone: a store's number is
 * not an order line. Then OpenStreetMap when it has a phone, else Google Maps
 * (`googleOf`), else whatever OpenStreetMap has. A list passes only id and
 * name and gets the same answer from the lines on file.
 */
export function directOrder(vendor: ContactVendor): DirectOrder {
  const appOnlyBrandOrder = appOnlyOrder(vendor.name);
  if (appOnlyBrandOrder) return appOnlyBrandOrder;
  const osm = contacts().vendors[vendor.id];
  const google = googleOf(vendor);
  if (osm && (hasOrderLine(osm) || !google)) return { kind: 'direct', contact: osm };
  return google ? { kind: 'direct', contact: google } : null;
}

/** Same rules for a place that has no catalog branch: its Google Maps contacts. */
export function placeDirectOrder(place: GooglePlace): DirectOrder {
  const appOnlyBrandOrder = appOnlyOrder(place.name);
  if (appOnlyBrandOrder) return appOnlyBrandOrder;
  const contact = googleContact(place);
  return contact ? { kind: 'direct', contact } : null;
}

/**
 * A phone or WhatsApp to call: the only contacts that can take an order.
 * A website or Instagram alone is shown but does not count (a chain's site
 * is rarely an order line).
 */
export function hasOrderLine(contact: VendorContact): boolean {
  return Boolean(contact.phone || contact.whatsapp);
}

/**
 * The ways to order in one tap, for the buttons of a list, the quick view and
 * the favorites: the place's own contacts, then its page on the delivery app.
 * A brand that sells only through apps keeps only the app. A link that is not
 * the place's own site (a Facebook page, a delivery app) is not its website.
 */
export function orderChannels(order: DirectOrder, app?: string | null): OrderChannels {
  const contact = order?.kind === 'direct' ? order.contact : null;
  const { phone, whatsapp, website } = contact ?? {};
  return {
    ...(phone ? { phone } : {}),
    ...(whatsapp ? { whatsapp } : {}),
    ...(website && cleanWebsite(website) ? { web: website } : {}),
    ...(app ? { app } : {}),
    ...(contact?.host ? { host: contact.osmName } : {}),
  };
}

export function acceptsDirectOrders(vendor: ContactVendor): boolean {
  const order = directOrder(vendor);
  return order?.kind === 'direct' && hasOrderLine(order.contact);
}

/**
 * Google Maps was searched for the branch and lists no phone for it (or does
 * not list it), and no other source has one. Null when it has a phone or
 * WhatsApp, when the brand sells only through apps (nobody looks for its
 * number) and when the branch has not been searched yet.
 */
export function phoneSearch(vendor: ContactVendor): PhoneSearch | null {
  const order = directOrder(vendor);
  if (order?.kind === 'app-only' || (order?.kind === 'direct' && hasOrderLine(order.contact))) return null;
  const place = vendor.googlePlace;
  if (place) return { kind: 'listed', at: place.lastSeenAt ?? null, name: place.name, mapsUrl: place.mapsUrl };
  const entry = phoneEntry(vendor);
  const kind = noPhoneOf(entry);
  return kind ? { kind, at: entry!.at ?? null, name: entry!.name, mapsUrl: entry!.maps, ...(entry!.host ? { host: true as const } : {}) } : null;
}

/** Same for a place that comes from Google Maps itself: listed there without a phone. */
export function placePhoneSearch(place: GooglePlace): PhoneSearch | null {
  if (place.phone || appOnlyOrder(place.name)) return null;
  return { kind: 'listed', at: place.lastSeenAt || null, name: place.name, mapsUrl: place.mapsUrl };
}

/** When the contacts were last read from OpenStreetMap. */
export function contactsDate(): string | null {
  return contacts().generatedAt || null;
}
