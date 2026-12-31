import { describe, expect, it } from 'vitest';
import type { Zone } from '@/lib/catalog';
import { hasPage } from '@/lib/dish';
import { inTypedZone, parseSearch, searchBoxFields, searchHref } from '@/lib/search';
import { typedZone } from '@/lib/search-named';
import { askedFood } from '@/lib/search-phrase';
import { findDishes, taxonomyDishes } from '@/lib/taxonomy';

// 2026-12-30: 11 of 13 searches written as a question found nothing on the live site.
describe('askedFood', () => {
  it.each([
    ['Precio de 100 sandwiches surtidos', '100 sandwiches surtidos'],
    ['precio milanesa al pan', 'milanesa al pan'],
    ['cuanto sale un chivito', 'chivito'],
    ['¿Cuánto cuesta la milanesa napolitana?', 'milanesa napolitana'],
    ['a cuánto están los ñoquis', 'ñoquis'],
    ['donde comer sushi', 'sushi'],
    ['dónde venden medialunas', 'medialunas'],
    ['quiero comer una pizza', 'pizza'],
    ['pizza cerca de mí', 'pizza'],
    ['delivery de pizza', 'pizza'],
    ['sushi a domicilio', 'sushi'],
    ['hamburguesas baratas', 'hamburguesas'],
    ['restaurantes de pastas baratos', 'pastas'],
    ['confitería carrera lista de precios', 'confitería carrera'],
    ['precios de la pasiva', 'la pasiva'],
    ['mostaza precios uruguay', 'mostaza'],
    ['donde comer en Pocitos', 'Pocitos'],
  ])('%s → %s', (typed, food) => {
    expect(askedFood(typed)).toBe(food);
  });

  it('leaves a search that is no question, or says nothing else', () => {
    for (const q of ['chivito', 'cerco de pan', 'precio', 'donde comer', 'cerca de mi', 'delivery', 'carta', 'menú del día', 'pizza para compartir', 'la pasiva'])
      expect(askedFood(q), q).toBeNull();
  });

  it('changes the name of no dish or drink', () => {
    for (const { name } of taxonomyDishes().filter(hasPage)) expect(askedFood(name), name).toBeNull();
  });
});

describe('a question on /buscar', () => {
  it('searches the food and keeps what was typed for the title', () => {
    const state = parseSearch({ q: 'cuanto sale un chivito' });
    expect(state).toMatchObject({ q: 'chivito', said: 'cuanto sale un chivito' });
    expect(findDishes({ q: state.q }).length).toBeGreaterThan(0);
    expect(searchHref(state)).toBe('/buscar?q=chivito');
  });

  it('reads the cuisine or the diet asked for, and the box forgets it with the words', () => {
    const china = parseSearch({ q: 'donde comer comida china' });
    expect(china).toMatchObject({ q: undefined, cocina: ['china'] });
    expect(searchBoxFields(china)).toEqual({});
    expect(parseSearch({ q: 'precio pizza sin gluten' })).toMatchObject({ q: 'pizza', dieta: ['sin-tacc'] });
  });
});

const zone = (id: string, name: string, kind = 'neighborhood'): Zone => ({ id, name, kind, city: id.split('/')[0], lat: 0, lng: 0 });
const ZONES = [
  zone('montevideo', 'Montevideo', 'city'),
  zone('canelones/centro', 'Centro'),
  zone('montevideo/centro', 'Centro'),
  zone('montevideo/pocitos', 'Pocitos'),
  zone('montevideo/prado', 'Prado'),
  zone('durazno', 'Durazno', 'city'),
  zone('punta-del-este', 'Punta del Este', 'city'),
];
const inZone = (q: string) => typedZone(q, ZONES, (words) => findDishes({ q: words }, 400).length);

describe('typedZone', () => {
  it('splits the food and the place typed together', () => {
    expect(inZone('Sushi pocitos')).toEqual({ q: 'Sushi', zona: 'pocitos' });
    expect(inZone('milanesa en Punta del Este')).toEqual({ q: 'milanesa', zona: 'punta-del-este' });
    expect(inZone('pizza en el centro')).toEqual({ q: 'pizza', zona: 'centro' });
    expect(inZone('milanesa montevideo')).toEqual({ q: 'milanesa', zona: 'montevideo' });
  });

  it('leaves a dish that says the name of a place, a place alone and what is no food', () => {
    for (const q of ['chivito prado', 'torta durazno', 'helado de durazno', 'pocitos', 'punta del este', 'farmacia pocitos', 'pizza']) expect(inZone(q), q).toBeNull();
    expect(inZone('pizza en durazno')).toEqual({ q: 'pizza', zona: 'durazno' });
  });

  it('takes over from the address or the zone chosen before, and the search box does not keep it', () => {
    const before = parseSearch({ q: 'sushi pocitos', lat: '-34.9', lng: '-56.1', envio: '1', max: '500' });
    const state = inTypedZone(before, { q: 'sushi', zona: 'pocitos' });
    expect(searchHref(state)).toBe('/buscar?q=sushi&zona=pocitos&max=500');
    expect(state.said).toBe('sushi pocitos');
    expect(searchBoxFields(state)).toEqual({ max: '500' });
  });
});
