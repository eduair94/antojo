import 'server-only';
import { cache } from 'react';
import { CatalogError, fullMenu, vendor, vendorPriceChanges, type MenuPage, type Page, type PriceChange, type VendorDetail } from './catalog';
import { attempt, type Result } from './data';

const VENDOR_ID = /^[\w-]{1,40}$/;

/** The branch, or null when the catalog does not know it. Other errors propagate to the error page. */
export const loadVendor = cache(async (id: string): Promise<VendorDetail | null> => {
  if (!VENDOR_ID.test(id)) return null;
  try {
    return await vendor(id);
  } catch (error) {
    if (error instanceof CatalogError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

/**
 * Everything a branch page asks the catalog by the branch's id alone, at once.
 * The catalog answers box13 in about 0.36 s per call (2026-12-22), and asking
 * for the menu only after the branch made the first visitor of each page wait
 * for both in turn. Null when the catalog does not know the branch.
 */
export async function branchReads(id: string): Promise<{ detail: VendorDetail; menu: Result<MenuPage>; changes: Result<Page<PriceChange>> } | null> {
  if (!VENDOR_ID.test(id)) return null;
  // attempt() never rejects, so these may be left behind when the branch does not exist.
  const rest = Promise.all([attempt(() => fullMenu(id)), attempt(() => vendorPriceChanges(id, { kind: 'price', limit: 100 }))]);
  const detail = await loadVendor(id);
  if (!detail) return null;
  const [menu, changes] = await rest;
  return { detail, menu, changes };
}
