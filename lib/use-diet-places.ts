'use client';

import { useEffect, useState } from 'react';
import type { ListedDietPlace } from './diet-places';
import type { DietMenus, OfferFilters } from './offer-table';
import { DIET_SLUGS, type DietSlug } from './taxonomy/schema';
import { useAnswer } from './use-answer';

/** What `/api/dietas` answers. */
export interface DietPlacesAnswer {
  /** Those `places` were asked for. */
  diets: DietSlug[];
  apto: boolean;
  /** The ids of the places whose menu states each diet, of all of them. */
  menus: DietMenus;
  /** The nearest ones whose menu states them all. */
  places: ListedDietPlace[];
}

/** Where the diets chosen are on the menu, around the visitor's address when there is one; it leaves the browser rounded to about 1 km. Null without a diet, while the first one is read and when that fails: an extra of the list. While another choice is read the answer before it stays, so the list does not jump back and forth. */
export function useDietPlaces({ dieta: diets, apto }: Pick<OfferFilters, 'dieta' | 'apto'>, point: { lat: number; lng: number } | null): DietPlacesAnswer | null {
  const query = new URLSearchParams({
    dieta: DIET_SLUGS.filter((diet) => diets.includes(diet)).join(','),
    ...(apto ? { apto: '1' } : {}),
    ...(point ? { lat: point.lat.toFixed(2), lng: point.lng.toFixed(2) } : {}),
  });
  const { answer } = useAnswer<DietPlacesAnswer>(diets.length > 0 ? `/api/dietas?${query}` : null);
  const [last, setLast] = useState<DietPlacesAnswer | null>(null);
  useEffect(() => {
    if (answer) setLast(answer);
  }, [answer]);
  // Never the wider answer under "Apto celíacos".
  return diets.length > 0 ? (answer ?? (apto && !last?.apto ? null : last)) : null;
}
