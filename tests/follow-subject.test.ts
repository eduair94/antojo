import { describe, expect, it } from 'vitest';
import { dishSubject } from '@/lib/follow/ids';
import { followedId, parseSubject, searchSubject } from '@/lib/follow/subject';
import { parseSearch } from '@/lib/search';

describe('what can be followed', () => {
  it('reads a place, on the app or with its own menu', () => {
    expect(parseSubject('lugar:app:12345')).toEqual({ kind: 'lugar', id: 'lugar:app:12345', source: 'app', place: '12345' });
    expect(parseSubject('lugar:carta:ChIJ_a-1')).toMatchObject({ source: 'carta', place: 'ChIJ_a-1' });
  });

  it('reads a dish or a drink, anywhere or in one place', () => {
    expect(parseSubject(dishSubject('/plato/ramen'))).toEqual({ kind: 'plato', id: 'plato:/plato/ramen', path: '/plato/ramen', slug: 'ramen', drink: false });
    expect(parseSubject(dishSubject('/bebida/kombucha', 'pocitos'))).toMatchObject({ slug: 'kombucha', drink: true, zona: 'pocitos' });
  });

  it('refuses anything else', () => {
    for (const id of [null, 7, '', 'lugar:app:', 'lugar:app:../x', 'plato:/tops/pizza', 'plato:/plato/Ramen', 'busqueda:', 'linea:1:2', `busqueda:q=${'a'.repeat(500)}`]) {
      expect(parseSubject(id)).toBeNull();
    }
  });
});

describe('a search to follow', () => {
  const search = (query: string, near?: string) => searchSubject(parseSearch(Object.fromEntries(new URLSearchParams(query))), near);

  it('keeps the words and the filters, not the order nor the page', () => {
    expect(search('q=sushi&zona=pocitos&max=500&orden=price_desc&pagina=3')).toBe('busqueda:q=sushi&zona=pocitos&max=500');
    expect(search('q=sushi&vista=mapa')).toBe(search('q=sushi'));
  });

  it('leaves out a search by card discount: banks change them every month', () => {
    expect(search('q=sushi&tarjeta=1')).toBeNull();
  });

  it('is one thing however it is written', () => {
    const id = search('max=500&q=sushi&bebida=vinos&bebida=cervezas');
    expect(parseSubject(id)?.id).toBe(id);
    expect(search('q=sushi&zona=montevideo')).toBe(search('q=sushi'));
    expect(parseSubject('busqueda:max=500&q=sushi&zona=montevideo&utm_source=x')?.id).toBe('busqueda:q=sushi&max=500');
  });

  it('never keeps the point of an address: the barrio stands for it', () => {
    const id = search('q=sushi&lat=-34.91&lng=-56.15&envio=1&radio=3', 'pocitos');
    expect(id).toBe('busqueda:q=sushi&zona=pocitos');
    expect(parseSubject('busqueda:q=sushi&lat=-34.91&lng=-56.15')?.id).toBe('busqueda:q=sushi');
  });

  it('needs words: without them every day is new', () => {
    expect(search('cat=pizzas')).toBeNull();
    expect(search('q=comida+china')).toBeNull();
  });

  it('takes a diet for words, also in what was followed before a diet was a filter', () => {
    expect(search('dieta=vegano')).toBe('busqueda:dieta=vegano');
    expect(parseSubject('busqueda:q=vegano')).toMatchObject({ id: 'busqueda:dieta=vegano', state: { dieta: ['vegano'] } });
    expect(parseSubject('busqueda:q=sin+gluten&zona=pocitos')?.id).toBe(search('dieta=sin-tacc&zona=pocitos'));
    expect(parseSubject('busqueda:q=pizza+sin+gluten')?.id).toBe(search('q=pizza&dieta=sin-tacc'));
  });

  it('finds the original id to stop following a search saved before two diets became filters', () => {
    const old = 'busqueda:q=sin+gluten+vegetariano&zona=pocitos';
    const current = 'busqueda:zona=pocitos&dieta=sin-tacc,vegetariano';
    expect(parseSubject(old)).toMatchObject({ id: current, state: { zona: 'pocitos', dieta: ['sin-tacc', 'vegetariano'], apto: false } });
    expect(followedId([old], current)).toBe(old);
    expect(followedId([old, current], current)).toBe(current);
    expect(followedId([old], current + '&apto=1')).toBeUndefined();
    expect(followedId([old], 'busqueda:dieta=sin-tacc,vegetariano')).toBeUndefined();
    expect(followedId(['busqueda:q=vegana&dieta=sin-tacc&apto=1'], 'busqueda:dieta=sin-tacc,vegano&apto=1')).toBe('busqueda:q=vegana&dieta=sin-tacc&apto=1');
  });
});
