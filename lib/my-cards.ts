import { ASK_HERE, shortDays, type BankDiscounts, type CardDeal, type CardSummary, type CardType } from './card-offers';
import { dropItem, hasItem, parseItems, parsePending, putItem, storedText, storedTime, type SavedBook, type SavedItem } from './saved-list';

/**
 * "Mis tarjetas": the cards a visitor says they have, to see what each place
 * takes off with them. One tap on a bank is enough ("any card of Itaú": its
 * discounts say "Hasta"); naming the card gives the exact number. Pure, tested
 * in tests/my-cards.test.ts. Which cards somebody has stays in their browser
 * and their account: never in a URL nor in an analytics event.
 */

export interface BankCard {
  id: string;
  name: string;
  kind: Exclude<CardType, 'unknown'>;
  /** The card's ids in the source; none = no discount there names it, so it only gets those that name no card. */
  source: readonly string[];
}

export interface CardBank {
  id: string;
  name: string;
  /** Empty when the bank has one card: the bank says it all. */
  cards: readonly BankCard[];
}

const credit = (id: string, name: string, source: readonly string[] = [id]): BankCard => ({ id, name, kind: 'credit', source });
const debit = (id: string, name: string, source: readonly string[] = [id]): BankCard => ({ id, name, kind: 'debit', source });

/** The cards as Cambio Uruguay's source tells them apart (`products` of its answer, 2027-01-01), by how many food places each bank has. */
export const CARD_BANKS: readonly CardBank[] = [
  {
    id: 'brou',
    name: 'BROU',
    cards: [
      credit('brou-visa-oro', 'Visa Internacional u Oro'),
      credit('brou-visa-platinum', 'Visa Platinum'),
      credit('brou-visa-infinite', 'Visa Infinite'),
      credit('brou-recompensa-oro', 'Recompensa Internacional u Oro'),
      credit('brou-recompensa-platinum', 'Recompensa Platinum'),
      credit('brou-recompensa-black', 'Recompensa Black'),
      debit('brou-visa-debito', 'Visa'),
      debit('brou-recompensa-debito', 'Recompensa'),
      debit('brou-mastercard-debito', 'Mastercard'),
      debit('brou-alfabrou', 'Prepaga AlfaBROU'),
      debit('brou-mi-brou', 'MI BROU Joven'),
    ],
  },
  {
    id: 'itau',
    name: 'Itaú',
    cards: [
      credit('itau-credito', 'Internacional u Oro'),
      credit('itau-platinum', 'Platinum'),
      credit('itau-visa-infinite', 'Visa Infinite'),
      credit('itau-master-black', 'Mastercard Black'),
      debit('itau-debito', 'Común', []),
      debit('itau-volar-debito', 'Volar'),
      debit('itau-pb-debito', 'Personal Bank'),
    ],
  },
  {
    id: 'scotiabank',
    name: 'Scotiabank',
    cards: [
      credit('scotia-clasica', 'Clásica'),
      credit('scotia-platinum', 'Gold, Platinum o Infinite'),
      credit('scotia-amex-platinum', 'AMEX Platinum'),
      credit('scotia-amex-metal', 'The Platinum Card Metal'),
      debit('scotia-debito', 'Común'),
      debit('scotia-debito-premium', 'Premium'),
    ],
  },
  {
    id: 'santander',
    name: 'Santander',
    cards: [
      credit('santander-credito', 'Internacional'),
      credit('santander-platinum', 'Platinum'),
      credit('santander-select', 'Select'),
      credit('santander-private', 'Private Banking'),
      credit('santander-infinite', 'Infinite o Black'),
      debit('santander-debito', 'Común'),
      debit('santander-debito-select', 'Select'),
    ],
  },
  {
    id: 'bbva',
    name: 'BBVA',
    cards: [
      credit('bbva-oro', 'Internacional u Oro'),
      // The source splits it by brand; whoever has one should not need to know.
      credit('bbva-platinum', 'Platinum', ['bbva-mc-platinum', 'bbva-visa-platinum']),
      credit('bbva-black', 'Black o Infinite'),
      credit('bbva-nacional', 'Nacional'),
      credit('bbva-penarol', 'Peñarol'),
      credit('bbva-sodimac', 'Sodimac'),
      credit('bbva-viajes', 'Consolid o Abtour'),
      credit('bbva-comunidad', 'Comunidad Plus'),
      debit('bbva-debito', 'Común'),
    ],
  },
  { id: 'oca', name: 'OCA', cards: [credit('oca-visa', 'Visa'), credit('oca-mastercard', 'Mastercard'), debit('oca-blue', 'Blue')] },
  { id: 'mercadopago', name: 'Mercado Pago', cards: [] },
  { id: 'clubelpais', name: 'Club El País', cards: [] },
  { id: 'anda', name: 'ANDA', cards: [credit('anda-credito', 'Común'), credit('anda-deanda', 'Prepaga DEANDA')] },
  { id: 'prex', name: 'Prex', cards: [] },
];

