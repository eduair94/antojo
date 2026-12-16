import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PlaceDetail } from './catalog';
import { appOnlyBrand, type AppOnlyBrand } from './contact-match';

/**
 * How to order from a branch without a delivery app: its phone, WhatsApp,
 * website or Instagram as mapped on OpenStreetMap (data/contacts.json, built
 * by scripts/contacts/osm-contacts.ts) or listed on Google Maps (the
 * catalog's places), or the note that the brand sells only through apps
 * (data/app-only.json, kept by hand). Read once per server instance;
 * next.config.ts ships both files with every route.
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

function contacts(): ContactsFile {
  contactsCache ??= load<ContactsFile>('contacts.json', { generatedAt: '', source: 'OpenStreetMap', maxMeters: 0, vendors: {} });
  return contactsCache;
}

function appOnly(): AppOnlyFile {
  appOnlyCache ??= load<AppOnlyFile>('app-only.json', { brands: [] });
  return appOnlyCache;
}

type GooglePlace = Pick<PlaceDetail, 'name' | 'phone' | 'website' | 'instagram' | 'mapsUrl'>;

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

function appOnlyOrder(name: string | null): DirectOrder {
  const brand = name ? appOnlyBrand(name, appOnly().brands) : null;
  return brand ? { kind: 'app-only', brand: brand.brand, note: (brand as AppOnlyFile['brands'][number]).note } : null;
}

/**
 * A brand on the app-only list wins over a mapped phone: a store's number is
 * not an order line. Then OpenStreetMap when it has a phone, else Google Maps,
 * else whatever OpenStreetMap has.
 */
export function directOrder(vendor: { id: string; name: string | null; googlePlace?: GooglePlace | null }): DirectOrder {
  const appOnlyBrandOrder = appOnlyOrder(vendor.name);
  if (appOnlyBrandOrder) return appOnlyBrandOrder;
  const osm = contacts().vendors[vendor.id];
  const google = vendor.googlePlace ? googleContact(vendor.googlePlace) : null;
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

export function acceptsDirectOrders(vendor: { id: string; name: string | null }): boolean {
  const order = directOrder(vendor);
  return order?.kind === 'direct' && hasOrderLine(order.contact);
}

/** When the contacts were last read from OpenStreetMap. */
export function contactsDate(): string | null {
  return contacts().generatedAt || null;
}
