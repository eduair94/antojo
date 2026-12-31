import { describe, expect, it } from 'vitest';
import { isLineOf } from '../lib/tops/carta';
import { cartaText, onMenuText } from '../lib/tops/text';
import { placeAtDoor } from '../lib/same-door';
import { menuScore, onMenu, rankCarta, sellers, talkScore, whereSold, type CartaCandidate } from '../scripts/tops/carta';
import type { CatalogBranch, CatalogPlace, CatalogPlaces, MenuLine } from '../scripts/tops/common';
import type { Entity } from '../scripts/tops/entities';
import { MENU_FOODS } from '../scripts/tops/foods';
import type { Opinion } from '../scripts/tops/rank';
import { TOP_FOODS } from '../lib/tops/foods';

const TODAY = '2026-12-24';
const names = (food: string, ...lines: (string | { name: string; section?: string; description?: string })[]) =>
  lines.map((line) => (typeof line === 'string' ? { name: line } : line)).flatMap((line) => (isLineOf(food, line) ? [line.name] : []));

describe('the place an app branch works in', () => {
  const at = (name: string, lat = -34.891276, more = {}) => ({ id: name, name, lat, lng: -56.184527, vendorIds: [] as string[], closed: null, ...more });
  const door = (branch: string, ...places: ReturnType<typeof at>[]) => placeAtDoor(at(branch), places)?.name ?? null;

  it('is the one at the same door with a name that starts alike', () => {
    expect(door('Yin Yang', at('Otro Café'), at('YinYang Café'))).toBe('YinYang Café');
    expect(door('Amorcito Restaurante Vegetariano Y Vegano', at('Amorcito Sabores Vegetarianos'))).toBe('Amorcito Sabores Vegetarianos');
  });

  it('is nobody further away, closed, with a branch of its own, or alike only in what it is', () => {
    expect(door('Yin Yang', at('YinYang Café', -34.8925))).toBeNull();
    expect(door('Yin Yang', at('YinYang Café', undefined, { closed: 'permanent' }))).toBeNull();
    expect(door('Yin Yang', at('YinYang Café', undefined, { vendorIds: ['9'] }))).toBeNull();
    expect(door('La Cantina - Reducto', at('Cantina del Olivol'))).toBeNull();
    expect(door('Pizzería Roma', at('Pizzería Napoli'))).toBeNull();
  });
});

describe('the menu lines of a food', () => {
  it('are cinnamon rolls however they are written, and what a shop of rolls calls only by its flavour', () => {
    const lines = ['Roll De Canela', 'Rol de canela con frosting', 'Rollitos de canela', 'Cinnamon rolls', 'Roll de manzana y canela', 'Caramel Pecanbon'];
    expect(names('rolls-de-canela', ...lines)).toEqual(lines);
    expect(names('rolls-de-canela', { name: 'Chocomaní', section: 'Rollos de canela' }, { name: 'Chocomaní', section: 'Alfajores' })).toHaveLength(1);
  });

  it('are not a coffee with one, a cookie, nor sushi', () => {
    expect(names('rolls-de-canela', 'Cappuccino + roll de canela', 'Promo roll de canela', 'Cookie cinnamon roll', 'Iced Cinnamon Roll Latte', 'New York roll')).toEqual([]);
  });

  it('are ginger lemonades, not teas nor plain lemonades', () => {
    expect(
      names('limonada-con-jengibre', 'Limonada menta y jengibre 1 L', 'Limón, Menta y Jengibre', { name: 'Limonada', description: 'Con jengibre y menta' }, 'Ginger lemonade'),
    ).toHaveLength(4);
    expect(names('limonada-con-jengibre', 'Limonada', 'Té de limón con jengibre', 'Cookie de limón y jengibre', 'Kombucha limón y jengibre')).toEqual([]);
  });

  it('are lemonades with mint and ginger, the two of them', () => {
    const lines = [
      'Limonada menta y jengibre 1 L',
      'Limonada (c/ Menta y Jengibre)',
      'Limón, Menta y Jengibre',
      { name: 'Limonada', description: 'Menta, jengibre, azúcar' },
      { name: 'Limonada de la casa', description: 'Sola, con menta o con menta y jengibre' },
    ];
    expect(names('limonada-con-menta-y-jengibre', ...lines)).toHaveLength(lines.length);
    expect(
      names(
        'limonada-con-menta-y-jengibre',
        'Limonada con jengibre',
        'Limonada con menta',
        'Té de menta, limón y jengibre',
        'Naranja, limón, jengibre y menta',
        { name: 'Limonada', description: 'Con toque de menta o jengibre' },
        { name: 'Limonada', description: 'Con menta / hibisco / jengibre' },
      ),
    ).toEqual([]);
  });

  it('are what carries frosting: by its name, by its description or by nature', () => {
    expect(
      names('frosting', 'Carrot cake', 'Red velvet', 'Cupcakes x2', 'Donas glaseadas', 'Croissant Frosting', {
        name: 'Cinnamon',
        section: 'Donuts rosquillas',
        description: 'Cubierta cream cheese frosting',
      }),
    ).toHaveLength(6);
  });

  it('are not a glazed sweet potato, a filled doughnut, an alfajor nor a lady called Doña', () => {
    expect(
      names(
        'frosting',
        'Boniato glaseado',
        'Alfajor carrot cake',
        'Cookie red velvet',
        'Extra frosting',
        { name: 'Donuts artesanal ddl', description: 'Donuts rellena de dulce de leche' },
        { name: 'Bacon donut', description: 'De carne en pan de donut, glaseado' },
        { name: 'Pizzeta Doña Yuli', description: 'Cubierta de muzzarella' },
        'Roll original sin frosting',
      ),
    ).toEqual([]);
  });

  it('have a rule and a page for every food searched', () => {
    for (const { slug } of MENU_FOODS) expect(TOP_FOODS.find(({ food }) => food === slug)?.carta, slug).toBeDefined();
  });
});