const bankById = new Map(CARD_BANKS.map((bank) => [bank.id, bank]));
/** The bank of every id that can be saved: a whole bank's or one card's. */
const bankOfId = new Map(CARD_BANKS.flatMap((bank) => [[bank.id, bank] as const, ...bank.cards.map((card) => [card.id, bank] as const)]));
/** Ids the source uses for the only card of a bank. */
const ONLY_CARDS = new Set(['mercadopago-cuenta', 'clubelpais-socio']);
const sourceIds = new Set([...CARD_BANKS.flatMap(({ cards }) => cards.flatMap(({ source }) => source)), ...ONLY_CARDS]);

/** firestore.rules enforces the same number: more than every id there is. */
export const MAX_CARDS = 60;

/** A bank (`itau`: any of its cards) or one card (`itau-platinum`). */
export type MyCard = SavedItem;
export type CardBook = SavedBook<MyCard>;

function toCard(value: unknown): MyCard | null {
  const raw = (value ?? {}) as Record<string, unknown>;
  const id = storedText(raw.id, 40);
  return id && bankOfId.has(id) ? { id, savedAt: storedTime(raw.savedAt) } : null;
}

export function parseCardBook(value: unknown): CardBook {
  const raw = (value ?? {}) as Record<string, unknown>;
  return { items: parseItems(raw.items, toCard, MAX_CARDS), pending: parsePending(raw.pending) };
}

export const hasBank = (book: CardBook, bank: CardBank): boolean => book.items.some(({ id }) => bankOfId.get(id) === bank);

/** One tap on a bank: any of its cards, or none of them. */
export function tapBank(book: CardBook, bank: CardBank, now: number): CardBook {
  if (!hasBank(book, bank)) return putItem(book, { id: bank.id, savedAt: now }, MAX_CARDS);
  return [bank.id, ...bank.cards.map(({ id }) => id)].reduce((left, id) => dropItem(left, id), book);
}

/** One tap on a card of a bank. With the last one taken back, the bank stays: they still have one of its cards. */
export function tapCard(book: CardBook, bank: CardBank, card: BankCard, now: number): CardBook {
  if (!hasItem(book, card.id)) return dropItem(putItem(book, { id: card.id, savedAt: now }, MAX_CARDS), bank.id);
  const left = dropItem(book, card.id);
  return hasBank(left, bank) ? left : putItem(left, { id: bank.id, savedAt: now }, MAX_CARDS);
}

/** The banks chosen, in the order of the picker. */
export const chosenBanks = (ids: ReadonlySet<string>): CardBank[] => CARD_BANKS.filter((bank) => ids.has(bank.id) || bank.cards.some(({ id }) => ids.has(id)));

