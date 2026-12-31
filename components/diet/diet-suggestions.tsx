import { distanceMeters } from '@/lib/contact-match';
import { dietOptions } from '@/lib/diet-pages';
import type { ListedDietPlace } from '@/lib/diet-places';
import { rarestDiet, type DietSlug } from '@/lib/taxonomy/schema';
import { DietPlaceCard } from './diet-place-card';

/**
 * The places whose menu states the diets chosen, for a dish's list that found
 * none of its own near the visitor: whatever they came for, here there is
 * something they can eat. `from` is the address, measured in the browser.
 */
export function DietSuggestions({
  places,
  diets,
  apto,
  from,
}: {
  places: readonly ListedDietPlace[];
  diets: readonly DietSlug[];
  apto: boolean;
  from?: { label: string; lat: number; lng: number };
}) {
  const diet = rarestDiet(diets);
  if (!diet || places.length === 0) return null;
  const measured = from
    ? places
        .map((place) => ({ ...place, distance: place.lat != null && place.lng != null ? Math.round(distanceMeters(from, { lat: place.lat, lng: place.lng })) : null }))
        .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
    : places;
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <h3 className="font-heading text-xl font-bold">Lugares con {dietOptions(diets, apto)}</h3>
        <p className="text-sm text-muted-foreground">
          Lo dice su carta{diets.length > 1 ? ', no siempre en el mismo plato' : ''}.{from ? ` Primero los más cercanos a ${from.label}.` : ''}
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {measured.map((place) => (
          <li key={place.id} className="flex min-w-0">
            <DietPlaceCard place={place} diet={diet} withCity heading="h4" />
          </li>
        ))}
      </ul>
    </div>
  );
}
