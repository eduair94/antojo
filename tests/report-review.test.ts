import { describe, expect, it } from 'vitest';
import { decide, gather, isOddPrice, NO_LOOK, shelvesOf, type Catalog, type Proposal, type SecondLook } from '../scripts/reports/decide';
import type { DumpedProduct } from '../scripts/taxonomy/common';
import { REPORTED } from '../scripts/taxonomy/line-contexts';
import type { PhotoInsight } from '@/lib/photo-insight';
import type { ReportProblem, ReportRecord } from '@/lib/reports';
import type { Classification, DishEntry } from '@/lib/taxonomy/schema';

const product = (id: string, vendorId: string, name: string, section: string | null, price: number | null = 600, extra: Partial<DumpedProduct> = {}): DumpedProduct => ({
  id,
  vendorId,
  name,
  section,
  price,
  city: null,
  description: null,
  image: null,
  ...extra,
});
const entry = (slug: string, name: string, category: DishEntry['category'], extra: Partial<DishEntry> = {}) =>
  ({ slug, name, category, cuisine: 'internacional', rarity: 1, vendors: 30, median: 600, summary: 'Un roll.', names: [], ...extra }) as unknown as DishEntry;
const breakfast: Classification = { dish: 'New York', category: 'desayunos-y-meriendas', cuisine: 'estadounidense', rarity: 1 };

const products = [
  product('1', 'a', 'New York', 'Rolls clásicos'),
  product('2', 'a', 'Philadelphia', 'Rolls clásicos'),
  product('3', 'b', 'New York', 'Rolls clásicos'),
  product('4', 'c', 'New York', 'Brunch', 405, { description: 'Bagel, huevos y café' }),
  product('5', 'd', 'Roll Nueva York', 'Sushi', 60, { image: 'https://cdn.example/x/foto-1.jpg' }),
];
const catalog = (extra: Partial<Catalog> = {}): Catalog => ({
  products,
  names: { 'new york': breakfast, 'roll nueva york': { ...breakfast, dish: 'Roll Nueva York', category: 'sushi' } },
  lines: { labels: {}, held: {} },
  photos: {},
  overrides: {},
  dishes: new Map([entry('new-york', 'New York', 'desayunos-y-meriendas'), entry('roll-nueva-york', 'Roll Nueva York', 'sushi')].map((dish) => [dish.slug, dish])),
  ...extra,
});
const report = (problem: ReportProblem, of: Partial<ReportRecord>): ReportRecord => ({ id: 'REP-12345', problem, path: '/x', test: false, createdAt: 'x', ...of });
const line = (id: string, seller: string, name = 'New York') => ({ line: { id, seller, name, price: null } });
const nothing: Proposal = { lineas: [], categoria: null, descripcion: false, motivo: '' };
/** The second look: it takes the roll for a roll, and every other question without an answer. */
const look = (extra: Partial<SecondLook> = {}) => ({ second: { ...NO_LOOK, dishes: new Map([0, 1, 7].map((n) => [n, 'Roll Nueva York'])), ...extra }, repeated: false });
const alone = look();
const see = (asked: ReportRecord, from = catalog()) => gather(asked, from, shelvesOf(from));
const run = (asked: ReportRecord, proposal: Partial<Proposal> = {}, how = alone, from = catalog()) => decide(see(asked, from), { ...nothing, ...proposal }, from, how);
const isRoll = (prueba: string, n = 0) => ({ lineas: [{ n, plato: 'Roll Nueva York', prueba }], motivo: 'Está entre los rolls.' });

