import type { MetadataRoute } from 'next';
import { cities } from '@/lib/catalog';
import { attempt } from '@/lib/data';
import { allDishPages, countPagesBy, curatedDishes } from '@/lib/dish';
import { allZones, montevideoBarrios, zoneSlug } from '@/lib/location';
import { absolute } from '@/lib/site';
import { NON_DISH_CATEGORIES } from '@/lib/taxonomy/schema';

export const revalidate = 86400;

/**
 * Hubs, every dish page, every category and cuisine, every place, and each
 * curated dish in each city with menus. Dish-in-barrio pages are reached
 * through links; they index themselves only when they have enough places
 * (see /plato/[slug]/[zona]).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cityList, zones, barrios] = await Promise.all([attempt(() => cities()), allZones(), montevideoBarrios()]);
  const known = new Set(zones.filter((zone) => zone.kind === 'city').map((zone) => zone.city));
  const cityIds = cityList.ok ? cityList.value.items.filter((city) => city.vendorsWithMenu >= 5 && known.has(city.city)).map((city) => city.city) : [];

  const entry = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' = 'daily') => ({ url: absolute(path), changeFrequency, priority });

  return [
    entry('/', 1),
    entry('/platos', 0.9),
    entry('/exoticos', 0.9),
    entry('/barrios', 0.8),
    entry('/subas', 0.7),
    entry('/negocios', 0.5, 'weekly'),
    ...countPagesBy('category')
      .filter(([slug]) => !NON_DISH_CATEGORIES.has(slug))
      .map(([slug]) => entry(`/categoria/${slug}`, 0.8, 'weekly')),
    ...countPagesBy('cuisine').map(([slug]) => entry(`/cocina/${slug}`, 0.7, 'weekly')),
    ...allDishPages().map((dish) => entry(`/plato/${dish.slug}`, dish.curated ? 0.9 : 0.6)),
    ...cityIds.map((city) => entry(`/ciudad/${city}`, 0.7)),
    ...barrios.map((zone) => entry(`/barrio/${zoneSlug(zone)}`, 0.6)),
    ...curatedDishes().flatMap((dish) => cityIds.map((city) => entry(`/plato/${dish.slug}/${city}`, 0.6))),
  ];
}
