import type { MenuItem, MenuSection } from '@/components/vendor/menu-browser';
import { normalize } from '@/lib/text';

/** What a menu line needs to be shown: delivery-app products and restaurants' own menus both fit. */
export interface MenuLine {
  id: string;
  name: string;
  description: string | null;
  section: string | null;
  price: number | null;
  originalPrice?: number | null;
  image?: string | null;
  units?: number | null;
  unitPrice?: number | null;
  /** Delivery apps say UYU; restaurants' own menus can say USD. */
  currency?: string;
}

/** A description worth printing: not empty and not the name repeated. */
export function addsToName(item: { name: string; description: string | null }): boolean {
  if (!item.description) return false;
  const clean = (text: string) => normalize(text).replace(/[.\s]+$/, '');
  return !clean(item.name).startsWith(clean(item.description)) && !clean(item.description).startsWith(clean(item.name));
}

/**
 * Menu grouped by its own sections, in the order the place lists them.
 * `ownPrice` answers what the place's own menu charges for an app line (the branch page passes it).
 */
export function bySection(items: MenuLine[], ownPrice?: (item: MenuLine) => number | null): MenuSection[] {
  const groups = new Map<string, MenuItem[]>();
  for (const item of items) {
    const section = item.section?.trim() || 'Otros';
    const list = groups.get(section) ?? [];
    list.push({
      id: item.id,
      name: item.name,
      description: addsToName(item) ? item.description : null,
      price: item.price,
      originalPrice: item.originalPrice ?? null,
      image: item.image ?? null,
      units: item.units,
      unitPrice: item.unitPrice,
      currency: item.currency === 'USD' ? 'USD' : 'UYU',
      ownPrice: ownPrice?.(item) ?? null,
    });
    groups.set(section, list);
  }
  return [...groups.entries()];
}
