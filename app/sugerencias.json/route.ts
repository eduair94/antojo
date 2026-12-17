import { allDishPages, allDrinkPages } from '@/lib/dish';

export const dynamic = 'force-static';
export const revalidate = 86400;

/** Dish and drink names for the search box, fetched once by the browser on first focus: [slug, name, places, rarity, drink (1) or dish (0)]. */
export function GET() {
  const rows = [...allDishPages(), ...allDrinkPages()].map((dish) => [dish.slug, dish.name, dish.vendors, dish.rarity, dish.drinkType ? 1 : 0] as const);
  return Response.json(rows, { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
}
