import { describe, expect, it } from 'vitest';
import { dealsOf, discountFinder, readDiscounts, summaryOf, todayInUruguay, type DiscountsAnswer } from '@/lib/card-discounts';
import { ALL_CARD_DISCOUNTS, bankList, byConditions, cardLabel, conditionsText, daysText, shortDays, type CardOffer } from '@/lib/card-offers';

type Item = DiscountsAnswer['items'][number];
type Bank = Item['banks'][number];
type Offer = NonNullable<NonNullable<DiscountsAnswer['brandFacts']>[string]['offers']>[number];

const bank = (extra: Partial<Bank> = {}): Bank => ({
  bankId: 'oca',
  bankName: 'OCA',
  creditDescription: '20% de descuento',
  debitDescription: null,
  availableDays: null,
  ...extra,
});
const item = (extra: Partial<Item> = {}): Item => ({
  locationId: 'freddo-001',
  brandId: 'freddo',
  brandName: 'Freddo',
  categories: ['Heladerías'],
  lat: -34.9,
  lng: -56.15,
  banks: [bank()],
  ...extra,
});
const offer = (extra: Partial<Offer> = {}): Offer => ({ bankId: 'oca', kind: 'credit', percentage: 20, extra: null, days: null, daysConfirmed: true, endsAt: null, ...extra });
const read = (items: Item[], offers?: Offer[]) => readDiscounts({ generatedAt: '2027-01-01T10:00:00Z', items, brandFacts: offers ? { freddo: { offers } } : undefined });
const card = (extra: Partial<CardOffer> = {}): CardOffer => ({
  pct: 20,
  label: '20\u00a0%',
  text: 'Visa',
  days: null,
  daysKnown: true,
  cap: null,
  until: null,
  kind: 'credit',
  cards: [],
  ...extra,
});

describe('readDiscounts', () => {
  it('keeps places to eat with a known point, and links to their page', () => {
    const { places, readAt } = read([item(), item({ categories: ['Ópticas'] }), item({ lat: NaN }), item({ source: 'kingui' })]);
    expect(readAt).toBe('2027-01-01T10:00:00Z');
    expect(places.map((place) => place.page)).toEqual([`${ALL_CARD_DISCOUNTS}/local/freddo-001`, null]);
  });

  it('prefers the detailed offers and says the same one once', () => {
    const [place] = read(
      [item()],
      [offer({ cardLabel: 'Visa', cap: 'Tope de $2.000', endsAt: '2027-06-30T23:59:59Z' }), offer({ cardLabel: 'Visa', cap: 'Tope de $2.000', endsAt: '2027-06-30' })],
    ).places;
    expect(place.banks).toEqual([{ id: 'oca', bank: 'OCA', offers: [card({ text: 'Visa (crédito)', cap: 'Tope de $2.000', until: '2027-06-30' })] }]);
  });

  it('leaves out an offer of other branches, or of one nobody could locate', () => {
    const [place] = read(
      [item()],
      [offer({ percentage: 50, locationIds: ['freddo-002'] }), offer({ percentage: 40, scopeUnresolved: true }), offer({ percentage: 10, locationIds: ['freddo-001'] })],
    ).places;
    expect(place.banks[0].offers.map(({ pct }) => pct)).toEqual([10]);
  });

  it("keeps the bank's sentence for the kind of card the details leave out", () => {
    const [place] = read([item({ banks: [bank({ debitDescription: '15% con débito', daysUnconfirmed: true })] })], [offer()]).places;
    expect(place.banks[0].offers).toMatchObject([
      { pct: 20, text: 'tarjetas de crédito' },
      { pct: 15, label: null, text: '15% con débito', daysKnown: false },
    ]);
  });

  it('keeps which cards each offer names', () => {
    const [place] = read([item({ banks: [bank({ debitDescription: '10% con OCA Blue débito' })] })], [offer({ productIds: ['oca-visa'] })]).places;
    expect(place.banks[0].offers.map(({ kind, cards }) => [kind, cards])).toEqual([
      ['credit', ['oca-visa']],
      ['debit', []],
    ]);
  });

  it('puts a brand without an address where it was found, and leaves the others out', () => {
    const { places } = readDiscounts({ generatedAt: null, items: [], brandOnly: [item({ brandName: 'Pastrami', lat: 0, lng: 0 }), item({ brandName: 'Adokin', lat: 0, lng: 0 })] });
    expect(places).toMatchObject([{ name: 'Pastrami', lat: -34.9252133 }]);
  });

  it('reads a 2x1, alone or beside a percentage', () => {
    const [place] = read([item()], [offer({ percentage: null, extra: '2x1' }), offer({ percentage: 30, extra: '2x1', cardLabel: 'Black' })]).places;
    expect(place.banks[0].offers.map(({ pct, label }) => [pct, label])).toEqual([
      [50, '2x1'],
      [30, '30\u00a0% o 2x1'],
    ]);
  });
});

