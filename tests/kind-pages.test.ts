import { describe, expect, it } from 'vitest';
import { curatedDish } from '@/lib/dishes';
import type { PlaceKind } from '@/lib/catalog';
import { KINDS, MIN_KIND_PLACES, kindBySlug, kindChipHref, kindPages, kindPath } from '@/lib/places';

const many = (city: string | null, kind: PlaceKind, total: number) => Array.from({ length: total }, () => ({ city, kind }));

describe('pages of one kind of place in a city', () => {
  it('has a readable path for each kind, and the city page for plain restaurants', () => {
    expect(kindPath('montevideo', 'parrilla')).toBe('/restaurantes/montevideo/parrillas');
    expect(kindPath('punta-del-este', 'cafe')).toBe('/restaurantes/punta-del-este/cafeterias');
    expect(kindPath('montevideo', 'restaurant')).toBe('/restaurantes/montevideo');
    for (const info of KINDS) expect(kindBySlug(info.slug)).toBe(info);
  });

  it('links a chip to the page only when it is worth indexing, else to the filtered directory', () => {
    expect(kindChipHref('salto', 'bar', MIN_KIND_PLACES)).toBe('/restaurantes/salto/bares');
    expect(kindChipHref('salto', 'bar', MIN_KIND_PLACES - 1)).toBe('/restaurantes?ciudad=salto&tipo=bares');
    // The city's own page is the restaurants' page: its chip must not link to itself.
    expect(kindChipHref('salto', 'restaurant', 100)).toBe('/restaurantes?ciudad=salto&tipo=restaurantes');
  });

  it('counts the pages for the sitemap from the places, leaving out thin ones, plain restaurants and places without a city', () => {
    const places = [...many('salto', 'bar', MIN_KIND_PLACES), ...many('salto', 'cafe', MIN_KIND_PLACES - 1), ...many('salto', 'restaurant', 30), ...many(null, 'bar', 30)];
    expect(kindPages(places)).toEqual(['/restaurantes/salto/bares']);
  });

  it('prices only dishes that exist', () => {
    for (const { dishes } of KINDS) for (const slug of dishes) expect(curatedDish(slug), slug).toBeDefined();
  });
});
