import { describe, expect, it } from 'vitest';
import type { CardDeal, CardOffer } from '@/lib/card-offers';
import {
  CARD_BANKS,
  cardsCookie,
  chosenBanks,
  MAX_CARDS,
  myDeals,
  myLabel,
  parseCardBook,
  readCardsCookie,
  splitByCards,
  tapBank,
  tapCard,
  unknownCards,
  type CardBook,
} from '@/lib/my-cards';

const EMPTY: CardBook = { items: [], pending: [] };
const bank = (id: string) => CARD_BANKS.find((one) => one.id === id)!;
const card = (id: string) => CARD_BANKS.flatMap(({ cards }) => cards).find((one) => one.id === id)!;
const ids = (book: CardBook) => book.items.map(({ id }) => id);
const deal = (extra: Partial<CardDeal> = {}): CardDeal => ({
  bank: 'itau',
  pct: 25,
  label: '25\u00a0%',
  kind: 'credit',
  cards: ['itau-visa-infinite', 'itau-master-black'],
  days: null,
  daysKnown: true,
  cap: null,
  ...extra,
});
const common = deal({ pct: 15, label: '15\u00a0%', cards: ['itau-platinum', 'itau-credito'] });
const mine = (deals: CardDeal[], ...chosen: string[]) => myDeals(deals, new Set(chosen)).map(({ pct, sure }) => [pct, sure]);

describe('choosing', () => {
  it('takes one tap for a bank, and another to take it back', () => {
    const book = tapBank(EMPTY, bank('itau'), 1);
    expect(ids(book)).toEqual(['itau']);
    expect(ids(tapBank(book, bank('itau'), 2))).toEqual([]);
  });

  it('puts the card in place of its bank, and the bank back when none is left', () => {
    const named = tapCard(tapBank(EMPTY, bank('itau'), 1), bank('itau'), card('itau-platinum'), 2);
    expect(ids(named)).toEqual(['itau-platinum']);
    const two = tapCard(named, bank('itau'), card('itau-volar-debito'), 3);
    expect(ids(tapBank(two, bank('itau'), 4))).toEqual([]);
    expect(ids(tapCard(named, bank('itau'), card('itau-platinum'), 3))).toEqual(['itau']);
  });

  it('owes the account every change, also what was taken back', () => {
    const named = tapCard(tapBank(EMPTY, bank('itau'), 1), bank('itau'), card('itau-platinum'), 2);
    expect([...named.pending].sort()).toEqual(['itau', 'itau-platinum']);
  });

  it('reads only ids it knows from the browser, the account or the cookie', () => {
    expect(ids(parseCardBook({ items: [{ id: 'itau', savedAt: 1 }, { id: 'banco-x', savedAt: 2 }, null] }))).toEqual(['itau']);
    expect(parseCardBook(null)).toEqual(EMPTY);
    expect([...readCardsCookie('oca.<script>.itau-platinum')]).toEqual(['oca', 'itau-platinum']);
    expect(readCardsCookie(undefined).size).toBe(0);
    expect(cardsCookie(new Set(['oca', 'itau-platinum']))).toBe('itau-platinum.oca');
  });

  it('has room for every id, each one once', () => {
    const all = CARD_BANKS.flatMap(({ id, cards }) => [id, ...cards.map((one) => one.id)]);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeLessThanOrEqual(MAX_CARDS);
    expect(chosenBanks(new Set(['oca-visa', 'brou'])).map(({ name }) => name)).toEqual(['BROU', 'OCA']);
  });
});

