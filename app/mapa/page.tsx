import type { Metadata } from 'next';
import { FoodMap } from '@/components/map/food-map';
import { curatedDishes } from '@/lib/dish';
import { isPlainMap, parseMapState } from '@/lib/map';
import { mapPins } from '@/lib/map-data';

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
  return {
    title: 'Mapa de comida cerca tuyo',
    description: 'Buscá un plato y mirá en el mapa los lugares que lo venden cerca tuyo, con el precio en cada punto. Filtrá por abierto ahora, precio, delivery o retiro.',
    alternates: { canonical: '/mapa' },
    // Every point and filter is another URL: only the plain map is indexable.
    robots: isPlainMap(params) ? undefined : { index: false, follow: true },
  };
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
