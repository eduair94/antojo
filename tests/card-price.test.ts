import { describe, expect, it } from 'vitest';
import type { CardDeal } from '@/lib/card-offers';
import { bestPct, cardPrice, cardPriceNote, cardPriceSource, cardPriceWords, cardSaving, payPrice, weekdayInUruguay, type PriceLine } from '@/lib/card-price';

const deal = (extra: Partial<CardDeal> = {}): CardDeal => ({
  bank: 'itau',
  pct: 25,
  label: '25\u00a0%',
  kind: 'credit',
  cards: ['itau-platinum'],
  days: null,
  daysKnown: true,
  cap: null,
  ...extra,
});
const PLATINUM = new Set(['itau-platinum']);
const FRIDAY = 5;
const at = (line: PriceLine, deals: CardDeal[], ids: ReadonlySet<string> = PLATINUM) => {
  const found = cardPrice(line, { deals }, ids, FRIDAY);
  return found && [found.price, found.counts];
};

describe('cardPrice', () => {
  it('takes the discount of my card off the price', () => {
    expect(at({ price: 500 }, [deal()])).toEqual([375, true]);
  });

  it('takes it off the list price, and keeps the promotion when that is better', () => {
    expect(at({ price: 400, originalPrice: 500 }, [deal()])).toEqual([375, true]);
    expect(at({ price: 300, originalPrice: 500 }, [deal()])).toBeNull();
  });

  it("takes it off the place's own price, where the card is used", () => {
    expect(at({ price: 500, ownPrice: 400 }, [deal()])).toEqual([300, true]);
    // Its own menu is the dearer one: 25 % off 600 is not better than 420 on the app.
    expect(at({ price: 420, ownPrice: 600 }, [deal()])).toBeNull();
  });

  it('says what it does not count: another day, unknown days, or only the bank known', () => {
    expect(at({ price: 500 }, [deal({ days: [4] })])).toEqual([375, false]);
    expect(at({ price: 500 }, [deal({ days: [4, 5] })])).toEqual([375, true]);
    expect(at({ price: 500 }, [deal({ daysKnown: false })])).toEqual([375, false]);
    expect(at({ price: 500 }, [deal()], new Set(['itau']))).toEqual([375, false]);
  });

  it('never counts what the chain gives at other branches, and says to ask', () => {
    const found = cardPrice({ price: 500 }, { deals: [deal()], ask: true }, PLATINUM, FRIDAY)!;
    expect([found.price, found.counts, payPrice({ price: 500 }, found)]).toEqual([375, false, 500]);
    expect(cardPriceNote(found)).toBe('$375 con Itaú · preguntá si vale acá');
  });

  it('prefers a smaller discount that holds today', () => {
    expect(at({ price: 500 }, [deal({ days: [4] }), deal({ pct: 10, label: '10\u00a0%' })])).toEqual([450, true]);
  });

  it('never halves the price for a 2x1, nor gives one to other cards', () => {
    expect(at({ price: 500 }, [deal({ pct: 50, label: '2x1' })])).toBeNull();
    expect(at({ price: 500 }, [deal()], new Set(['oca']))).toBeNull();
    expect(at({ price: 500 }, [deal()], new Set())).toBeNull();
    expect(cardPrice({ price: 500 }, undefined, PLATINUM, FRIDAY)).toBeNull();
  });
});

describe('the words of a card price', () => {
  const found = (extra: Partial<CardDeal>, ids: ReadonlySet<string> = PLATINUM) => cardPrice({ price: 500 }, { deals: [deal(extra)] }, ids, FRIDAY)!;

  it('names the bank and the discount under a price that counts it', () => {
    expect(cardPriceSource(found({}))).toBe('con Itaú · 25\u00a0%');
    expect(cardPriceSource(found({ days: [5] }))).toBe('con Itaú · 25\u00a0% hoy');
  });

  it('says the day, or what is not known, beside one that does not', () => {
    expect(cardPriceNote(found({ days: [4] }))).toBe('$375 con Itaú · jue');
    expect(cardPriceNote(found({}, new Set(['itau'])))).toBe('Desde $375 con Itaú');
    expect(cardPriceNote(found({ daysKnown: false }))).toBe('$375 con Itaú · preguntá qué días');
  });
});

describe('cardSaving', () => {
  it.each([
    [null, 500],
    ['Tope de $2.000 por mes', 500],
    ['Tope de $300 por mes', 300],
    ['Tope de compra $1500', 375],
    ['Tope de compra $10.000', 500],
    ['Tope de descuento $400 por compra', 400],
    ['Tope de devolución UYU 2.000 por mes en crédito y otros 2.000 en débito (más si sos Select o Private)', 500],
    ['Tope de compra USD 2.000', 500],
  ])('with "%s" a $2.000 bill saves %i', (cap, saved) => {
    expect(cardSaving(2000, { pct: 25, cap })).toBe(saved);
  });
});

it('payPrice only counts what holds today', () => {
  const line = { price: 500, ownPrice: 450 };
  expect(payPrice(line, { price: 300, deal: { ...deal(), bankName: 'Itaú', sure: true }, counts: true })).toBe(300);
  expect(payPrice(line, { price: 300, deal: { ...deal(), bankName: 'Itaú', sure: true }, counts: false })).toBe(450);
  expect(payPrice(line, null)).toBe(450);
});

it('bestPct is the most my cards get today', () => {
  expect(bestPct([deal(), deal({ pct: 50, label: '50\u00a0%', days: [1] }), deal({ pct: 50, label: '2x1' })], PLATINUM, FRIDAY)).toBe(25);
  expect(bestPct([], PLATINUM, FRIDAY)).toBe(0);
});

it("knows Uruguay's day, whatever the server's", () => {
  // Friday 2027-01-01 at 23:30 in Montevideo is Saturday in UTC.
  expect(weekdayInUruguay(Date.parse('2027-01-02T02:30:00Z'))).toBe(5);
  expect(weekdayInUruguay(Date.parse('2027-01-03T12:00:00Z'))).toBe(7);
});

describe('cardPriceWords', () => {
  const words = (days: number[] | null, lead?: boolean) => cardPriceWords(cardPrice({ price: 500 }, { deals: [deal({ days })] }, PLATINUM, FRIDAY)!, lead);
  it('repeats no figure that the big number already says, and gives it everywhere else', () => {
    expect(words(null)).not.toContain('$375');
    expect(words(null, false)).toContain('$375');
    expect(words([4])).toContain('$375');
  });
});
