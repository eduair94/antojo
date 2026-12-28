import type { Metadata } from 'next';
import type { Dish } from './dish';
import type { DishNumbers } from './dish-places';
import { dishPath } from './dish-path';
import { count, price } from './format';
import { describe, fitTitle, pageMetadata } from './seo';

/** Title and description of a dish or drink page, in the country or in one place. Pure, tested in tests/seo.test.ts. */

type Named = Pick<Dish, 'slug' | 'name' | 'summary' | 'drinkType'> & Partial<Pick<Dish, 'vendors' | 'unpriced'>>;

/** "Ramen en 15 lugares de Uruguay, desde $290. Precio típico: $560." The name goes first and as written: brands keep their capitals. */
export function numbersSentence(name: string, { places, from, median, atLeast }: DishNumbers, where: string): string {
  if (places <= 0) return `${name} ${where}: dónde lo venden y a qué precio.`;
  const least = from == null ? '' : `, desde ${price(from)}`;
  const usual = median != null && places > 2 ? ` Precio típico: ${price(median)}.` : '';
  return `${name} en ${atLeast ? 'al menos ' : ''}${count(places)} ${places === 1 ? 'lugar' : 'lugares'} ${where}${least}.${usual}`;
}

/** "Los más vendidos: Milanesa napolitana ($790), Milanesa al pan ($450)." of a list with the most sold first; null without prices. */
export function soldMost(dishes: readonly Pick<Dish, 'name' | 'median'>[]): string | null {
  const priced = dishes.filter((dish) => dish.median != null).slice(0, 3);
  return priced.length ? `Los más vendidos: ${priced.map((dish) => `${dish.name} (${price(dish.median)})`).join(', ')}.` : null;
}

export function dishMetadata(dish: Named, numbers: DishNumbers): Metadata {
  const verb = dish.drinkType ? 'pedir' : 'comer';
  // Known only from places that publish no price: promise none.
  if (numbers.places === 0 && !dish.vendors && dish.unpriced) {
    return pageMetadata({
      title: fitTitle(`${dish.name}: dónde ${verb} en Uruguay`, `${dish.name}: dónde ${verb}`, dish.name),
      description: describe(`${dish.name} en Uruguay: qué locales lo hacen y cómo consultarles.`, dish.summary),
      path: dishPath(dish),
    });
  }
  return pageMetadata({
    title: fitTitle(`${dish.name}: dónde ${verb} y precios en Uruguay`, `${dish.name}: dónde ${verb} y a qué precio`, `${dish.name}: dónde ${verb}`, dish.name),
    description: describe(numbersSentence(dish.name, numbers, 'de Uruguay'), dish.summary, 'Compará cartas, fotos y distancia.'),
    path: dishPath(dish),
  });
}

export function dishInZoneMetadata(dish: Named, numbers: DishNumbers, zone: { name: string; label: string; slug: string; isCity: boolean }, index: boolean): Metadata {
  const { name } = dish;
  return pageMetadata({
    title: fitTitle(`${name} en ${zone.name}: dónde comer y precios`, `${name} en ${zone.name}: precios`, `${name} en ${zone.name}`),
    description: describe(numbersSentence(name, numbers, `${zone.isCity ? 'de' : 'cerca de'} ${zone.label}`), 'Del más barato al más caro, con fotos, distancia y cómo pedir.'),
    path: `${dishPath(dish)}/${zone.slug}`,
    index,
  });
}
