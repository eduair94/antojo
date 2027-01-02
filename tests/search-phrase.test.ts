import { describe, expect, it } from 'vitest';
import type { Zone } from '@/lib/catalog';
import { hasPage } from '@/lib/dish';
import { inTypedZone, parseSearch, searchBoxFields, searchHref, typedName } from '@/lib/search';
import { placesNamed, typedZone } from '@/lib/search-named';
import { askedFood, asksOpenNow } from '@/lib/search-phrase';
import { findDishes, taxonomyDishes } from '@/lib/taxonomy';

/** Read here: the first read of the index takes seconds on a busy machine, more than a test's time. */
const PAGE_NAMES = taxonomyDishes()
  .filter(hasPage)
  .map(({ name }) => name);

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
    ['pizza abierto ahora', 'pizza'],
    ['Pizzerías abiertas ahora', 'Pizzerías'],
    ['panaderías abiertas hoy', 'panaderías'],
    ['sushi que esté abierto ahora pocitos', 'sushi pocitos'],
    ['¿dónde comer pizza abierta ahora?', 'pizza'],
    ['abierto ahora pizza', 'pizza'],
    ['abierto ahora en Pocitos', 'Pocitos'],
    ['abiertos hoy en Punta del Este', 'Punta del Este'],
    ['restaurantes abiertos ahora en pocitos', 'restaurantes en pocitos'],
    ['delivery abierto ahora pocitos', 'pocitos'],
    ['lugares abiertos ahora en pocitos', 'pocitos'],
    ['comida china abierta ahora', 'comida china'],
    ['¿ pizza abierto ahora ?', 'pizza'],
    ['pizza , abierto ahora', 'pizza'],
    ['restaurantes abiertos 24 horas', 'restaurantes'],
  ])('%s → %s', (typed, food) => {
    expect(askedFood(typed)).toBe(food);
  });

  it('leaves a search that is no question, or says nothing else', () => {
    for (const q of [
      'chivito',
      'cerco de pan',
      'precio',
      'donde comer',
      'cerca de mi',
      'delivery',
      'abierto ahora',
      'Abierto hoy',
      'lugares abiertos ahora',
      'qué hay abierto ahora',
      'sandwich abierto',
      'carta',
      'menú del día',
      'pizza para compartir',
      'la pasiva',
    ])
      expect(askedFood(q), q).toBeNull();
  });

  it('changes the name of no dish or drink', () => {
    for (const name of PAGE_NAMES) expect(askedFood(name), name).toBeNull();
  });
});

