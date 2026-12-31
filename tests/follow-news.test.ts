import { describe, expect, it } from 'vitest';
import {
  FORGET_DAYS,
  LINES_KEPT,
  compareMenu,
  compareSellers,
  memoryOf,
  newsText,
  uyDay,
  type MenuMemory,
  type MenuReading,
  type News,
  type SellerRow,
  type SellersMemory,
} from '@/lib/follow/news';

const AT = '2026-12-28T12:00:00.000Z';

const menu = (prices: Record<string, number>, extra: Partial<MenuReading> = {}): MenuReading => ({
  source: 'app',
  at: AT,
  lines: Object.entries(prices).map(([name, price]) => ({ id: `id-${name}`, name, price })),
  ...extra,
});

/** The menus of consecutive days, and the news of each day. */
function days(readings: MenuReading[], from = 100): { news: News[][]; memory: MenuMemory } {
  let memory: MenuMemory | null = null;
  const news = readings.map((reading, index) => {
    // As the store does: the memory goes through JSON.
    const outcome = compareMenu(memory && (JSON.parse(JSON.stringify(memory)) as MenuMemory), reading, from + index);
    memory = outcome.memory;
    return outcome.news;
  });
  return { news, memory: memory! };
}

describe('the day', () => {
  it("is Uruguay's", () => {
    expect(uyDay(Date.parse('2026-12-28T02:59:00Z'))).toBe(uyDay(Date.parse('2026-12-27T12:00:00Z')));
    expect(uyDay(Date.parse('2026-12-28T03:00:00Z'))).toBe(uyDay(Date.parse('2026-12-28T12:00:00Z')));
  });
});

