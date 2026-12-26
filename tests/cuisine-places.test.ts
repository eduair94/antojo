import { describe, expect, it } from 'vitest';
import { CUISINES_WITH_PLACES, cuisineCities, cuisineCityPath, cuisinePages } from '@/lib/cuisine-places';
import { MIN_KIND_PLACES } from '@/lib/places';
import { CUISINES } from '@/lib/taxonomy/schema';

const many = (city: string | null, category: string | null, total: number) => Array.from({ length: total }, () => ({ city, cityName: city, category }));

describe('restaurants of one cuisine in a city', () => {
  it('only names cuisines that have a page of their own', () => {
    for (const slug of CUISINES_WITH_PLACES) expect(CUISINES).toHaveProperty(slug);
    expect(cuisineCityPath('china', 'montevideo')).toBe('/cocina/china/montevideo');
  });

  it('counts by the word of the category, takeaways included', () => {
    const places = [...many('montevideo', 'Restaurante chino', 4), ...many('montevideo', 'Restaurante chino de comida para llevar', 2), ...many('montevideo', 'Pizzería', 9)];
    expect(cuisineCities('china', places)).toEqual([{ city: 'montevideo', name: 'montevideo', places: 6 }]);
  });

  it('leaves out thin cities, places without a city or a category, and cuisines without places', () => {
    const places = [...many('salto', 'Restaurante italiano', MIN_KIND_PLACES - 1), ...many(null, 'Restaurante italiano', 20), ...many('salto', null, 20)];
    expect(cuisineCities('italiana', places)).toEqual([]);
    expect(cuisineCities('japonesa', many('salto', 'Restaurante japonés', 20))).toEqual([]);
  });

  it('puts the city with most places first', () => {
    const places = [...many('punta-del-este', 'Restaurante italiano', 7), ...many('montevideo', 'Restaurante italiano', 20)];
    expect(cuisinePages(places)).toEqual(['/cocina/italiana/montevideo', '/cocina/italiana/punta-del-este']);
  });

  it('does not take a pastry shop for a restaurant of its country', () => {
    expect(cuisinePages(many('montevideo', 'Pastelería francesa', 9))).toEqual([]);
  });
});