describe('what a report is about', () => {
  it('a line, by its id or by its name when the catalog gave it another', () => {
    const [found] = see(report('plato', line('1', 'a'))).lines;
    expect([found.product.id, found.label?.dish, found.neighbours.map(({ name }) => name)]).toEqual(['1', 'New York', ['Philadelphia']]);
    expect(see(report('plato', line('old', 'a'))).lines[0].product.id).toBe('1');
    expect(run(report('plato', line('9', 'a', 'Ramen'))).outcome).toBe('ya-no-esta');
  });

  it("a line of a place's own menu, filed under its app branch and with its own price", () => {
    const own = (vendorId: string, place: string) => product('x.uy#1', vendorId, 'New York', 'Porciones', 295, { ownMenu: true, place });
    const from = catalog({ products: [product('app-1', '77', 'New York', 'Pizzas', 560), own('77', 'carta:123'), own('88', 'carta:456')] });
    // A chain's menu has one id in every branch.
    for (const [seller, vendorId] of [
      ['carta:123', '77'],
      ['carta:456', '88'],
    ]) {
      const [found] = see(report('precio', line('x.uy#1', seller)), from).lines;
      expect([found.product.vendorId, found.product.price]).toEqual([vendorId, 295]);
    }
    expect(see(report('precio', line('app-1', '77')), from).lines[0].product.price).toBe(560);
  });

  it('a category, by every line of the dish and not only the one reported', () => {
    const { lines, dishLines } = see(report('categoria', line('1', 'a')));
    expect([lines.length, dishLines.length]).toEqual([1, 2]);
  });

  it('a dish, by one line for each section that names it', () => {
    expect(see(report('categoria', { dish: 'new-york' })).lines.map(({ product: { id } }) => id)).toEqual(['1', '4']);
  });
});

describe('another dish', () => {
  it('is taken with words of the menu, for that place alone', () => {
    const decision = run(report('plato', line('1', 'a')), isRoll('Rolls clásicos'));
    expect(decision).toMatchObject({
      outcome: 'corregido',
      changes: [{ kind: 'label', key: 'new york|rolls clasicos|a', label: { dish: 'Roll Nueva York', category: 'sushi', by: REPORTED } }],
    });
    expect(run(report('plato', line('1', 'a')), isRoll('philadelphia')).outcome).toBe('corregido');
  });

  it('is taken for every menu with that section when the dish was reported and the section proves it', () => {
    const [change] = run(report('plato', { dish: 'new-york' }), isRoll('Rolls clásicos')).changes;
    expect(change).toMatchObject({ key: 'new york|rolls clasicos' });
    const [narrow] = run(report('plato', { dish: 'new-york' }), isRoll('Philadelphia')).changes;
    expect(narrow).toMatchObject({ key: 'new york|rolls clasicos|a' });
  });

  it('goes to a person without that proof, without that dish, or against an earlier report', () => {
    const asked = report('plato', line('4', 'c'));
    for (const prueba of ['Rolls clásicos', 'el', '']) expect(run(asked, isRoll(prueba))).toMatchObject({ outcome: 'persona', changes: [] });
    expect(run(asked, { lineas: [{ n: 0, plato: 'Plato inventado', prueba: 'Brunch' }] }).outcome).toBe('persona');
    const corrected = (dish: string) => catalog({ lines: { labels: { 'new york|brunch|c': { ...breakfast, dish, by: REPORTED } }, held: {} } });
    expect(run(asked, isRoll('Brunch'), alone, corrected('New York')).outcome).toBe('persona');
    // The same again: a run that stopped before closing its reports.
    expect(run(asked, isRoll('Brunch'), alone, corrected('Roll Nueva York'))).toMatchObject({ outcome: 'corregido', changes: [] });
  });

  it('goes to a person when a second look, without the report, does not say the same', () => {
    expect(run(report('plato', line('1', 'a')), isRoll('Rolls clásicos'), look({ dishes: new Map([[0, 'New York']]) }))).toMatchObject({ outcome: 'persona', changes: [] });
    expect(run(report('plato', line('1', 'a')), isRoll('Rolls clásicos'), look({ dishes: new Map() })).outcome).toBe('persona');
  });

  it('goes to a person when the index takes the two names for one dish', () => {
    const proposal = { lineas: [{ n: 0, plato: 'York New', prueba: 'Rolls clásicos' }] };
    expect(run(report('plato', line('1', 'a')), proposal)).toMatchObject({ outcome: 'persona', changes: [] });
    expect(run(report('plato', line('1', 'a')), { lineas: [{ ...proposal.lineas[0], plato: 'New York' }] }).outcome).toBe('sin-cambios');
  });

  it('a line number out of the list changes nothing', () => {
    expect(run(report('plato', line('1', 'a')), isRoll('Rolls clásicos', 7))).toMatchObject({ outcome: 'sin-cambios', changes: [] });
  });
});

