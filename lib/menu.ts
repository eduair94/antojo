import type { MenuItem, MenuSection } from '@/components/vendor/menu-browser';
import type { GalleryPhoto } from '@/components/gallery/photo-gallery';
import { dishPath } from '@/lib/dish-path';
import { amount, count } from '@/lib/format';
import { lineDiets } from '@/lib/taxonomy/diets';
import { DIET_SLUGS, hasPage, placesOf, type DietSlug, type DishEntry } from '@/lib/taxonomy/schema';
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
      ...lineDiets(item),
    });
    groups.set(section, list);
  }
  return [...groups.entries()];
}

export interface MenuDiet {
  diet: DietSlug;
  /** Lines of the menu that state it. */
  count: number;
  /** Of the gluten-free ones, those the menu says are not for people with coeliac disease or may have traces. */
  warned?: number;
}

/** The diets a menu states, with how many of its lines do and how many of those it warns about: the count never goes without the warning. */
export function menuDiets(items: readonly Pick<MenuItem, 'diets' | 'coeliac'>[]): MenuDiet[] {
  return DIET_SLUGS.flatMap((diet) => {
    const stated = items.filter((item) => item.diets?.includes(diet));
    if (stated.length === 0) return [];
    const warned = diet === 'sin-tacc' ? stated.filter(({ coeliac }) => coeliac && coeliac !== 'apto').length : 0;
    return [{ diet, count: stated.length, ...(warned ? { warned } : {}) }];
  });
}

/** A menu with only the lines that state every one of some diets, and whose words hold the text; a section left empty goes. */
export function filterMenu(sections: readonly MenuSection[], { diets = [], text = '' }: { diets?: readonly DietSlug[]; text?: string }): MenuSection[] {
  const needle = normalize(text.trim());
  return sections
    .map(
      ([name, items]) =>
        [
          name,
          items.filter((item) => diets.every((diet) => item.diets?.includes(diet)) && (!needle || normalize(`${item.name} ${item.description ?? ''}`).includes(needle))),
        ] as MenuSection,
    )
    .filter(([, items]) => items.length > 0);
}

/** "$649", or "$649 a $699" when a chain's branches differ. */
export function shownPrice(item: Pick<MenuItem, 'price' | 'currency' | 'range'>): string {
  return item.range ? `${amount(item.range.lowest)} a ${amount(item.range.highest)}` : amount(item.price, item.currency);
}

/** The dish's page, when it has one and some other place sells the dish too. */
export function comparison(dish: DishEntry | undefined): MenuItem['compare'] {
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
        src: item.image,
        alt: `${item.name} en ${placeName}`,
        title: item.name,
        detail: shownPrice(item),
        compare: item.compare ?? undefined,
      });
    }
  }
  return { photos, photoIndex };
}