describe('discountFinder', () => {
  const at = { lat: -34.9, lng: -56.15 };
  const finder = (items: Item[], offers?: Offer[], today = '2027-01-01') => discountFinder(read(items, offers), () => today);

  it('finds a place by name and distance', () => {
    const found = finder([item()]);
    expect(found.at({ name: 'Freddo - Portones', ...at })?.name).toBe('Freddo');
    // Not a chain: a place of the same name over a kilometre away is another one.
    const alone = finder([item({ brandName: 'Tito' })]);
    expect(alone.at({ name: 'Tito', ...at })?.name).toBe('Tito');
    expect(alone.at({ name: 'Tito', lat: -34.91, lng: -56.15 })).toBeNull();
    expect(found.at({ name: null, ...at })).toBeNull();
    expect(found.at({ name: 'Freddo', lat: null, lng: null })).toBeNull();
  });

  it('never joins two businesses on one point, as in a food court', () => {
    expect(finder([item({ brandName: 'Burger time' })]).at({ name: 'Sushi Club Carrasco', ...at })).toBeNull();
  });

  it('joins the banks of a branch its sources list twice, best first, not those of the next branch', () => {
    const santander = [bank({ bankId: 'santander', bankName: 'Santander', creditDescription: '25% de descuento' })];
    const twice = item({ source: 'kingui', lat: -34.90001 });
    const other = item({ locationId: 'freddo-002', lat: -34.9003, banks: santander });
    const next = item({ locationId: 'freddo-003', lat: -34.9011, banks: [bank({ bankId: 'bbva', bankName: 'BBVA' })] });
    const place = finder([next, other, twice]).at({ name: 'Freddo', ...at });
    expect(place?.banks.map((entry) => entry.bank)).toEqual(['Santander', 'OCA']);
    expect(place?.page).toBe(`${ALL_CARD_DISCOUNTS}/local/freddo-002`);
  });

  it('keeps the limit and the last day when the nearest entry only has the bare sentence', () => {
    const bare = item({ locationId: 'freddo-k1', brandId: 'freddo-k', source: 'kingui' });
    const detailed = item({ lat: -34.9002 });
    const place = finder([bare, detailed], [offer({ cap: 'Tope de $3.000 por mes', endsAt: '2027-02-28' })]).at({ name: 'Freddo', ...at });
    expect(place?.banks).toMatchObject([{ bank: 'OCA', offers: [{ cap: 'Tope de $3.000 por mes', until: '2027-02-28' }] }]);
  });

  it('leaves out a name that only resembles the place when another entry has its name', () => {
    const jardin = { name: 'Café del Jardín', ...at };
    const other = item({ brandName: 'Restaurante Jardín', banks: [bank({ bankId: 'bbva', bankName: 'BBVA' })] });
    expect(
      finder([other])
        .at(jardin)
        ?.banks.map((entry) => entry.bank),
    ).toEqual(['BBVA']);
    const own = item({ brandName: 'Café del Jardín', lat: -34.9002 });
    expect(
      finder([other, own])
        .at(jardin)
        ?.banks.map((entry) => entry.bank),
    ).toEqual(['OCA']);
  });

  it('gives one object per place, so a page sends it once however many lines it has', () => {
    const found = finder([item()]);
    expect(found.summary({ name: 'Freddo', ...at })).toBe(found.summary({ name: 'Freddo', ...at }));
  });

  it("gives a chain's discount to the branch whose address the source lacks, and says to ask there", () => {
    const grido = item({ brandName: 'Grido', brandId: 'freddo' });
    const far = { name: 'Grido helado', lat: -33.5, lng: -56.9 };
    expect(finder([grido]).at(far)).toMatchObject({ name: 'Grido', page: null, otherBranches: true });
    expect(finder([grido]).summary(far)?.ask).toBe(true);
    expect(finder([grido]).at({ name: 'Grido', ...at })?.otherBranches).toBeUndefined();
    // An offer for one address only says nothing of the others; nor does a chain where few branches take part.
    expect(finder([grido], [offer({ locationIds: ['freddo-001'] })]).at(far)).toBeNull();
    expect(finder([item({ brandName: 'La Pasiva' })]).at({ ...far, name: 'La Pasiva Entrevero' })).toBeNull();
  });

  it('drops an offer after its last day', () => {
    const offers = [offer({ endsAt: '2027-01-31' })];
    expect(finder([item()], offers, '2027-01-31').summary({ name: 'Freddo', ...at })?.best).toBe('20\u00a0%');
    expect(finder([item()], offers, '2027-02-01').at({ name: 'Freddo', ...at })).toBeNull();
  });
});

