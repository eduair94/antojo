import { describe, expect, it } from 'vitest';
import { lineKey, lowestPrice, menuSavings, ownPriceOf, ownPrices, priceVerdict, rankByLowest, saving } from '@/lib/own-price';

describe('lineKey', () => {
  it('reads two spellings of one menu line as the same', () => {
    expect(lineKey('Croissant de jamón y queso')).toBe(lineKey('CROISSANT JAMON Y QUESO'));
    expect(lineKey('Papas Fritas ( 200 G)')).toBe(lineKey('Papas fritas (200 g)'));
    expect(lineKey('Old City.')).toBe(lineKey('Old City'));
    expect(lineKey('Milanesa c/ fritas')).toBe(lineKey('Milanesa con fritas'));
    expect(lineKey('Scones de queso')).toBe(lineKey('Scon de queso'));
  });

  it('keeps sizes and counts apart', () => {
    expect(lineKey('Empanadas x6')).not.toBe(lineKey('Empanadas x12'));
    expect(lineKey('Coca Cola 600ml')).not.toBe(lineKey('Coca Cola 1,5 l'));
    expect(lineKey('Capricciosa')).not.toBe(lineKey('Capricciosa (Media)'));
  });

  it('keeps different dishes apart', () => {
    expect(lineKey('Milanesa de pollo')).not.toBe(lineKey('Milanesa de carne'));
  });
});

describe('ownPrices and ownPriceOf', () => {
  const menu = ownPrices([
    { name: 'Capricciosa', price: 780, currency: 'UYU' },
    { name: 'Carrot Cake', price: 1600, currency: 'UYU' },
    { name: 'Docena de medialunas', price: 450, currency: 'UYU' },
    { name: 'Ojo de bife', price: 28, currency: 'USD' },
    { name: 'Pizza muzzarella', price: 400, currency: 'UYU' },
    { name: 'Pizza Muzzarella', price: 620, currency: 'UYU' },
    { name: 'Faina', price: 90, currency: 'UYU' },
    { name: 'Fainá', price: 90, currency: 'UYU' },
  ]);

  it('finds the own-menu price of an app line by its name', () => {
    expect(ownPriceOf(menu, { name: 'CAPRICCIOSA', price: 830 })).toBe(780);
  });

  it('answers null for a line the own menu does not list', () => {
    expect(ownPriceOf(menu, { name: 'Napolitana', price: 830 })).toBeNull();
    expect(ownPriceOf(undefined, { name: 'Capricciosa', price: 830 })).toBeNull();
  });

  it('drops a price that can only be another product: a slice against the whole cake, a dozen at a third', () => {
    expect(ownPriceOf(menu, { name: 'Carrot cake', price: 290 })).toBeNull();
    expect(ownPriceOf(menu, { name: 'Docena De Medialunas', price: 1150 })).toBeNull();
  });

  it('leaves dollar menus out', () => {
    expect(ownPriceOf(menu, { name: 'Ojo de bife', price: 1100 })).toBeNull();
  });

  it('does not compare a name the own menu lists at several prices', () => {
    expect(ownPriceOf(menu, { name: 'Pizza muzzarella', price: 600 })).toBeNull();
  });

  it('keeps a name listed twice at one price', () => {
    expect(ownPriceOf(menu, { name: 'Fainá', price: 100 })).toBe(90);
  });

  it('answers null for an app line without a price', () => {
    expect(ownPriceOf(menu, { name: 'Capricciosa', price: null })).toBeNull();
    expect(ownPriceOf(menu, { name: 'Capricciosa', price: 0 })).toBeNull();
  });
});

describe('lowestPrice, saving and priceVerdict', () => {
  it('takes the own-menu price when it is lower', () => {
    expect(lowestPrice({ price: 830, ownPrice: 780 })).toBe(780);
    expect(saving({ price: 830, ownPrice: 780 })).toEqual({ amount: 50, pct: 6 });
    expect(priceVerdict({ price: 830, ownPrice: 780 })).toBe('own-cheaper');
  });

  it('keeps the app price when the own menu is dearer or the same', () => {
    expect(lowestPrice({ price: 594, ownPrice: 890 })).toBe(594);
    expect(saving({ price: 594, ownPrice: 890 })).toBeNull();
    expect(priceVerdict({ price: 594, ownPrice: 890 })).toBe('app-cheaper');
    expect(saving({ price: 130, ownPrice: 130 })).toBeNull();
    expect(priceVerdict({ price: 130, ownPrice: 130 })).toBe('same');
  });

  it('is the app price alone without an own menu', () => {
    expect(lowestPrice({ price: 500 })).toBe(500);
    expect(lowestPrice({ price: 500, ownPrice: null })).toBe(500);
    expect(saving({ price: 500, ownPrice: null })).toBeNull();
    expect(priceVerdict({ price: 500 })).toBeNull();
  });

  it('never rounds a real saving down to 0 %', () => {
    expect(saving({ price: 1000, ownPrice: 998 })).toEqual({ amount: 2, pct: 1 });
  });
});

describe('rankByLowest', () => {
  // As a catalog price order returns them: by app price.
  const rows = [
    { id: 'a', price: 400, ownPrice: null },
    { id: 'b', price: 450, ownPrice: 380 },
    { id: 'c', price: 450, ownPrice: null },
    { id: 'd', price: 500, ownPrice: 400 },
  ];
  const ids = (direction: 'asc' | 'desc') => rankByLowest(rows, (row) => row, direction).map((row) => row.id);

  it('moves a row up when its own menu is cheaper, keeping the given order on ties', () => {
    expect(ids('asc')).toEqual(['b', 'a', 'd', 'c']);
  });

  it('ranks dearest first by the same lowest price', () => {
    expect(ids('desc')).toEqual(['c', 'a', 'd', 'b']);
  });

  it('leaves the rows it was given untouched', () => {
    ids('asc');
    expect(rows.map((row) => row.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('menuSavings', () => {
  it('counts the lines on both menus, the cheaper ones and their median saving', () => {
    const rows = [
      { price: 100, ownPrice: 90 }, // 10 %
      { price: 200, ownPrice: 160 }, // 20 %
      { price: 300, ownPrice: 210 }, // 30 %
      { price: 100, ownPrice: 100 },
      { price: 100, ownPrice: 120 },
      { price: 100, ownPrice: null },
    ];
    expect(menuSavings(rows)).toEqual({ compared: 5, cheaper: 3, medianPct: 20 });
  });

  it('has no median when nothing is cheaper', () => {
    expect(menuSavings([{ price: 100, ownPrice: 100 }])).toEqual({ compared: 1, cheaper: 0, medianPct: null });
    expect(menuSavings([])).toEqual({ compared: 0, cheaper: 0, medianPct: null });
  });
});
