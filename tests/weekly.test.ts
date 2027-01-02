import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adsAllowed } from '@/lib/ads';
import type { PriceChange } from '@/lib/catalog';
import type { CreatorsData } from '@/lib/creators/schema';
import { problems } from '@/lib/weekly/check';
import { addedLines, cardPicks, joined, joinedSince, neverSeen, priceMoves, shownBranches, topPicks, videoPicks, type DiscountedPlace, type Ranking } from '@/lib/weekly/pick';
import { partsOf, type WeeklyFacts, type WeeklyNote } from '@/lib/weekly/schema';

const change = (over: Partial<PriceChange> & { place?: string; line?: string }): PriceChange => ({
  kind: 'price',
  at: '2027-01-01T10:00:00Z',
  previousObservedAt: '2026-12-26T10:00:00Z',
  price: 400,
  previousPrice: 300,
  originalPrice: null,
  previousOriginalPrice: null,
  discountKnown: true,
  changePct: null,
  product: { id: over.line ?? 'Milanesa', name: over.line ?? 'Milanesa' },
  vendor: { id: over.place ?? 'Bar Uno', name: over.place ?? 'Bar Uno', city: 'montevideo' },
  ...over,
});

describe('branches that joined the app', () => {
  const known = Array.from({ length: 100 }, (_, index) => `${1000 + index}`);
  it('are the ones never seen with a recent id: an old id is a place that came back', () => {
    expect(joined([{ id: '1099' }, { id: '500' }, { id: '1100' }, { id: '2000' }], known).map(({ id }) => id)).toEqual(['1100', '2000']);
  });
  it('are none without a list of the known ones, or every branch would be new', () => {
    expect(joined([{ id: '2000' }], [])).toEqual([]);
  });
  it('have no line seen before the week, even when the list of known ids lacks them', () => {
    expect(joinedSince([{ firstSeenAt: '2026-12-22T12:55:18Z' }, { firstSeenAt: '2026-12-29T03:00:00Z' }], '2026-12-25')).toBe(false);
    expect(joinedSince([{ firstSeenAt: '2026-12-25T00:10:00Z' }], '2026-12-25')).toBe(true);
    expect(joinedSince([], '2026-12-25')).toBe(false);
  });
  it('show one of each brand, the chains last', () => {
    const branch = (name: string, menuProducts: number, street: string | null = null) => ({ id: name, name, menuProducts, address: { street } });
    const shown = shownBranches([
      branch('KFC - Montevideo Shopping', 92),
      branch('KFC - Aventura', 92),
      branch('Bar Uno - Centro', 20),
      branch('Bar Uno - Prado', 30),
      branch('Otro', 10),
    ]);
    expect(shown.map(({ name }) => name)).toEqual(['Bar Uno - Prado', 'Otro', 'KFC - Montevideo Shopping']);
    expect(shownBranches([branch('A', 20, 'Valdenegro 3409'), branch('B', 30, 'Valdenegro 3409')]).map(({ name }) => name)).toEqual(['B']);
  });
});