const place = (id: string, name: string, extra: Partial<CatalogPlace> = {}) =>
  ({ id, name, kind: 'cafe', city: 'Montevideo', rating: 4.7, ratingCount: 300, vendorIds: [], closed: null, lat: -34.9, lng: -56.1, ...extra }) as CatalogPlace;
const branch = (id: string, name: string, city = 'montevideo') => ({ id, name, city }) as CatalogBranch;
const line = (at: Partial<MenuLine>, name = 'Roll de canela'): MenuLine => ({ name, vendorId: null, placeId: null, popular: false, ...at });
const entity = (name: string, extra: Partial<Entity> = {}): Entity => ({ id: name, name, kind: 'local', placeIds: [], vendorIds: [], ...extra });
const found = (catalog: Partial<CatalogPlaces>, named: Entity[], lines: MenuLine[]) =>
  sellers({ places: [], vendors: [], ...catalog }, named, lines).map(({ entity: { name, placeIds, vendorIds }, lines: own }) => [
    name,
    placeIds.length,
    vendorIds.length,
    own.length,
  ]);

describe('who sells it', () => {
  it('is one business for all the branches of a chain', () => {
    const vendors = [branch('1', 'Desmadre - Pocitos'), branch('2', 'Desmadre- Lagomar', 'ciudad-de-la-costa')];
    expect(found({ vendors }, [], [line({ vendorId: '1' }), line({ vendorId: '2' })])).toEqual([['Desmadre', 0, 2, 2]]);
  });

  it('is the business people name, also in a branch nobody linked to it', () => {
    const catalog = { places: [place('p', 'Donut City', { vendorIds: ['1'] })], vendors: [branch('1', 'Donut City'), branch('2', 'Donut City - Maldonado', 'maldonado')] };
    const named = [entity('Donut City', { placeIds: ['p'], vendorIds: ['1'] })];
    expect(found(catalog, named, [line({ vendorId: '1' }), line({ vendorId: '2' })])).toEqual([['Donut City', 1, 2, 2]]);
    expect(named[0].vendorIds).toEqual(['1']);
  });

  it('is not its namesake of another town', () => {
    const catalog = { places: [place('a', 'La Barra'), place('b', 'La Barra', { city: 'Salto' })] };
    expect(found(catalog, [entity('La Barra', { placeIds: ['a'] })], [line({ placeId: 'b' })])).toEqual([['La Barra', 1, 0, 1]]);
  });

  it('counts once a place with two names on the app, and never a closed one', () => {
    const catalog = {
      places: [place('p', 'Darkside', { vendorIds: ['1', '2'] }), place('c', 'Cerrado', { closed: 'permanent' })],
      vendors: [branch('1', 'Darkside Café'), branch('2', 'Darkside Bros- Cafetería')],
    };
    expect(found(catalog, [], [line({ vendorId: '1' }), line({ vendorId: '2' }), line({ placeId: 'c' })])).toHaveLength(1);
  });
});

