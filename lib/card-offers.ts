import { count } from './format';

/**
 * A card discount as pages show it: its shape and its words. Pure, tested in
 * tests/card-discounts.test.ts. Apart from lib/card-discounts.ts, which finds
 * the discounts of a place with long lists of names: the browser only needs these.
 */

const CAMBIO_URUGUAY = 'https://cambio-uruguay.com';
/** The page with every card discount of the country. */
export const ALL_CARD_DISCOUNTS = `${CAMBIO_URUGUAY}/descuentos-con-tarjeta-uruguay`;
/** Where a place's page lists its discounts. */
export const CARD_DISCOUNTS_ID = 'tarjetas';

export type CardType = 'credit' | 'debit' | 'unknown';

export interface CardOffer {
  /** Percent off; 50 for a "2x1", to rank it. Null when no number is given. */
  pct: number | null;
  /** "25 %", "2x1"; null when `text` says it all. */
  label: string | null;
  /** The cards it takes ("Visa Infinite, Mastercard Black"), or the bank's whole sentence when `label` is null. */
  text: string;
  /** ISO days, 1 = Monday; null = every day. */
  days: number[] | null;
  /** False when no source says which days. */
  daysKnown: boolean;
  cap: string | null;
  /** Last day, YYYY-MM-DD. */
  until: string | null;
  kind: CardType;
  /** Ids of the cards it takes (lib/my-cards.ts); empty when the source does not name them. */
  cards: string[];
}

export interface BankDiscounts {
  /** Id of the bank (lib/my-cards.ts). */
  id: string;
  bank: string;
  offers: CardOffer[];
}

/** One branch with discounts, as it is kept. */
export interface DiscountPlace {
  name: string;
  lat: number;
  lng: number;
  /** Its page on Cambio Uruguay, with the conditions; null when it has none. */
  page: string | null;
  banks: BankDiscounts[];
  /** The source names other addresses of this brand, not this one: ask there before counting on it. */
  otherBranches?: true;
}

/** One discount as lists need it, to work out in the browser which ones the visitor's cards get (lib/my-cards.ts). */
export interface CardDeal extends Pick<CardOffer, 'kind' | 'cards' | 'daysKnown' | 'days' | 'cap'> {
  /** Id of the bank. */
  bank: string;
  pct: number;
  /** "25 %", "2x1". */
  label: string;
}

/** What a list says of a place: the best of its discounts, whose cards give them, and each one of them. */
export interface CardSummary {
  /** "Hasta 25 %", "2x1". */
  best: string;
  banks: string[];
  deals: CardDeal[];
  /** Known for the brand's other branches: ask at this one. */
  ask?: true;
}

/** Said of a discount that the source gives for other branches of the chain. */
export const ASK_HERE = 'preguntá si vale acá';

/** "Hasta 25 % con Santander". With several banks, "Hasta 30 % con tarjeta": the best one is not all of theirs. */
export const cardLabel = ({ best, banks, ask }: Pick<CardSummary, 'best' | 'banks' | 'ask'>): string =>
  `${best} con ${banks.length === 1 ? banks[0] : 'tarjeta'}${ask ? ` · ${ASK_HERE}` : ''}`;

/** "Itaú", "Itaú y OCA", "Itaú, OCA y 2 más". */
export function bankList(banks: readonly string[]): string {
  if (banks.length <= 2) return banks.join(' y ');
  return banks.length === 3 ? `${banks[0]}, ${banks[1]} y ${banks[2]}` : `${banks[0]}, ${banks[1]} y ${count(banks.length - 2)} más`;
}

const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'];

/** "todos los días", "de lunes a jueves", "viernes y domingos". */
export function daysText(days: number[] | null): string {
  const sorted = [...new Set(days ?? [])].filter((day) => day >= 1 && day <= 7).sort((a, b) => a - b);
  if (sorted.length === 0 || sorted.length === 7) return 'todos los días';
  const names = sorted.map((day) => DAYS[day - 1]);
  if (sorted.length > 2 && sorted.at(-1)! - sorted[0] === sorted.length - 1) return `de ${names[0]} a ${names.at(-1)}`;
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

const SHORT_DAYS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

/** "jue", "lun a jue", "vie y dom"; null when it holds every day. */
export function shortDays(days: number[] | null): string | null {
  const text = daysText(days);
  return text === 'todos los días' ? null : DAYS.reduce((short, day, index) => short.replace(day, SHORT_DAYS[index]), text).replace(/^de /, '');
}

/** A bank's sentence that already says its days: "Los viernes 20% con OCA". */
const SAYS_DAYS = /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?|d[ií]as)\b/i;

/** When and how much, in one line: "De lunes a jueves · Tope de $2.000 por mes · Hasta el 30/6/2027". */
export function conditionsText({ label, text, days, daysKnown, cap, until }: CardOffer): string {
  const when = !label && SAYS_DAYS.test(text) ? '' : daysKnown ? daysText(days) : 'preguntá qué días';
  const [year, month, day] = (until ?? '').split('-').map(Number);
  return [when.charAt(0).toUpperCase() + when.slice(1), cap, until ? `Hasta el ${day}/${month}/${year}` : null].filter(Boolean).join(' · ');
}

/** The offers of a bank under each set of conditions, so what three cards share is said once. */
export function byConditions(offers: readonly CardOffer[]): { conditions: string; offers: CardOffer[] }[] {
  const groups = new Map<string, CardOffer[]>();
  for (const offer of offers) {
    const conditions = conditionsText(offer);
    groups.set(conditions, [...(groups.get(conditions) ?? []), offer]);
  }
  return [...groups].map(([conditions, grouped]) => ({ conditions, offers: grouped }));
}