describe('a menu', () => {
  it('starts silent, and says nothing while nothing changes', () => {
    expect(days([menu({ Pizza: 400 }), menu({ Pizza: 400 })]).news).toEqual([[], []]);
  });

  it('tells prices that went down or up, and new lines', () => {
    const { news } = days([menu({ Pizza: 400, Faina: 100, Chivito: 500 }), menu({ Pizza: 350, Faina: 120, Chivito: 500, Milanesa: 450 })]);
    expect(news[1]).toEqual([
      { kind: 'baja', total: 1, lines: [{ name: 'Pizza', price: 350, before: 400 }] },
      { kind: 'nuevo', total: 1, lines: [{ name: 'Milanesa', price: 450 }] },
      { kind: 'sube', total: 1, lines: [{ name: 'Faina', price: 120, before: 100 }] },
    ]);
  });

  it('is silent about a price that goes and comes back', () => {
    const { news } = days([menu({ Pizza: 400 }), menu({ Pizza: 300 }), menu({ Pizza: 400 }), menu({ Pizza: 300 })]);
    expect(news.map((day) => day.length)).toEqual([0, 1, 0, 0]);
  });

  it('adds up small moves until they matter', () => {
    const { news } = days([menu({ Pizza: 400 }), menu({ Pizza: 408 }), menu({ Pizza: 416 })]);
    expect(news.map((day) => day.length)).toEqual([0, 0, 1]);
    expect(news[2][0].lines[0]).toMatchObject({ before: 400, price: 416 });
  });

  it('does not take a missing line, or a missing menu, for news', () => {
    const { news } = days([menu({ Pizza: 400, Faina: 100 }), menu({ Pizza: 400 }), menu({}), menu({ Pizza: 400, Faina: 100 })]);
    expect(news.flat()).toEqual([]);
  });

  it('forgets a line only after a year', () => {
    const first = compareMenu(null, menu({ Pizza: 400, Faina: 100 }), 100).memory;
    const second = compareMenu(first, menu({ Pizza: 400 }), 101).memory;
    expect(compareMenu(second, menu({ Pizza: 400, Faina: 100 }), 100 + FORGET_DAYS).news).toEqual([]);
    expect(compareMenu(second, menu({ Pizza: 400, Faina: 100 }), 101 + FORGET_DAYS).news).toMatchObject([{ kind: 'nuevo', total: 1 }]);
  });

  it('knows a line that only changed its name, and one spelled another way', () => {
    const renamed = menu({ 'Pizza a la muzza': 400 });
    renamed.lines[0].id = 'id-Pizza';
    expect(days([menu({ Pizza: 400 }), renamed]).news[1]).toEqual([]);
    expect(days([menu({ Fainá: 100 }), menu({ FAINA: 100 })]).news[1]).toEqual([]);
  });

  it('compares no price of a name listed at several', () => {
    const sizes = (small: number, large: number) =>
      menu(
        {},
        {
          lines: [
            { id: 'a', name: 'Pizza', price: small },
            { id: 'b', name: 'Pizza', price: large },
          ],
        },
      );
    expect(days([sizes(300, 600), sizes(200, 700)]).news[1]).toEqual([]);
  });

  it('does not believe another product under the same name', () => {
    expect(days([menu({ Pizza: 1000 }), menu({ Pizza: 100 })]).news[1]).toEqual([]);
  });

  it('starts again when the menu is another one', () => {
    expect(days([menu({ Pizza: 400 }), menu({ Pizza: 300, Faina: 90 }, { source: 'propia' })]).news[1]).toEqual([]);
  });

  it('tells no new lines from a photo, whose names vary, but does tell its prices, with a doubt', () => {
    const photo = { source: 'propia', photo: true } as const;
    const { news } = days([menu({ Pizza: 400 }, photo), menu({ Pizza: 300, 'Fugazzeta rellena': 500 }, photo)]);
    expect(news[1]).toEqual([{ kind: 'baja', total: 1, lines: [{ name: 'Pizza', price: 300, before: 400 }], photo: true }]);
    expect(newsText(news[1][0], 'lugar')).toContain('confirmalo con el local');
  });

  it('does not announce a menu that doubled: the first reading was short', () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, index) => [`Plato ${index}`, 100 + index]));
    expect(days([menu({ Pizza: 400 }), menu({ Pizza: 400, ...many })]).news[1]).toEqual([]);
  });

  it('announces the first menu of a place that had none', () => {
    const { news } = days([menu({}, { source: 'propia' }), menu({ Pizza: 400 }, { source: 'propia' })]);
    expect(news[1]).toEqual([{ kind: 'carta', total: 1, lines: [] }]);
  });

  it('keeps a few lines of many and counts them all', () => {
    const before = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`Plato ${index}`, 1000]));
    const after = Object.fromEntries(Object.keys(before).map((name) => [name, 800]));
    const [news] = days([menu(before), menu(after)]).news[1];
    expect(news.total).toBe(12);
    expect(news.lines).toHaveLength(LINES_KEPT);
    expect(newsText(news, 'lugar')).toMatch(/^Bajaron 12 precios: .+ y 9 más$/);
  });

  it('is not fooled by names that are words of the language', () => {
    expect(days([menu({ constructor: 400, Pizza: 100 }), menu({ constructor: 300, Pizza: 100, toString: 50 })]).news[1].map(({ kind }) => kind)).toEqual(['baja', 'nuevo']);
  });
});

const row = (place: string, value: number, extra: Partial<SellerRow> = {}): SellerRow => ({
  place,
  name: `Local ${place}`,
  product: 'Ramen',
  value,
  href: `/local/${place}`,
  at: AT,
  ...extra,
});

function sellers(readings: { rows: SellerRow[]; whole?: boolean; day?: number }[]): News[][] {
  let memory: SellersMemory | null = null;
  return readings.map(({ rows, whole = true, day }, index) => {
    const outcome = compareSellers(memory && (JSON.parse(JSON.stringify(memory)) as SellersMemory), { rows, whole, at: AT }, day ?? 100 + index);
    memory = outcome.memory;
    return outcome.news;
  });
}

