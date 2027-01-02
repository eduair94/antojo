import { describe, expect, it } from 'vitest';
import { OPEN_KINDS, openHeading, openPath, splitOpen } from '@/lib/open-kinds';
import type { Zone } from '@/lib/catalog';
import { openWords, openStatus, weeklyHours } from '@/lib/opening';
import { kindInfo } from '@/lib/places';
import { namedLinks, openAsked, openNowLinks } from '@/lib/search-named';

const hours = (week: Record<string, string[]>) => weeklyHours(null, week)!.intervals;
/** Thursday, on Uruguay's clock. */
const at = (time: string) => new Date(`2026-12-17T${time}:00-03:00`);

describe('/abierto-ahora', () => {
  const lunch = { place: 'almuerzo', intervals: hours({ jueves: ['12–3 p. m.'] }) };
  const dinner = { place: 'cena', intervals: hours({ jueves: ['8 p. m.–12:30 a. m.'] }) };
  const friday = { place: 'viernes', intervals: hours({ viernes: ['9 a. m.–5 p. m.'] }) };
  const always = { place: 'siempre', intervals: hours({ jueves: ['Abierto las 24 horas'] }) };

  it('lists who is open, in the order they came, and says who opens first', () => {
    expect(splitOpen([friday, always, lunch, dinner], at('13:00'))).toEqual({ open: [always, lunch], next: { place: 'cena', when: 'hoy', time: '20:00' } });
    expect(splitOpen([friday, lunch, dinner], at('16:00'))).toEqual({ open: [], next: { place: 'cena', when: 'hoy', time: '20:00' } });
    expect(splitOpen([friday, lunch], at('16:00')).next).toEqual({ place: 'viernes', when: 'mañana', time: '09:00' });
    expect(splitOpen([], at('16:00'))).toEqual({ open: [], next: null });
  });

  it('names each list as people search it, and links to it', () => {
    expect(OPEN_KINDS.map(openHeading)).toContain('Panaderías y confiterías abiertas ahora');
    expect(openHeading('restaurant')).toBe('Restaurantes abiertos ahora');
    for (const kind of OPEN_KINDS) expect(openPath(kind)).toBe(`/abierto-ahora#${kindInfo(kind).slug}`);
    expect(openPath('sushi')).toBe('/abierto-ahora');
    expect(openPath()).toBe('/abierto-ahora');
  });

  it('never says open without the hour it closes', () => {
    expect(openWords(openStatus({ intervals: lunch.intervals, source: 'google' }, at('13:00')))).toEqual({ text: 'Abierto según su horario, hasta las 15:00', open: true });
    expect(openWords({ state: 'unknown' }).open).toBeNull();
  });
});

describe('openAsked', () => {
  const zone = (id: string, name: string, city = id) => ({ id, name, city, lat: -34.9, lng: -56.1 }) as Zone;
  const pocitos = zone('pocitos', 'Pocitos', 'montevideo');
  const punta = zone('punta-del-este', 'Punta del Este');
  const asked = (typed: string, q?: string) => openAsked(typed, q, [punta, pocitos]);

  it('tells the zone from what is looked for in it', () => {
    expect(asked('abierto ahora en pocitos', 'pocitos')).toEqual({ zone: pocitos });
    expect(asked('abierto hoy en punta del este', 'punta del este')).toEqual({ zone: punta });
    expect(asked('restaurantes abiertos ahora en Pocitos', 'restaurantes en Pocitos')).toEqual({ q: 'restaurantes', zone: pocitos });
    expect(asked('pizza abierta ahora', 'pizza')).toEqual({ q: 'pizza' });
    // No food and no kind of place: searched as it is.
    expect(asked('farmacia abierta ahora pocitos', 'farmacia pocitos')).toEqual({ q: 'farmacia pocitos' });
  });

  it('answers only searches about the hours', () => {
    expect(asked('abierto ahora', 'abierto ahora')).toEqual({});
    expect(asked('pocitos', 'pocitos')).toBeNull();
    expect(asked('sandwich abierto', 'sandwich abierto')).toBeNull();
    expect(openAsked(undefined, undefined, [])).toBeNull();
  });
});

describe('a search for what is open', () => {
  const hrefs = (input: Parameters<typeof openNowLinks>[0]) => openNowLinks(input).map(({ href }) => href);

  it('takes a food to the map with only the open places, and then to the list', () => {
    expect(hrefs({ q: 'pizza', isFood: true, point: null })).toEqual(['/mapa?q=pizza&abierto=1', '/abierto-ahora']);
  });

  it('takes a kind of place to its list', () => {
    expect(openNowLinks({ q: 'panaderías', isFood: false, point: null })).toEqual([
      { href: '/abierto-ahora#panaderias', label: 'Panaderías y confiterías abiertas ahora en Montevideo' },
    ]);
    // Some menus sell "pizzería" lines: the kind of place still wins.
    expect(hrefs({ q: 'pizzerias', isFood: true, point: null })).toEqual(['/abierto-ahora#pizzerias']);
    expect(openNowLinks({ q: 'parrillas', isFood: false, point: null })).toEqual([{ href: '/abierto-ahora', label: 'Todo lo abierto ahora en Montevideo' }]);
  });

  it('answers the words alone, and what is no food', () => {
    expect(hrefs({ q: 'abierto ahora', isFood: false, point: null })).toEqual(['/abierto-ahora']);
    expect(hrefs({ q: 'xyzzy', isFood: false, point: null })).toEqual(['/abierto-ahora']);
  });

  it('does not take the name of a chain for a food', () => {
    expect(hrefs({ q: 'la pasiva', isFood: true, point: null })).toEqual(['/abierto-ahora']);
  });

  it('looks around the place chosen, which has no list of its own', () => {
    expect(hrefs({ q: 'sushi', isFood: true, point: { lat: -34.96, lng: -54.95 } })).toEqual([
      '/mapa?q=sushi&lat=-34.96&lng=-54.95&abierto=1',
      '/mapa?lugares=1&lat=-34.96&lng=-54.95&abierto=1',
    ]);
  });

  it('"cerca de mí" with no food opens the map', () => {
    for (const q of ['cerca de mi', 'Cerca de mí', 'comida cerca', 'restaurantes cerca de casa']) expect(namedLinks(q, [], 'montevideo')[0]?.href, q).toBe('/mapa?lugares=1');
    for (const q of ['cerca', 'cerco de pan', 'pizza'])
      expect(
        namedLinks(q, [], 'montevideo').some(({ href }) => href.startsWith('/mapa')),
        q,
      ).toBe(q === 'cerca');
  });
});