describe('price moves', () => {
  it('never call an offer a lower price, nor its end a rise', () => {
    const began = change({ place: 'A', price: 200, previousPrice: 400, originalPrice: 400 });
    const ended = change({ place: 'B', price: 400, previousPrice: 200, previousOriginalPrice: 400 });
    expect(priceMoves([began, ended])).toMatchObject({ ups: [], downs: [], offers: [{ place: 'A', before: 400, price: 200, pct: -50 }] });
  });
  it('compare the list prices when an offer runs over a new one', () => {
    expect(priceMoves([change({ price: 300, originalPrice: 440, previousPrice: 400 })])).toMatchObject({ ups: [{ before: 400, price: 440, pct: 10 }], downs: [], offers: [] });
  });
  it('come biggest first, also when a brand repeats', () => {
    const up = (place: string, price: number) => change({ place, line: place, price });
    expect(priceMoves([up('A - Centro', 330), up('B', 360), up('A - Prado', 420), up('C', 390)]).ups.map(({ pct }) => pct)).toEqual([40, 30, 20]);
  });
  it('leave out bundles, jumps, pennies and what the source cannot tell', () => {
    const out = [
      change({ line: 'Promo 3x2 de muzzarella' }),
      change({ line: '2 x 1 pan de campo' }),
      change({ price: 900 }),
      change({ price: 120, previousPrice: 100 }),
      change({ discountKnown: false }),
      change({ previousObservedAt: null }),
    ];
    expect(priceMoves(out)).toEqual({ ups: [], downs: [], offers: [] });
  });
  it('name a brand and a product once, by the newest change of each line', () => {
    const down = (place: string) => change({ place, line: 'Pan dulce', price: 390, previousPrice: 650 });
    expect(priceMoves([down('Porto Vanila - Ellauri'), down('Porto Vanila Arocena')]).downs).toHaveLength(1);
    expect(priceMoves([change({ price: 400 }), change({ price: 350, previousPrice: 400, at: '2027-01-02T10:00:00Z' })])).toMatchObject({ ups: [], downs: [{ price: 350 }] });
  });
});

describe('new lines', () => {
  const added = (over: Parameters<typeof change>[0]) => change({ kind: 'added', previousPrice: null, ...over });
  it('are read newest first, two of a place at most, never from the first reading of a menu', () => {
    const lines = addedLines([
      added({ line: 'Viejo', at: '2026-12-30T10:00:00Z' }),
      added({ line: 'Nuevo' }),
      added({ line: 'Más viejo', at: '2026-12-29T10:00:00Z' }),
      added({ place: 'B', line: 'Salsa', price: 40 }),
      added({ place: 'C', previousObservedAt: null }),
      added({ place: 'D', line: 'Promo 3x2' }),
    ]);
    expect(lines.map(({ product }) => product)).toEqual(['Nuevo', 'Viejo']);
  });
  it('are the ones never seen: a line that comes back after some days off is no news', () => {
    const [back, fresh] = addedLines([added({ place: 'A', line: 'Yogur' }), added({ place: 'B', line: 'Flan' })]);
    const found = (firstSeenAt: string) => ({ firstSeenAt, image: null });
    const lines = neverSeen([
      { ...back, found: found('2026-12-19T07:19:00Z') },
      { ...fresh, found: found(fresh.at) },
      { ...fresh, place: 'C', found: null },
    ]);
    expect(lines.map(({ product }) => product)).toEqual(['Flan']);
  });
});

describe('card discounts', () => {
  const place = (name: string, bank: string, pct: number, until: string | null = null, kinds = [name]): DiscountedPlace => ({
    href: `/local/${name}`,
    name,
    city: 'montevideo',
    known: 0,
    kinds,
    discount: {
      name,
      lat: 0,
      lng: 0,
      page: null,
      banks: [{ id: bank, bank, offers: [{ pct, label: `${pct} %`, text: 'Visa', days: [1], daysKnown: true, cap: null, until, kind: 'credit', cards: [] }] }],
    },
  });
  it('put first what ends soon, then the biggest, and leave out what ends in two days', () => {
    const picks = cardPicks(
      [place('A', 'Itaú', 50, '2027-06-30'), place('B', 'BROU', 20, '2027-01-05'), place('C', 'OCA', 60, '2027-01-02'), place('D', 'BBVA', 10)],
      '2027-01-01',
    );
    expect(picks.map((pick) => pick.place)).toEqual(['B', 'A', 'D']);
    expect(picks[0]).toMatchObject({ days: 'lunes', label: '20 %' });
  });
  it('leave out one only published for other branches of the chain', () => {
    const [sure, maybe] = [place('A', 'Itaú', 10), place('B', 'BROU', 50)];
    expect(cardPicks([sure, { ...maybe, discount: { ...maybe.discount, otherBranches: true } }], '2027-01-01').map((pick) => pick.place)).toEqual(['A']);
  });
  it('name a bank and a kind of place twice at most, and a brand once', () => {
    expect(cardPicks([place('A', 'Itaú', 50), place('A', 'Itaú', 50), place('B', 'Itaú', 40), place('C', 'Itaú', 30)], '2027-01-01').map((pick) => pick.place)).toEqual(['A', 'B']);
    const iceCream = ['A', 'B', 'C'].map((name, index) => place(name, `Banco ${index}`, 50, null, [name, 'Helados']));
    expect(cardPicks(iceCream, '2027-01-01')).toHaveLength(2);
  });
});