describe('a dish or a search', () => {
  it('tells a new place and a new lowest price', () => {
    const news = sellers([{ rows: [row('1', 500)] }, { rows: [row('1', 500), row('2', 400)] }]);
    expect(news[0]).toEqual([]);
    expect(news[1].map(({ kind }) => kind)).toEqual(['minimo', 'lugar']);
    expect(newsText(news[1][0], 'plato')).toBe('Ahora desde $400 en Local 2. Lo más barato del último mes era $500');
    expect(newsText(news[1][1], 'plato')).toMatch(/^Un lugar más lo vende: Local 2/);
    expect(newsText(news[1][1], 'busqueda')).toMatch(/^Un lugar nuevo en los resultados: Local 2/);
  });

  it('ignores a small drop and a price already seen this month', () => {
    expect(sellers([{ rows: [row('1', 500)] }, { rows: [row('1', 490)] }]).flat()).toEqual([]);
    expect(sellers([{ rows: [row('1', 400)] }, { rows: [row('1', 500)] }, { rows: [row('1', 400)] }]).flat()).toEqual([]);
  });

  it('does not call a place new when it comes back, or joins the app under its own name', () => {
    expect(sellers([{ rows: [row('1', 500), row('2', 600)] }, { rows: [row('1', 500)] }, { rows: [row('1', 500), row('2', 600)] }]).flat()).toEqual([]);
    expect(sellers([{ rows: [row('carta:x', 500, { name: 'La Pasiva' })] }, { rows: [row('77', 500, { name: 'LA PASIVA' })] }]).flat()).toEqual([]);
  });

  it('waits for a whole reading before calling a place new', () => {
    // The first one was cut: nobody knows who was missing.
    expect(sellers([{ rows: [row('1', 500)], whole: false }, { rows: [row('1', 500), row('2', 600)] }]).flat()).toEqual([]);
    // A cut one in the middle keeps the new place for the next whole one.
    const news = sellers([{ rows: [row('1', 500)] }, { rows: [row('1', 500), row('2', 600)], whole: false }, { rows: [row('1', 500), row('2', 600)] }]);
    expect(news.map((day) => day.map(({ kind }) => kind))).toEqual([[], [], ['lugar']]);
  });

  it('takes an empty reading for nothing at all, and tells the first result of a search that had none', () => {
    expect(sellers([{ rows: [row('1', 500)] }, { rows: [] }, { rows: [row('1', 500)] }]).flat()).toEqual([]);
    expect(sellers([{ rows: [] }, { rows: [row('1', 500)] }])[1].map(({ kind }) => kind)).toEqual(['lugar']);
  });

  it('counts a place with several lines once, at its cheapest', () => {
    const [, news] = sellers([{ rows: [row('1', 500)] }, { rows: [row('1', 500), row('2', 700), row('2', 600)] }]);
    expect(news).toMatchObject([{ kind: 'lugar', total: 1, lines: [{ price: 600 }] }]);
  });

  it('never names a gluten-free line without the warning of its business', () => {
    const warns = { warns: true as const };
    const [, one] = sellers([{ rows: [row('1', 500)] }, { rows: [row('1', 500), row('2', 400, warns)] }]);
    expect(newsText(one[0], 'busqueda')).toBe('Ahora desde $400 en Local 2 (avisa de gluten o trazas). Lo más barato del último mes era $500');
    expect(newsText(one[1], 'busqueda')).toBe('Un lugar nuevo en los resultados: Local 2 ($400, avisa de gluten o trazas)');
    const [, many] = sellers([{ rows: [row('1', 500)] }, { rows: [row('1', 500), row('2', 600), row('3', 610, warns), row('4', 620), row('5', 630, warns), row('6', 640)] }]);
    expect(newsText(many[0], 'busqueda')).toBe(
      '5 lugares nuevos en los resultados: Local 2 ($600), Local 3 ($610, avisa de gluten o trazas), Local 4 ($620) y 2 más (1 avisa de gluten o trazas)',
    );
  });

  it('says when the price is for one piece', () => {
    const start = compareSellers(null, { rows: [row('1', 90)], whole: true, piece: true, at: AT }, 1);
    const { news } = compareSellers(start.memory, { rows: [row('1', 70)], whole: true, piece: true, at: AT }, 2);
    expect(newsText(news[0], 'plato')).toMatch(/la unidad en Local 1/);
  });
});

describe('a followed search that is read as another one', () => {
  it('starts over once, and then goes on', () => {
    const [followed, reads] = ['busqueda:q=pizza sin gluten', 'busqueda:q=pizza&dieta=sin-tacc'];
    const old: SellersMemory = { places: { a: 100 }, names: { a: 100 }, lows: [[500, 100]], whole: true };
    expect(memoryOf(old, followed, followed)).toBe(old);
    expect(memoryOf(old, followed, reads)).toBeNull();
    const started: SellersMemory = { ...old, of: reads };
    expect(memoryOf(started, followed, reads)).toBe(started);
    expect(memoryOf(null, followed, reads)).toBeNull();
  });
});