describe('asksOpenNow', () => {
  it('needs the moment, not only the word', () => {
    for (const q of ['abierto ahora', 'pizza abierta ahora', 'panaderías abiertas hoy', 'delivery abierto ahora pocitos', '¿Qué está abierto ahora?'])
      expect(asksOpenNow(q), q).toBe(true);
    for (const q of ['sandwich abierto', 'ahora', 'tarta abierta de manzana', 'pizza', 'abiertos']) expect(asksOpenNow(q), q).toBe(false);
  });

  it('is the name of no dish or drink', () => {
    for (const name of PAGE_NAMES) expect(asksOpenNow(name), name).toBe(false);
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
  it('keeps a restriction that came after the barrio when the address takes its place', () => {
    const state = parseSearch({ q: 'pizza en Pocitos para celíacos', lat: '-34.9', lng: '-56.1' });
    const zone = inZone(state.q!);
    if (!zone) throw new Error(state.q);
    expect(searchHref(inTypedZone(state, zone))).toBe('/buscar?q=pizza&zona=pocitos&dieta=sin-tacc&apto=1');
    const near = inTypedZone(state, zone, true);
    expect(near.apto).toBe(true);
    expect(searchBoxFields(near)).toEqual({ lat: '-34.9', lng: '-56.1', dieta: 'sin-tacc', apto: '1' });
  });

  it.each(['sin gluten vegetariano', 'para celíacos vegano'])('applies the strict choice after splitting "%s" from its barrio', (food) => {
    const q = `${food} en Pocitos`;
    const zone = inZone(q);
    if (!zone) throw new Error(q);
    const state = inTypedZone(parseSearch({ q, apto: '1', max: '500' }), zone);
    expect(state).toMatchObject({ zona: 'pocitos', q: undefined, apto: true });
    expect(searchBoxFields(state)).toEqual({ dieta: 'sin-tacc', apto: '1', max: '500' });
    const chosen = inTypedZone(parseSearch({ q, dieta: 'sin-tacc', apto: '1', lat: '-34.9', lng: '-56.1' }), zone, true);
    expect(chosen.said).toBe(food);
    expect(searchBoxFields(chosen)).toEqual({ dieta: 'sin-tacc', apto: '1', lat: '-34.9', lng: '-56.1' });
  });

  it('splits the food and the place typed together', () => {
    expect(inZone('Sushi pocitos')).toEqual({ q: 'Sushi', zona: 'pocitos' });
    expect(inZone('milanesa en Punta del Este')).toEqual({ q: 'milanesa', zona: 'punta-del-este' });
    expect(inZone('pizza en el centro')).toEqual({ q: 'pizza', zona: 'centro' });
    expect(inZone('milanesa montevideo')).toEqual({ q: 'milanesa', zona: 'montevideo' });
  });

  it('leaves a dish that says the name of a place, a place alone and what is no food', () => {
    for (const q of [
      'chivito prado',
      'torta durazno',
      'helado de durazno',
      'pocitos',
      'punta del este',
      'farmacia pocitos',
      'pizza',
      'café del prado',
      'sandwich del prado',
      'sushi de pocitos',
    ])
      expect(inZone(q), q).toBeNull();
    expect(inZone('pizza en durazno')).toEqual({ q: 'pizza', zona: 'durazno' });
  });

  it('takes over from the address or the zone chosen before, and the search box does not keep it', () => {
    const before = parseSearch({ q: 'sushi pocitos', lat: '-34.9', lng: '-56.1', envio: '1', max: '500' });
    const state = inTypedZone(before, { q: 'sushi', zona: 'pocitos' });
    expect(searchHref(state)).toBe('/buscar?q=sushi&zona=pocitos&max=500');
    expect(state.said).toBe('sushi pocitos');
    expect(searchBoxFields(state)).toEqual({ max: '500' });
  });

  it('gives way to an address chosen after typing it', () => {
    const chosen = parseSearch({ q: 'sushi pocitos', lat: '-34.9', lng: '-56.1', envio: '1' });
    const state = inTypedZone(chosen, { q: 'sushi', zona: 'pocitos' }, true);
    expect(searchHref(state)).toBe('/buscar?q=sushi&lat=-34.9&lng=-56.1&envio=1');
    // The box says "sushi": sent again, it is the same search.
    expect(state.said).toBeUndefined();
    expect(searchBoxFields(state)).toEqual({ lat: '-34.9', lng: '-56.1', envio: '1' });
    expect(inTypedZone(chosen, { q: 'pizza sin gluten', zona: 'pocitos' }, true)).toMatchObject({ q: 'pizza', said: 'pizza sin gluten', dieta: ['sin-tacc'] });
  });

  it('reads the diet or the cuisine typed with the zone, and every link keeps the same search', () => {
    const asked = (q: string) => {
      const typed = inZone(q);
      if (!typed) throw new Error(q);
      return inTypedZone(parseSearch({ q }), typed);
    };
    const pizza = asked('pizza sin gluten pocitos');
    expect(pizza).toMatchObject({ q: 'pizza', dieta: ['sin-tacc'], zona: 'pocitos' });
    expect(parseSearch(Object.fromEntries(new URL(searchHref(pizza), 'https://x').searchParams))).toMatchObject({ q: 'pizza', dieta: ['sin-tacc'], zona: 'pocitos' });
    expect(searchBoxFields(pizza)).toEqual({});
    expect(asked('vegano pocitos')).toMatchObject({ q: undefined, dieta: ['vegano'], zona: 'pocitos' });
    expect(asked('comida china pocitos')).toMatchObject({ q: undefined, cocina: ['china'], zona: 'pocitos' });
  });
});

// Restaurants whose own name holds a zone or the words of a question: the whole name is looked for too.
describe('typedName', () => {
  const named = (q: string, places: string[]) => {
    const state = parseSearch({ q });
    const typed = state.q ? inZone(state.q) : null;
    const whole = typedName(typed ? inTypedZone(state, typed) : state);
    return whole
      ? placesNamed(
          whole,
          places.map((name) => ({ name, city: 'montevideo' })),
          [],
          'montevideo',
        ).map(({ name }) => name)
      : [];
  };

  it.each(['La Pasiva Pocitos', 'Pizza Centro', 'A la Plancha Delivery', 'Pizzas Delivery', 'Viandas a Domicilio', 'Quiero Pastel', 'Quiero Sin Gluten'])('%s', (name) => {
    expect(named(name, ['Otro Lugar', name])).toEqual([name]);
  });

  it('is nothing when all the words were searched', () => {
    for (const q of ['chivito', 'la pasiva', 'comida china']) expect(typedName(parseSearch({ q })), q).toBeUndefined();
  });
});
