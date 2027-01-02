import { describe, expect, it } from 'vitest';
import type { CardDeal, CardSummary } from '@/lib/card-offers';
import type { PlaceProductHit, ProductHit, ProductSort } from '@/lib/catalog';
import type { OwnMenu } from '@/lib/own-menus';
import { ownPrices } from '@/lib/own-price';
import { searchPrices } from '@/lib/search-prices';

const FRIDAY = 5;
const deal = (extra: Partial<CardDeal> = {}): CardDeal => ({
  bank: 'itau',
  pct: 40,
  label: '40\u00a0%',
  kind: 'credit',
  cards: ['itau-platinum'],
  days: null,
  daysKnown: true,
  cap: null,
  ...extra,
});
const summary = (...deals: CardDeal[]): CardSummary => ({ best: '', banks: ['Itaú'], deals });
/** Who gives a discount, by the place's name. */
const places: Record<string, CardSummary> = { Con: summary(deal()), Jueves: summary(deal({ days: [4] })), Otra: summary(deal({ bank: 'oca', cards: [] })) };
const discounts = { summary: ({ name }: { name: string | null }) => places[name ?? ''] ?? null, deals: () => Object.values(places).flatMap(({ deals }) => deals) };

const line = (vendor: string, price: number, extra: Partial<ProductHit['product']> = {}) =>
  ({ product: { id: `${price}`, name: 'Pizza', price, originalPrice: null, units: null, ...extra }, vendor: { id: vendor, name: vendor } }) as unknown as ProductHit;
const own = new Map([['Propia', { href: '/restaurante/propia#carta', prices: ownPrices([{ name: 'Pizza', price: 350, currency: 'UYU' }]) } as unknown as OwnMenu]]);
const of = (cards: string[] = ['itau-platinum']) => searchPrices({ own, discounts, cards: new Set(cards), weekday: FRIDAY });
const order = (sort: ProductSort, cards?: string[]) =>
  of(cards)
    .rank([line('Sola', 300), line('Propia', 400), line('Jueves', 410), line('Con', 450), line('Otra', 500)], sort)
    .map(({ vendor }) => vendor.name);

describe('without cards, two prices: the app and the own menu', () => {
  const menu = (price: number) => ({ href: '#', prices: ownPrices([{ name: 'Pizza', price, currency: 'UYU' }]) }) as unknown as OwnMenu;
  const rows = [line('a', 400), line('b', 450), line('c', 450), line('d', 500)];
  const prices = searchPrices({
    own: new Map([
      ['b', menu(380)],
      ['d', menu(400)],
    ]),
    discounts,
    cards: new Set(),
  });
  const ids = (sort: ProductSort) => prices.rank(rows, sort).map(({ vendor }) => vendor.id);

  it('moves a row up when its own menu is cheaper, keeping the given order on ties', () => {
    expect(ids('price_asc')).toEqual(['b', 'a', 'd', 'c']);
  });

  it('ranks dearest first by the same lowest price', () => {
    expect(ids('price_desc')).toEqual(['c', 'a', 'd', 'b']);
  });

  it('leaves the rows it was given untouched', () => {
    ids('price_asc');
    expect(rows.map(({ vendor }) => vendor.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it("says the own menu's price and where it is", () => {
    expect(prices.ownPrice(rows[1])).toEqual({ price: 380, href: '#' });
    expect(prices.ownPrice(rows[0])).toBeNull();
  });
});

describe('searchPrices', () => {
  it("orders by what is paid: the place's own price and, today, the visitor's card", () => {
    // Con: 450 less 40 % is 270. Jueves only holds on Thursdays and today is Friday.
    expect(order('price_asc')).toEqual(['Con', 'Sola', 'Propia', 'Jueves', 'Otra']);
    expect(order('price_desc')).toEqual(['Otra', 'Jueves', 'Propia', 'Sola', 'Con']);
  });

  it('without cards, or with other ones, is the order of always', () => {
    expect(order('price_asc', [])).toEqual(['Sola', 'Propia', 'Jueves', 'Con', 'Otra']);
    expect(order('price_asc', ['scotia-clasica'])).toEqual(['Sola', 'Propia', 'Jueves', 'Con', 'Otra']);
  });

  it('a bank without its card says "Desde" and moves nothing', () => {
    expect(order('price_asc', ['itau'])).toEqual(['Sola', 'Propia', 'Jueves', 'Con', 'Otra']);
  });

  it('puts the biggest discount first, and leaves the nearest first alone', () => {
    expect(order('discount')[0]).toBe('Con');
    expect(order('distance')).toEqual(['Sola', 'Propia', 'Jueves', 'Con', 'Otra']);
  });

  it('by the piece, divides the price with the card too', () => {
    const rows = [line('Sola', 300, { units: 4 }), line('Con', 600, { units: 6 })];
    // 75 each against 360 / 6 = 60.
    expect(
      of()
        .rank(rows, 'unit_price_asc')
        .map(({ vendor }) => vendor.name),
    ).toEqual(['Con', 'Sola']);
  });

  it('a highest price also takes the dearer lines that the card brings under it', () => {
    const band = of().band(300)!;
    // 40 % at most: nothing over $500 can end up at $300.
    expect(band.prices).toEqual({ minPrice: 300, maxPrice: 500 });
    expect([line('Con', 450), line('Con', 520), line('Con', 290), line('Jueves', 450), line('Sola', 320)].map(band.has)).toEqual([true, false, false, false, false]);
  });

  it('asks for nothing more without a highest price or without cards that take something off today', () => {
    expect([of().band(undefined), of([]).band(300), of(['itau']).band(300), of(['scotia-clasica']).band(300)]).toEqual([null, null, null, null]);
  });

  it("a chain's discount known for other branches moves nothing", () => {
    const asked = { summary: () => ({ ...summary(deal()), ask: true as const }), deals: () => [deal()] };
    const prices = searchPrices({ own: new Map(), discounts: asked, cards: new Set(['itau-platinum']), weekday: FRIDAY });
    expect([prices.pay(line('Con', 450)), prices.band(300)!.has(line('Con', 450))]).toEqual([450, false]);
  });

  it('a place has a discount for me only when my cards get it; with none chosen, when any does', () => {
    const has = (name: string, cards?: string[]) => of(cards).hasDiscount({ name, lat: 0, lng: 0 });
    expect([has('Con'), has('Otra'), has('Sola')]).toEqual([true, false, false]);
    expect([has('Con', []), has('Otra', []), has('Sola', [])]).toEqual([true, true, false]);
  });

  it("orders the places' own menus the same way, dollars after pesos and never with a card", () => {
    const hit = (name: string, price: number, currency = 'UYU') => ({ product: { id: name, price, currency }, place: { name } }) as unknown as PlaceProductHit;
    const hits = [hit('Con', 20, 'USD'), hit('Sola', 300), hit('Con', 450)];
    expect([...hits].sort(of().placeOrder).map(({ product }) => product.price)).toEqual([450, 300, 20]);
    expect(hits.map(of().band(300)!.hasAtPlace)).toEqual([false, false, true]);
  });
});
