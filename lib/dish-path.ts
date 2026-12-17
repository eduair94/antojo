import type { DrinkTypeSlug } from './taxonomy/schema';

/** Page of a dish (/plato/…) or of a drink (/bebida/…). Pure, so client cards can use it. */
export function dishPath(dish: { slug: string; drinkType?: DrinkTypeSlug | null }): string {
  return dish.drinkType ? `/bebida/${dish.slug}` : `/plato/${dish.slug}`;
}

/** The drinks list, optionally filtered to one kind of drink. */
export function drinksPath(type?: DrinkTypeSlug | null): string {
  return type ? `/bebidas?bebida=${type}` : '/bebidas';
}
