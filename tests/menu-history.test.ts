import { describe, expect, it } from 'vitest';
import type { PlaceMenuChange } from '@/lib/catalog';
import { menuHistory, menuHistoryLede } from '@/lib/menu-history';

const move = (
  id: string,
  kind: PlaceMenuChange['kind'],
  previousPrice: number | null,
  price: number | null,
  at = '2026-12-22T18:26:24.000Z',
  before = '2026-12-17T18:47:41.000Z',
  currency: 'UYU' | 'USD' = 'UYU',
): PlaceMenuChange => ({
  kind,
  at,
  previousObservedAt: before,
  product: { id, name: id, section: null },
  currency,
  price,
  previousPrice,
  changePct: price && previousPrice ? ((price - previousPrice) / previousPrice) * 100 : null,
});

describe('menu history', () => {
  it('is null until something changes', () => {
    expect(menuHistory(undefined)).toBeNull();
    expect(menuHistory([])).toBeNull();
  });

  it('measures each dish from its first price to its last one', () => {
    const history = menuHistory([
      move('chivito', 'price', 400, 440, '2026-12-10T12:00:00.000Z', '2026-11-10T12:00:00.000Z'),
      move('chivito', 'price', 440, 500, '2027-01-10T12:00:00.000Z', '2026-12-10T12:00:00.000Z'),
      move('milanesa', 'price', 200, 190, '2026-12-10T12:00:00.000Z', '2026-11-10T12:00:00.000Z'),
    ])!;
    expect(history.prices.map((change) => change.price)).toEqual([500, 440, 190]);
    expect(history.up).toEqual({ dishes: 1, averagePct: 25 });
    expect(history.down).toEqual({ dishes: 1, averagePct: -5 });
    expect(history.since).toBe('2026-11-10T12:00:00.000Z');
    expect(menuHistoryLede(history)).toBe('Desde el 10 nov 2026: 1 precio subió (+25 %) y 1 precio bajó (-5 %).');
  });

  it('counts a dish once and by its last move when it left and came back', () => {
    const history = menuHistory([
      move('flan', 'removed', 150, null, '2026-12-10T12:00:00.000Z'),
      move('flan', 'added', null, 160, '2027-01-10T12:00:00.000Z'),
      move('budín', 'removed', 120, null),
    ])!;
    expect(history.added.map((change) => change.product.id)).toEqual(['flan']);
    expect(history.removed.map((change) => change.product.id)).toEqual(['budín']);
    expect(menuHistoryLede(history)).toContain('1 producto nuevo y 1 que ya no está.');
  });

  it('does not measure a dish whose currency changed, and says when prices came back', () => {
    const dollars = menuHistory([move('asado', 'price', 800, 21, '2027-01-10T12:00:00.000Z', undefined, 'USD'), move('asado', 'price', 700, 800)])!;
    expect(dollars.up.dishes + dollars.down.dishes).toBe(0);
    const back = menuHistory([move('faina', 'price', 100, 90, '2026-12-22T12:00:00.000Z'), move('faina', 'price', 90, 100, '2026-12-29T12:00:00.000Z')])!;
    expect(menuHistoryLede(back)).toBe('Desde el 17 dic 2026, los precios que se movieron volvieron a su valor.');
  });
});