describe('videos and picks', () => {
  const data = {
    updated: '2027-01-01',
    videos: [
      { id: '1', platform: 'tiktok', creator: '@a', at: '2026-12-29' },
      { id: '2', platform: 'tiktok', creator: '@b', at: '2026-12-30' },
      { id: '3', platform: 'tiktok', creator: '@c', at: '2026-11-01' },
    ],
    opinions: [0, 1, 2].map((video) => ({
      video,
      verdict: 'bueno',
      ad: video === 1,
      product: null,
      said: 'Le gusta',
      second: 0,
      chain: false,
      placeIds: [`p${video}`],
      vendorIds: [],
    })),
    places: [0, 1, 2].map((id) => ({ id: `p${id}`, branch: false, name: `Lugar ${id}`, city: null })),
  } as unknown as CreatorsData;
  it('take the recent videos, the paid ones last and said to be so', () => {
    expect(videoPicks(data, ({ id }) => `/x/${id}`, '2026-12-20').map(({ creator, ad }) => [creator, ad])).toEqual([
      ['@a', false],
      ['@b', true],
    ]);
  });

  const ranking = (food: string, ...names: string[]): Ranking => ({
    food,
    href: `/tops/${food}`,
    entries: names.map((name) => ({ slug: name, name, kind: 'local', tier: 'S', people: 10, inFavour: 9, why: 'Rica', href: `/local/${name}` })),
  });
  it('recommend three places nobody named yet, from rankings that take turns', () => {
    const rankings = [ranking('a', 'uno', 'dos'), ranking('b', 'tres'), ranking('c', 'cuatro'), ranking('d', 'cinco')];
    expect(topPicks(rankings, new Set(['/local/uno']), 0).map(({ place, position }) => [place, position])).toEqual([
      ['dos', 2],
      ['tres', 1],
      ['cuatro', 1],
    ]);
    expect(topPicks(rankings, new Set(), 1)[0].place).toBe('cinco');
  });
});

const facts: WeeklyFacts = {
  branches: [{ href: '/local/1', name: 'Bar Uno', city: 'montevideo', street: null, lines: 72, sells: [{ name: 'Pizza', price: 1290 }], photo: null }],
  branchesTotal: 51,
  ups: [],
  downs: [],
  offers: [],
  cards: [],
  videos: [],
  picks: [],
};
const words = {
  title: 'Bar Uno y muchos más se suman a la app',
  intro: 'Esta semana 51 locales se sumaron a PedidosYa. Entre ellos está Bar Uno, que vende una pizza a $1.290. Mirá la carta antes de pedir.',
  words: { branches: 'Bar Uno se sumó con 72 productos en su carta.', prices: '', cards: '', videos: '', picks: '' },
};