const candidate = (id: string, rating: number | null, extra: Partial<CartaCandidate> = {}): CartaCandidate => ({
  entity: id,
  reviews: rating ? { rating, count: 800 } : null,
  menu: { versions: 1, popular: false },
  ...extra,
});
const said = (id: string, people: number, stance: Opinion['stance'] = 'bueno'): Opinion[] =>
  Array.from({ length: people }, (_, index) => ({ entity: id, person: `${id}-${index}`, stance, source: 'reddit', score: 1, at: '2026-12-01' }));
const order = (candidates: CartaCandidate[], opinions: Opinion[] = []) => rankCarta(candidates, opinions, TODAY).map(({ entity: id }) => id);

describe('the ranking from the menus', () => {
  it('counts versions, not sizes', () => {
    expect(onMenu([line({}, 'Roll de canela'), line({}, 'Roll de canela x 6'), line({ popular: true }, 'Roll de canela con nutella')])).toEqual({ versions: 2, popular: true });
    expect(menuScore({ versions: 1, popular: false })).toBe(0);
    expect(menuScore({ versions: 40, popular: true })).toBe(1);
  });

  it('puts first, of two places scored the same, the one people name for it or that is about it', () => {
    expect(order([candidate('a', 4.6), candidate('b', 4.6)], said('b', 3))).toEqual(['b', 'a']);
    expect(order([candidate('a', 4.6), candidate('b', 4.6, { menu: { versions: 6, popular: true } })])).toEqual(['b', 'a']);
  });

  it('does not take one person for everybody', () => {
    const [one, ten] = [1, 10].map((people) => talkScore({ support: people, approval: 0.8 }));
    expect(one).toBeLessThan(ten / 2);
  });

  it('keeps a shop of rolls without a score on Google, and drops a place nothing is known of', () => {
    expect(order([candidate('a', 4.6), candidate('rolls', null, { menu: { versions: 8, popular: true } }), candidate('nada', null)]).sort()).toEqual(['a', 'rolls']);
  });

  it('leaves out the one people do not recommend', () => {
    expect(order([candidate('a', 4.6), candidate('malo', 4.9)], said('malo', 4, 'malo'))).toEqual(['a']);
  });
});

describe('its words', () => {
  it('say how many were compared and with what', () => {
    expect(cartaText({ places: 189, reviews: 214000 }, 'rolls de canela', 22)).toBe(
      '189 lugares que venden rolls de canela, con 214.000 reseñas de Google Maps y 22 opiniones de Internet',
    );
    expect(cartaText({ places: 124, reviews: 90000 }, 'limonada con jengibre', 0)).toBe('124 lugares que venden limonada con jengibre, con 90.000 reseñas de Google Maps');
    expect(onMenuText({ versions: 1, popular: false })).toBe('1 versión');
    expect(onMenuText({ versions: 6, popular: true })).toBe('6 versiones, entre lo más pedido del local');
  });
});

describe('where a business sells it', () => {
  const [centro, pocitos, own] = [place('centro', 'Rudy Centro', { vendorIds: ['1'] }), place('pocitos', 'Rudy Pocitos', { vendorIds: ['2'] }), place('own', 'Rudy Prado')];
  const branches = [branch('1', 'Rudy - Centro'), branch('2', 'Rudy - Pocitos')];
  const ids = (lines: MenuLine[]) => {
    const sold = whereSold([centro, pocitos, own], branches, lines);
    return [sold.places.map(({ id }) => id), sold.branches.map(({ id }) => id)];
  };

  it('is only the places whose menu, on the app or their own, has it', () => {
    expect(ids([line({ vendorId: '2' })])).toEqual([['pocitos'], ['2']]);
    expect(ids([line({ placeId: 'own' })])).toEqual([['own'], []]);
  });

  it('is all of them when no menu says so', () => {
    expect(ids([])).toEqual([
      ['centro', 'pocitos', 'own'],
      ['1', '2'],
    ]);
  });
});
