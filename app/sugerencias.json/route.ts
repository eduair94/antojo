import { allDishPages } from '@/lib/dish';

export const dynamic = 'force-static';
export const revalidate = 86400;

/** Dish names for the search box, fetched once by the browser on first focus: [slug, name, places, rarity]. */
export function GET() {
  const rows = allDishPages().map((dish) => [dish.slug, dish.name, dish.vendors, dish.rarity] as const);
  return Response.json(rows, { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
}