describe('the words', () => {
  const summary = (...banks: [string, CardOffer[]][]) => summaryOf({ banks: banks.map(([name, offers]) => ({ id: name.toLowerCase(), bank: name, offers })) });

  it('sums a place up by its best discount', () => {
    expect(summary(['OCA', [card()]])).toEqual({
      best: '20\u00a0%',
      banks: ['OCA'],
      deals: [{ bank: 'oca', pct: 20, label: '20\u00a0%', kind: 'credit', cards: [], days: null, daysKnown: true, cap: null }],
    });
    expect(summary(['OCA', [card(), card({ pct: 10 })]])?.best).toBe('Hasta 20\u00a0%');
    expect(summary(['OCA', [card({ pct: 50, label: '2x1' })]])?.best).toBe('2x1');
    expect(summary(['OCA', [card({ pct: null, label: null, text: 'Beneficio' })]])).toBeNull();
  });

  it('names the bank only when the discount is its own', () => {
    expect(cardLabel({ best: 'Hasta 25\u00a0%', banks: ['Santander'] })).toBe('Hasta 25\u00a0% con Santander');
    expect(cardLabel({ best: 'Hasta 30\u00a0%', banks: ['Itaú', 'OCA'] })).toBe('Hasta 30\u00a0% con tarjeta');
    expect(cardLabel({ best: '25\u00a0%', banks: ['OCA'], ask: true })).toBe('25\u00a0% con OCA · preguntá si vale acá');
  });

  it('lists banks and days', () => {
    expect([['Itaú'], ['Itaú', 'OCA'], ['Itaú', 'OCA', 'BBVA'], ['Itaú', 'OCA', 'BBVA', 'BROU']].map(bankList)).toEqual([
      'Itaú',
      'Itaú y OCA',
      'Itaú, OCA y BBVA',
      'Itaú, OCA y 2 más',
    ]);
    expect([null, [1, 2, 3, 4], [5, 7], [3], [1, 2, 3, 4, 5, 6, 7]].map(daysText)).toEqual([
      'todos los días',
      'de lunes a jueves',
      'viernes y domingos',
      'miércoles',
      'todos los días',
    ]);
  });

  it('shortens the days for a list, and leaves out "every day"', () => {
    expect([null, [1, 2, 3, 4], [5, 7], [3], [2, 4, 6]].map(shortDays)).toEqual([null, 'lun a jue', 'vie y dom', 'mié', 'mar, jue y sáb']);
  });

  it('joins the cards of one discount, never with those nobody named', () => {
    const deals = dealsOf([{ id: 'oca', bank: 'OCA', offers: [card({ cards: ['oca-visa'] }), card({ cards: ['oca-mastercard'] }), card(), card({ pct: null, label: null })] }]);
    expect(deals.map(({ cards }) => cards)).toEqual([['oca-visa', 'oca-mastercard'], []]);
  });

  it('says the conditions once for the cards that share them', () => {
    expect(conditionsText(card({ days: [1, 2, 3, 4], cap: 'Tope de $2.000 por mes', until: '2027-06-30' }))).toBe(
      'De lunes a jueves · Tope de $2.000 por mes · Hasta el 30/6/2027',
    );
    expect(conditionsText(card({ daysKnown: false }))).toBe('Preguntá qué días');
    // The sentence says its days: "todos los días" under it would be false.
    expect(conditionsText(card({ label: null, text: 'Los viernes 20% con tarjetas de crédito OCA' }))).toBe('');
    expect(conditionsText(card({ label: null, text: '20% con tarjetas de crédito OCA' }))).toBe('Todos los días');
    expect(byConditions([card(), card({ text: 'Black' }), card({ days: [5] })]).map(({ offers }) => offers.length)).toEqual([2, 1]);
  });

  it("reads the day on Uruguay's clock", () => {
    expect(todayInUruguay(Date.parse('2027-01-02T02:00:00Z'))).toBe('2027-01-01');
  });
});
