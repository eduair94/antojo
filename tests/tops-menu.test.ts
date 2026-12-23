import { describe, expect, it } from 'vitest';
import { isNamed, isOfBrand, pickLines } from '@/lib/tops/menu';
import { broadText, listText, opinionsText, sourcesText } from '@/lib/tops/text';

const line = (name: string, price: number, extra: { image?: string; popular?: boolean } = {}) => ({ name, price, image: extra.image ?? null, popular: extra.popular });

describe('the menu lines shown', () => {
  it('start with what people name', () => {
    const lines = [line('Hamburguesa clásica', 400, { popular: true }), line('Hamburguesa Oklahoma doble', 520), line('Cheese', 410)];
    expect(pickLines(lines, ['la Oklahoma'], 2).map(({ name }) => name)).toEqual(['Hamburguesa Oklahoma doble', 'Hamburguesa clásica']);
  });

  it('leave the family size and repeats for last', () => {
    const lines = [line('Combo 10 burgers', 4200), line('Cheese', 410), line('Cheese', 410), line('Bacon', 450)];
    expect(
      pickLines(lines, [], 2)
        .map(({ name }) => name)
        .sort(),
    ).toEqual(['Bacon', 'Cheese']);
  });

  it('are none for an empty menu', () => expect(pickLines([], ['x'], 3)).toEqual([]));

  it('do not match on the name of the food alone', () => {
    expect(isNamed('Hamburguesa con cheddar', 'hamburguesa')).toBe(false);
    expect(isNamed('Pizza Margherita', 'margherita')).toBe(true);
  });
});

describe('the counts in words', () => {
  it('say where the ranking of every source comes from', () => {
    expect(broadText({ reviews: 422155, places: 301 }, 822)).toBe('422.155 reseñas de Google Maps y 822 opiniones de Reddit, YouTube y la prensa, sobre 301 lugares');
    expect(sourcesText({ press: 3, reddit: 14 })).toBe('Reddit 14, prensa 3');
    expect(sourcesText({})).toBe('');
  });

  it('say how many are in favour and who puts it first', () => {
    expect(opinionsText({ people: 110, inFavour: 100, favourite: 34 })).toBe('110 opiniones, 91 % a favor. 34 lo ponen primero.');
    expect(opinionsText({ people: 3, inFavour: 3, favourite: 0 })).toBe('3 opiniones, 100 % a favor.');
  });
  it('and where they come from', () => expect(listText({ opinions: 1938, people: 612, threads: 140 })).toBe('1.938 opiniones de 612 personas en 140 fuentes'));
});

it('knows a product by its brand, not by a word of it', () => {
  expect(isOfBrand('Alfajor Juana La Loca x 80 g', 'Juana la Loca')).toBe(true);
  expect(isOfBrand('Alfajor de nieve', 'Punta Ballena')).toBe(false);
  expect(isOfBrand('Chivito Punta del Este', 'Punta Ballena')).toBe(false);
});