describe('the check before a note is published', () => {
  it('passes a note that says what the facts say', () => {
    expect(problems(words, facts)).toEqual([]);
    expect(partsOf(facts)).toEqual(['branches']);
  });
  it('lets a creator be named by a handle, and no link', () => {
    const branches = 'A @re_comiendo_ le gustó Bar Uno, que tiene 72 productos en su carta.';
    expect(problems({ ...words, words: { ...words.words, branches } }, facts)).toEqual([]);
    expect(problems({ ...words, words: { ...words.words, branches: `${branches} https://x.uy` } }, facts)).toEqual(['branches: sin enlaces ni formato']);
  });
  it('stops a figure the facts do not hold', () => {
    expect(problems({ ...words, intro: words.intro.replace('$1.290', '$1.190') }, facts)).toEqual(['intro: la cifra 1190 no está en los hechos']);
  });
  it('stops a price or a percentage that belongs to another place', () => {
    const move = { href: '/local/2', city: null, pct: 35 };
    const two = {
      ...facts,
      ups: [
        { ...move, place: 'Barra Vip', product: 'Flan', before: 260, price: 350 },
        { ...move, place: 'Porto Vanila', product: 'Pan dulce', before: 250, price: 390 },
      ],
    };
    const say = (prices: string) => problems({ ...words, words: { ...words.words, prices } }, two);
    expect(say('El flan de Barra Vip pasó de $260 a $350 en la lista.')).toEqual([]);
    expect(say('El flan de Barra Vip está en la lista a $390.')).toEqual(['prices: «$390» no es del local o del banco que se nombra antes']);
    // Two prices swapped in one sentence, and the digits of a date taken for a discount.
    expect(say('El flan de Barra Vip está a $390 y el pan dulce de Porto Vanila a $350.')).toHaveLength(2);
    const dated = { ...two, videos: [{ at: '2026-12-27' }] } as unknown as WeeklyFacts;
    expect(
      problems(
        { ...words, words: { ...words.words, videos: 'A un creador le gustó la tarta vasca de VASCANA.', prices: 'El flan de Barra Vip subió 27 % en la lista esta semana.' } },
        dated,
      ),
    ).toHaveLength(1);
  });
  it('does not take the digits of an address for a fact', () => {
    const branches = [{ ...facts.branches[0], href: '/local/658816' }];
    const said = { ...words, words: { ...words.words, branches: 'Bar Uno se sumó con 658816 productos en su carta.' } };
    expect(problems(said, { ...facts, branches })).toHaveLength(1);
  });
  it('stops what nobody knows or did, and a part left empty', () => {
    expect(problems({ ...words, title: 'Bar Uno abrió en Montevideo' }, facts).join()).toContain('abrió');
    expect(problems({ ...words, title: 'Abren 51 locales en Montevideo' }, facts).join()).toContain('Abren');
    expect(problems({ ...words, words: { ...words.words, branches: 'Fuimos a Bar Uno y tiene 72 productos en su carta.' } }, facts).join()).toContain('Fuimos');
    expect(problems({ ...words, words: { ...words.words, branches: '' } }, facts)).toHaveLength(1);
  });
});

describe('the published notes', () => {
  const notes = readdirSync(join('data', 'weekly'))
    .filter((file) => /^\d{4}-\d{2}-\d{2}\.json$/.test(file))
    .map((file) => [file, JSON.parse(readFileSync(join('data', 'weekly', file), 'utf8')) as WeeklyNote] as const);
  it.each(notes)('%s holds what its facts say', (file, note) => {
    expect(file).toBe(`${note.date}.json`);
    expect(problems(note, note.facts)).toEqual([]);
  });
});

describe('where there are no ads', () => {
  it('the notes, the pages about the site, the shared tops and the panel', () => {
    for (const path of ['/novedades', '/novedades/2027-01-01', '/acerca', '/contacto', '/terminos', '/tops/compartido/x', '/admin'])
      expect(adsAllowed(path, false), path).toBe(false);
    for (const path of ['/', '/tops/pizzas', '/plato/ramen', '/novedades-de-otro']) expect(adsAllowed(path, false), path).toBe(true);
  });
  it('and a page that says it has too little', () => {
    expect(adsAllowed('/restaurante/x-1', true)).toBe(false);
  });
});
