import type { MenuItem, MenuSection } from '@/components/vendor/menu-browser';
import type { GalleryPhoto } from '@/components/gallery/photo-gallery';
import { dishPath } from '@/lib/dish-path';
import { amount, count, thumbnail } from '@/lib/format';
import { hasPage, placesOf, type DishEntry } from '@/lib/taxonomy/schema';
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
  /** On a chain's menu: what the cheapest and the dearest of the branches compared ask, when they differ; shown instead of `price` (lib/chains.ts). */
  range?: { lowest: number; highest: number } | null;
}

/** A description worth printing: not empty and not the name repeated. */
export function addsToName(item: { name: string; description: string | null }): boolean {
  if (!item.description) return false;
  const clean = (text: string) => normalize(text).replace(/[.\s]+$/, '');
  return !clean(item.name).startsWith(clean(item.description)) && !clean(item.description).startsWith(clean(item.name));
}

/**
 * Menu grouped by its own sections, in the order the place lists them.
 * `ownPrice` answers what the place's own menu charges for an app line (the branch page passes it);
 * `dishOf` names the dish of a line, so it can lead to what other places charge for it.
 */
export function bySection(
  items: MenuLine[],
  { ownPrice, dishOf }: { ownPrice?: (item: MenuLine) => number | null; dishOf?: (name: string) => DishEntry | undefined } = {},
): MenuSection[] {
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
      ...(item.range ? { range: item.range } : {}),
      compare: comparison(dishOf?.(item.name)),
    });
    groups.set(section, list);
  }
  return [...groups.entries()];
}

/** "$649", or "$649 a $699" when a chain's branches differ. */
export function shownPrice(item: Pick<MenuItem, 'price' | 'currency' | 'range'>): string {
  return item.range ? `${amount(item.range.lowest)} a ${amount(item.range.highest)}` : amount(item.price, item.currency);
}

/** The dish's page, when it has one and some other place sells the dish too. */
function comparison(dish: DishEntry | undefined): MenuItem['compare'] {
  return dish && placesOf(dish) >= 2 && hasPage(dish) ? { href: dishPath(dish), label: `Comparar en ${count(placesOf(dish))} lugares` } : null;
}

/** Every photo of a menu in its order, and where each line's photo is in that list. */
export function menuGallery(sections: readonly MenuSection[], placeName: string): { photos: GalleryPhoto[]; photoIndex: ReadonlyMap<string, number> } {
  const photos: GalleryPhoto[] = [];
  const photoIndex = new Map<string, number>();
  for (const [, items] of sections) {
    for (const item of items) {
      if (!item.image) continue;
      photoIndex.set(item.id, photos.length);
      photos.push({
        src: thumbnail(item.image, 600),
        alt: `${item.name} en ${placeName}`,
        title: item.name,
        detail: shownPrice(item),
        compare: item.compare ?? undefined,
      });
    }
  }
  return { photos, photoIndex };
}