describe('a price', () => {
  it('is hidden when it cannot be right, never replaced', () => {
    expect(run(report('precio', line('5', 'd', 'Roll Nueva York')), {}, look({ wrongPrice: true }))).toMatchObject({
      outcome: 'corregido',
      changes: [{ kind: 'hold', key: 'roll nueva york|sushi|d', price: 60 }],
    });
  });

  it('stays when it is odd and a second look can explain it', () => {
    expect(run(report('precio', line('5', 'd', 'Roll Nueva York')))).toMatchObject({ outcome: 'sin-cambios', changes: [] });
  });

  it('is compared with the dish of the line, whatever dish the report names', () => {
    const dishes = new Map([...catalog().dishes, ['agua-mineral', entry('agua-mineral', 'Agua mineral', 'bebidas', { median: 100 })]]);
    const asked = report('precio', { ...line('1', 'a'), dish: 'agua-mineral' });
    expect(see(asked, catalog({ dishes })).dish?.slug).toBe('new-york');
    expect(run(asked, {}, look({ wrongPrice: true }), catalog({ dishes }))).toMatchObject({ outcome: 'sin-cambios', changes: [] });
  });

  it('stays when the menu says it, and a person looks when several say otherwise', () => {
    expect(run(report('precio', line('1', 'a')))).toMatchObject({ outcome: 'sin-cambios', changes: [] });
    expect(run(report('precio', line('1', 'a')), {}, { ...alone, repeated: true }).outcome).toBe('persona');
  });

  it('is odd only next to enough places', () => {
    expect(isOddPrice(60, entry('x', 'X', 'sushi'))).toBe(true);
    expect(isOddPrice(2500, entry('x', 'X', 'sushi'))).toBe(true);
    expect(isOddPrice(200, entry('x', 'X', 'sushi'))).toBe(false);
    expect(isOddPrice(60, entry('x', 'X', 'sushi', { vendors: 3 }))).toBe(false);
    expect(isOddPrice(null, undefined)).toBe(false);
  });
});

describe('the rest of a dish', () => {
  it('changes its category only when a second look agrees, and never a hand-written dish', () => {
    const asked = report('categoria', { dish: 'new-york' });
    expect(run(asked, { categoria: 'sushi' }).outcome).toBe('persona');
    expect(run(asked, { categoria: 'sushi' }, look({ category: 'sushi' })).changes).toEqual([{ kind: 'category', slug: 'new-york', category: 'sushi' }]);
    const curated = catalog({
      products: [product('1', 'a', 'Milanesa', null)],
      names: { milanesa: { ...breakfast, dish: 'Milanesa napolitana' } },
      dishes: new Map([['milanesa-napolitana', entry('milanesa-napolitana', 'Milanesa napolitana', 'milanesas')]]),
    });
    expect(run(report('categoria', { dish: 'milanesa-napolitana' }), { categoria: 'sushi' }, look({ category: 'sushi' }), curated).outcome).toBe('persona');
  });

  it('never turns round a category that somebody fixed', () => {
    const fixed = catalog({ overrides: { 'new-york': { category: 'postres' } } });
    const same = catalog({ overrides: { 'new-york': { category: 'sushi' } } });
    expect(run(report('categoria', { dish: 'new-york' }), { categoria: 'sushi' }, look({ category: 'sushi' }), same)).toMatchObject({ outcome: 'corregido', changes: [] });
    expect(run(report('categoria', { dish: 'new-york' }), { categoria: 'sushi' }, look({ category: 'sushi' }), fixed)).toMatchObject({ outcome: 'persona', changes: [] });
  });

  it('writes a wrong description again only when that was the report', () => {
    expect(run(report('descripcion', { dish: 'new-york' }), { descripcion: true }).changes).toEqual([{ kind: 'summary', slug: 'new-york' }]);
    expect(run(report('categoria', { dish: 'new-york' }), { categoria: 'sushi', descripcion: true }, look({ category: 'sushi' })).changes.map(({ kind }) => kind)).toEqual([
      'category',
      'summary',
    ]);
    expect(run(report('otro', { dish: 'new-york' }), { descripcion: true })).toMatchObject({ outcome: 'persona', changes: [] });
  });

  it('hides a photo that was already seen to show something else', () => {
    const asked = report('foto', line('5', 'd', 'Roll Nueva York'));
    const seen = (matches: boolean) => catalog({ photos: { 'foto-1': { matches, seen: 'pizza', kind: 'foto' } as PhotoInsight } });
    expect(run(asked, {}, alone, seen(false)).changes).toEqual([{ kind: 'photo', id: 'foto-1' }]);
    expect(run(asked, {}, alone, seen(true)).outcome).toBe('persona');
    expect(run(report('foto', line('1', 'a'))).outcome).toBe('sin-cambios');
  });
});