describe('the discounts of my cards', () => {
  it('gives the exact number of a card that the offer names', () => {
    expect(mine([deal(), common], 'itau-platinum')).toEqual([[15, true]]);
  });

  it('says "up to" when only the bank is known', () => {
    expect(mine([deal(), common], 'itau')).toEqual([
      [25, false],
      [15, false],
    ]);
  });

  it('gives nothing of another bank, nor of another card of mine', () => {
    expect(mine([deal()], 'oca')).toEqual([]);
    expect(mine([deal()], 'itau-platinum')).toEqual([]);
    expect(mine([deal()])).toEqual([]);
  });

  it('never makes exact an offer that names no card, or not whether it is credit or debit', () => {
    const sentence = deal({ cards: [] });
    expect(mine([sentence], 'itau-platinum')).toEqual([[25, false]]);
    expect(mine([sentence], 'itau-debito')).toEqual([]);
    expect(mine([deal({ kind: 'unknown' })], 'itau-visa-infinite')).toEqual([[25, false]]);
  });

  it('keeps what is known of my card over the general sentence of its bank', () => {
    expect(mine([deal({ cards: [] }), common], 'itau-platinum')).toEqual([[15, true]]);
  });

  it('is exact for BBVA Platinum only when both brands get it', () => {
    const both = deal({ bank: 'bbva', cards: ['bbva-mc-platinum', 'bbva-visa-platinum'] });
    expect(mine([both], 'bbva-platinum')).toEqual([[25, true]]);
    expect(mine([deal({ bank: 'bbva', cards: ['bbva-visa-platinum'] })], 'bbva-platinum')).toEqual([[25, false]]);
  });

  it('is exact for a bank with one card', () => {
    expect(mine([deal({ bank: 'clubelpais', kind: 'debit', cards: ['clubelpais-socio'] })], 'clubelpais')).toEqual([[25, true]]);
    expect(mine([deal({ bank: 'prex', kind: 'debit', cards: [] })], 'prex')).toEqual([[25, false]]);
  });

  it('says it in one line, with the days', () => {
    const thursdays = deal({ days: [4] });
    expect(myLabel({ deals: [thursdays] }, new Set(['itau-visa-infinite']))).toBe('25\u00a0% con Itaú · jue');
    expect(myLabel({ deals: [thursdays] }, new Set(['itau']))).toBe('Hasta 25\u00a0% con Itaú · jue');
    expect(myLabel({ deals: [deal({ daysKnown: false })] }, new Set(['itau-visa-infinite']))).toBe('25\u00a0% con Itaú');
    expect(myLabel({ deals: [deal({ label: '2x1', pct: 50 })] }, new Set(['itau']))).toBe('2x1 con Itaú');
    expect(myLabel({ deals: [thursdays] }, new Set(['oca']))).toBeNull();
    expect(myLabel({ deals: [thursdays], ask: true }, new Set(['itau-visa-infinite']))).toBe('25\u00a0% con Itaú · preguntá si vale acá');
  });

  it("splits a place's offers between mine and the rest, losing none", () => {
    const offer = (cards: string[]): CardOffer => ({ pct: 20, label: '20\u00a0%', text: '', days: null, daysKnown: true, cap: null, until: null, kind: 'credit', cards });
    const banks = [
      { id: 'itau', bank: 'Itaú', offers: [offer(['itau-platinum']), offer(['itau-visa-infinite'])] },
      { id: 'oca', bank: 'OCA', offers: [offer(['oca-visa'])] },
    ];
    const { mine: own, others } = splitByCards(banks, new Set(['itau-platinum']));
    expect(own).toEqual([{ ...banks[0], offers: [banks[0].offers[0]] }]);
    expect(others).toEqual([{ ...banks[0], offers: [banks[0].offers[1]] }, banks[1]]);
  });

  it('reports a card of the source that the picker lacks', () => {
    const offer: CardOffer = { pct: 20, label: '20', text: '', days: null, daysKnown: true, cap: null, until: null, kind: 'credit', cards: ['oca-visa', 'oca-nueva'] };
    expect(
      unknownCards([
        { id: 'oca', bank: 'OCA', offers: [offer] },
        { id: 'heritage', bank: 'Heritage', offers: [] },
      ]),
    ).toEqual(['oca-nueva', 'heritage']);
  });
});
