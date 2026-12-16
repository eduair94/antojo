import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appOnlyBrand, type AppOnlyBrand } from './contact-match';

/**
 * How to order from a branch without a delivery app: its phone, WhatsApp,
 * website or Instagram as mapped on OpenStreetMap (data/contacts.json, built
 * by scripts/contacts/osm-contacts.ts), or the note that the brand sells only
 * through apps (data/app-only.json, kept by hand). Read once per server
 * instance; next.config.ts ships both files with every route.
 */

export interface VendorContact {
  /** The branch's name in the catalog, to audit the match. */
  branch: string;
  /** OpenStreetMap element, "node/123", for the credit link. */
  osm: string;
  osmName: string;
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

/** A brand on the app-only list wins over a mapped phone: a store's number is not an order line. */
export function directOrder(vendor: { id: string; name: string | null }): DirectOrder {
  const brand = vendor.name ? appOnlyBrand(vendor.name, appOnly().brands) : null;
  if (brand) return { kind: 'app-only', brand: brand.brand, note: (brand as AppOnlyFile['brands'][number]).note };
  const contact = contacts().vendors[vendor.id];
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
