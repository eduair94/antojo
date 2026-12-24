import type { Metadata } from 'next';
import { FoodMap } from '@/components/map/food-map';
import { curatedDishes, getDish, getDrink } from '@/lib/dish';
import { isPlainMap, parseMapState } from '@/lib/map';
import { mapPins } from '@/lib/map-data';
import { fitTitle, pageMetadata } from '@/lib/seo';
import { dishPath } from '@/lib/dish-path';

type Params = Record<string, string | string[] | undefined>;

/** Dishes offered as one-tap searches when the map opens without one: the classics people look for most. */
const SUGGESTED = [
  'milanesa-napolitana',
  'chivito-al-pan',
  'pizza-muzzarella',
  'hamburguesa',
  'empanadas',
  'sushi',
  'milanesa-al-pan',
  'asado',
  'ravioles',
  'lomito',
  'pancho',
  'papas-fritas',
];

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const params = await searchParams;
  const { plato } = parseMapState(params);
  const dish = plato ? (getDish(plato) ?? getDrink(plato)) : undefined;
  return pageMetadata({
    title: dish ? fitTitle(`${dish.name} cerca tuyo: mapa con precios`, `${dish.name} en el mapa`) : 'Mapa de comida cerca tuyo, con precios',
    description: 'Buscá un plato y mirá en el mapa los lugares que lo venden cerca tuyo, con el precio en cada punto. Filtrá por abierto ahora, precio, delivery o retiro.',
    path: '/mapa',
    cardOf: dish ? dishPath(dish) : undefined,
    // Every point and filter is another URL: only the plain map is indexable.
    index: isPlainMap(params),
  });
}

export default async function MapPage({ searchParams }: { searchParams: Promise<Params> }) {
  const state = parseMapState(await searchParams);
  const result = await mapPins(state);
  const curated = curatedDishes();
  const suggestions = SUGGESTED.map((slug) => curated.find((dish) => dish.slug === slug))
    .filter((dish) => dish !== undefined)
    .map((dish) => ({ slug: dish.slug, name: dish.name }));
  return <FoodMap initialState={state} initial={result.ok ? result.value : null} initialError={result.ok ? null : result.error} suggestions={suggestions} />;
}