/** What /buscar reads to list the places of these cards (components/cards/cards-store.ts writes it): the ids, in one order. */
export const CARDS_COOKIE = 'antojo-tarjetas';
export const cardsCookie = (ids: Iterable<string>): string => [...ids].sort((a, b) => (a < b ? -1 : 1)).join('.');
export const readCardsCookie = (value: string | undefined): ReadonlySet<string> =>
  new Set(
    (value ?? '')
      .slice(0, 2000)
      .split('.')
      .filter((id) => bankOfId.has(id)),
  );

/** A discount the visitor's cards get. */
export interface MyDeal extends CardDeal {
  bankName: string;
  /** The number is theirs for sure; otherwise it is the most they can get. */
  sure: boolean;
}

/** Whether an offer reaches the cards chosen of its bank: `null` = no. */
function reaches({ kind, cards }: Pick<CardDeal, 'kind' | 'cards'>, bank: CardBank, ids: ReadonlySet<string>): { sure: boolean } | null {
  // A bank of one card: the offer is that card's when it names it.
  if (bank.cards.length === 0) return ids.has(bank.id) ? { sure: cards.length > 0 } : null;
  const chosen = bank.cards.filter(({ id }) => ids.has(id));
  if (chosen.length === 0) return ids.has(bank.id) ? { sure: false } : null;
  if (cards.length === 0) return chosen.some((card) => kind === 'unknown' || card.kind === kind) ? { sure: false } : null;
  const named = chosen.filter((card) => card.source.some((id) => cards.includes(id)));
  // Not known whether it is for paying with credit or debit: never an exact number.
  return named.length > 0 ? { sure: kind !== 'unknown' && named.some((card) => card.source.every((id) => cards.includes(id))) } : null;
}

/** The discounts of a place that these cards get, best first. What is known for one's own card comes before the bank's general sentence. */
export function myDeals(deals: readonly CardDeal[], ids: ReadonlySet<string>): MyDeal[] {
  const mine = deals.flatMap((deal): MyDeal[] => {
    const bank = bankById.get(deal.bank);
    const reach = bank && reaches(deal, bank, ids);
    return bank && reach ? [{ ...deal, bankName: bank.name, sure: reach.sure }] : [];
  });
  const known = new Set(mine.filter(({ sure }) => sure).map(({ bank }) => bank));
  return mine.filter(({ sure, bank }) => sure || !known.has(bank)).sort((a, b) => b.pct - a.pct || Number(b.sure) - Number(a.sure));
}

/** "25 %", "Hasta 30 %", "2x1". */
export const dealNumber = ({ label, sure }: MyDeal): string => (sure || label === '2x1' ? label : `Hasta ${label}`);

/** "25 % con Itaú · jue": the best one, for a list. Null when these cards get nothing there. */
export function myLabel({ deals, ask }: Pick<CardSummary, 'deals' | 'ask'>, ids: ReadonlySet<string>): string | null {
  const [best] = myDeals(deals, ids);
  if (!best) return null;
  const when = ask ? ASK_HERE : best.daysKnown ? shortDays(best.days) : null;
  return `${dealNumber(best)} con ${best.bankName}${when ? ` · ${when}` : ''}`;
}

/** The offers of a place's banks that these cards get, and the rest, each under its bank. */
export function splitByCards(banks: readonly BankDiscounts[], ids: ReadonlySet<string>): { mine: BankDiscounts[]; others: BankDiscounts[] } {
  const part = (want: boolean) =>
    banks.flatMap((discounts) => {
      const bank = bankById.get(discounts.id);
      const offers = discounts.offers.filter((offer) => Boolean(bank && reaches(offer, bank, ids)) === want);
      return offers.length > 0 ? [{ ...discounts, offers }] : [];
    });
  return { mine: part(true), others: part(false) };
}

/** Cards and banks of the source that the picker does not know. */
export function unknownCards(banks: readonly BankDiscounts[]): string[] {
  const found = new Set<string>();
  for (const { id, offers } of banks) {
    if (!bankById.has(id)) found.add(id);
    for (const { cards } of offers) for (const card of cards) if (!sourceIds.has(card)) found.add(card);
  }
  return [...found];
}
