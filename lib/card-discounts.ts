import { distanceMeters, nameFit, nameWords } from './contact-match';
import { count } from './format';

/**
 * Discounts for paying with a card at a place, as Cambio Uruguay publishes
 * them (https://cambio-uruguay.com/descuentos-con-tarjeta-uruguay): which bank,
 * how much, with which cards, on which days, up to how much and until when.
 * Pure, tested in tests/card-discounts.test.ts; lib/card-discounts-data.ts reads them.
 *
 * They are never taken off a price of this site: they usually hold when
 * paying at the place, and few sources say whether an app order counts.
 */

const CAMBIO_URUGUAY = 'https://cambio-uruguay.com';
/** The page with every card discount of the country. */
export const ALL_CARD_DISCOUNTS = `${CAMBIO_URUGUAY}/descuentos-con-tarjeta-uruguay`;
/** Where a place's page lists its discounts. */
export const CARD_DISCOUNTS_ID = 'tarjetas';

/** Every issuer the API knows; it answers nothing without a choice. */
const BANKS = ['itau', 'bbva', 'santander', 'scotiabank', 'brou', 'oca', 'clubelpais', 'mercadopago', 'prex', 'anda'];
/** The request for the discounts of every bank; `base` is CARD_DISCOUNTS_URL. */
export const discountsUrl = (base: string): string => `${base}?banks=${BANKS.join(',')}`;

type Kind = 'credit' | 'debit' | 'unknown';

/** What is read of Cambio Uruguay's answer (/api/bankos/discounts). */
export interface DiscountsAnswer {
  generatedAt: string | null;
  items: {
    locationId: string;
    brandId: string;
    brandName: string;
    categories: string[];
    lat: number;
    lng: number;
    /** Set when only its second source lists the branch: those have no page of their own. */
    source?: string;
    banks: {
      bankId: string;
      bankName: string;
      creditDescription: string | null;
      debitDescription: string | null;
      /** ISO days, 1 = Monday; null = every day, unless `daysUnconfirmed`. */
      availableDays: number[] | null;
      daysUnconfirmed?: boolean;
    }[];
  }[];
  brandFacts?: Record<string, { offers?: SourceOffer[] }>;
}

interface SourceOffer {
  bankId: string;
  kind: Kind;
  percentage: number | null;
  extra: string | null;
  days: number[] | null;
  daysConfirmed: boolean;
  endsAt: string | null;
  /** Only at these branches; absent = at all of them. */
  locationIds?: string[];
  /** Only somewhere the source names and nobody could locate. */
  scopeUnresolved?: boolean;
  cap?: string;
  cardLabel?: string;
}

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
}

export interface BankDiscounts {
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
}

export interface CardDiscounts {
  /** When Cambio Uruguay last read its sources. */
  readAt: string | null;
  places: DiscountPlace[];
}

/** What a list says of a place: the best of its discounts and whose cards give them. */
export interface CardSummary {
  /** "Hasta 25 %", "2x1". */
  best: string;
  banks: string[];
}

/** "Hasta 25 % con Santander". With several banks, "Hasta 30 % con tarjeta": the best one is not all of theirs. */
export const cardLabel = ({ best, banks }: CardSummary): string => `${best} con ${banks.length === 1 ? banks[0] : 'tarjeta'}`;

/** The kinds of business that can be a place of this site. */
const FOOD = new Set(['Restaurantes', 'Cafeterías', 'Heladerías', 'Mercados']);

const percentIn = (text: string): number | null => {
  const found = [...text.matchAll(/(\d{1,3})\s*%/g)].map((match) => Number(match[1])).filter((value) => value > 0 && value <= 100);
  return found.length > 0 ? Math.max(...found) : null;
};
const isTwoForOne = (text: string | null) => /\b2\s*x\s*1\b/i.test(text ?? '');

/** "Visa Infinite (crédito)"; the kind is left out when the cards already say it. */
function cardsText(cards: string | undefined, kind: Kind): string {
  const word = kind === 'credit' ? 'crédito' : kind === 'debit' ? 'débito' : '';
  if (!cards) return word && `tarjetas de ${word}`;
  return !word || cards.toLowerCase().includes(word) ? cards : `${cards} (${word})`;
}

function structured(offer: SourceOffer): CardOffer | null {
  const twoForOne = isTwoForOne(offer.extra);
  const label = offer.percentage ? `${offer.percentage}\u00a0%` : twoForOne ? '2x1' : null;
  if (!label) return null;
  return {
    pct: offer.percentage ?? 50,
    label: offer.percentage && twoForOne ? `${label} o 2x1` : label,
    text: cardsText(offer.cardLabel, offer.kind),
    days: offer.days,
    daysKnown: offer.daysConfirmed,
    cap: offer.cap ?? null,
    until: offer.endsAt?.slice(0, 10) ?? null,
  };
}

/** The same cards, number and conditions, published twice. */
const offerKey = ({ label, text, days, daysKnown, cap, until }: CardOffer) => JSON.stringify([label, text, days, daysKnown, cap, until]);

/** What the site needs of the answer: the food places, each with its discounts. */
export function readDiscounts(answer: DiscountsAnswer): CardDiscounts {
  const places = answer.items.flatMap((item): DiscountPlace[] => {
    if (!item.categories.some((category) => FOOD.has(category)) || !Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return [];
    const known = (answer.brandFacts?.[item.brandId]?.offers ?? []).filter(
      (offer) => !offer.scopeUnresolved && (!offer.locationIds || offer.locationIds.includes(item.locationId)),
    );
    const banks = item.banks.flatMap((bank): BankDiscounts[] => {
      const ofBank = known.filter((offer) => offer.bankId === bank.bankId);
      const kinds = new Set(ofBank.map((offer) => offer.kind));
      const offers = ofBank.flatMap((offer) => structured(offer) ?? []);
      // The bank's own sentence, for the kind of card the detailed list leaves out.
      for (const [kind, text] of [
        ['credit', bank.creditDescription],
        ['debit', bank.debitDescription],
      ] as const) {
        if (!text || kinds.has(kind) || kinds.has('unknown')) continue;
        offers.push({
          pct: percentIn(text) ?? (isTwoForOne(text) ? 50 : null),
          label: null,
          text: text.trim(),
          days: bank.availableDays,
          daysKnown: !bank.daysUnconfirmed,
          cap: null,
          until: null,
        });
      }
      const unique = [...new Map(offers.map((offer) => [offerKey(offer), offer])).values()].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
      return unique.length > 0 ? [{ bank: bank.bankName, offers: unique }] : [];
    });
    if (banks.length === 0) return [];
    return [{ name: item.brandName, lat: item.lat, lng: item.lng, page: item.source ? null : `${ALL_CARD_DISCOUNTS}/local/${encodeURIComponent(item.locationId)}`, banks }];
  });
  return { readAt: answer.generatedAt, places };
}

/** A place of this site, as the match needs it. */
export interface Spot {
  name: string | null;
  lat: number | null;
  lng: number | null;
  /** City slug: a brand named only after its city fits too many places. */
  city?: string | null;
}

/** The same business across the two maps: its points differ by this much in a shopping centre. */
const SAME_METERS = 150;
/** Where only the spot tells: "Café del Jardín" and "Restaurante Jardín" may be two places. */
const DOOR_METERS = 15;
/** Two entries of one brand this close are one branch, from two sources. */
const TWICE_METERS = 60;
const KINDS = [
  'restaurante',
  'restaurant',
  'bar',
  'cafe',
  'cafeteria',
  'parrilla',
  'parrillada',
  'pizzeria',
  'pizzas',
  'empanadas',
  'rotiseria',
  'panaderia',
  'heladeria',
  'sushi',
];

/**
 * How far apart a brand and a place may be and still be one, or 0 when their
 * names say they are not. A discount that does not exist is worse than none,
 * so a brand must open the place's name ("Freddo", "Freddo - Portones"): a
 * name inside another ("Rosa" in "La Panera Rosa") is never the same. Measured
 * on 2027-01-01 against 20,877 places; the wrong pairs it found are in the test.
 */
export function reachOf(brand: string, { name, city }: Pick<Spot, 'name' | 'city'>): number {
  const match = name ? nameFit(brand, name) : null;
  if (!match || match.fit === 'inside') return 0;
  const [brandWords, placeWords] = [nameWords(brand), nameWords(name!)];
  if (brandWords.join('') === placeWords.join('')) return SAME_METERS;
  // "Heladería Atlántida" is not "Atlántida Beer Company".
  const cityWords = new Set(nameWords((city ?? '').replaceAll('-', ' ')));
  if (match.words.every((word) => cityWords.has(word))) return 0;
  const kindsOf = (words: string[]) => words.filter((word) => KINDS.includes(word));
  const [brandKinds, placeKinds] = [kindsOf(brandWords), kindsOf(placeWords)];
  if (brandKinds.length > 0 && placeKinds.length > 0 && !brandKinds.some((kind) => placeKinds.includes(kind))) return DOOR_METERS;
  // The place's name is the shorter one: "Emporio Café" is not "Emporio de los Sándwiches".
  if (match.fit === 'prefix' && nameFit(brand, match.words.join(' '))?.fit !== 'same') return DOOR_METERS;
  return SAME_METERS;
}

/** Degrees of a cell, over 400 m: the cells around a point hold all within SAME_METERS. */
const CELL = 0.005;
const cellOf = (lat: number, lng: number) => [Math.floor(lat / CELL), Math.floor(lng / CELL)] as const;

/** The day in Uruguay, YYYY-MM-DD. */
export const todayInUruguay = (now = Date.now()) => new Date(now - 3 * 3_600_000).toISOString().slice(0, 10);

export interface DiscountFinder {
  readAt: string | null;
  size: number;
  /**
   * The discounts in force at a place. By one name only, the page's own: the
   * listing Google has on that spot may be the business the brand works in
   * ("Sushi Haus" in "Café Haus"), and its discounts are not the brand's.
   */
  at(spot: Spot): DiscountPlace | null;
  summary(spot: Spot): CardSummary | null;
}

/** An entry around a spot, and how far its name let it be (`reachOf`). */
interface Near {
  place: DiscountPlace;
  meters: number;
  reach: number;
}

/** The offers of a bank come best first. */
const bestOf = ({ offers }: BankDiscounts) => offers[0].pct ?? 0;
/** It gives the number, and with it the limit and the last day: the bank's bare sentence has neither. */
const isDetailed = ({ offers }: BankDiscounts) => offers.some((offer) => offer.label);

/**
 * The sources may list one branch twice, each with its banks: these are one
 * place, the best bank first, with the page of the nearest that has one. An entry that only the spot
 * tells ("Restaurante Jardín") says nothing once another has the place's name.
 */
function joined(near: Near[]): DiscountPlace | null {
  if (near.length === 0) return null;
  const surest = Math.max(...near.map(({ reach }) => reach));
  const [{ place: first }, ...others] = near.filter(({ reach }) => reach === surest).sort((a, b) => a.meters - b.meters);
  const same = [first, ...others.map(({ place }) => place).filter((place) => distanceMeters(first, place) <= TWICE_METERS)];
  const banks = new Map<string, BankDiscounts>();
  for (const bank of same.flatMap((place) => place.banks)) {
    const before = banks.get(bank.bank);
    if (!before || (!isDetailed(before) && isDetailed(bank))) banks.set(bank.bank, bank);
  }
  return { ...first, page: same.find((place) => place.page)?.page ?? null, banks: [...banks.values()].sort((a, b) => bestOf(b) - bestOf(a)) };
}

/** Looks discounts up by place. Answers are remembered: a list asks for the same place on each of its lines. */
export function discountFinder({ readAt, places }: CardDiscounts, today: () => string = todayInUruguay): DiscountFinder {
  const cells = new Map<string, DiscountPlace[]>();
  for (const place of places) {
    const key = cellOf(place.lat, place.lng).join();
    cells.set(key, [...(cells.get(key) ?? []), place]);
  }
  const matched = new Map<string, DiscountPlace | null>();
  const match = ({ name, lat, lng, city }: Spot): DiscountPlace | null => {
    if (!name || lat == null || lng == null) return null;
    const key = `${name}|${lat}|${lng}`;
    const before = matched.get(key);
    if (before !== undefined) return before;
    const [row, column] = cellOf(lat, lng);
    const near: Near[] = [];
    for (let i = row - 1; i <= row + 1; i++)
      for (let j = column - 1; j <= column + 1; j++)
        for (const place of cells.get(`${i},${j}`) ?? []) {
          const meters = distanceMeters({ lat, lng }, place);
          if (meters > SAME_METERS) continue;
          // Two businesses may share one point (a food court): without a reach they are never one.
          const reach = reachOf(place.name, { name, city });
          if (reach > 0 && meters <= reach) near.push({ place, meters, reach });
        }
    const found = joined(near);
    matched.set(key, found);
    return found;
  };
  const at = (spot: Spot): DiscountPlace | null => {
    const place = match(spot);
    if (!place) return null;
    const day = today();
    const banks = place.banks.flatMap(({ bank, offers }) => {
      const current = offers.filter((offer) => !offer.until || offer.until >= day);
      return current.length > 0 ? [{ bank, offers: current }] : [];
    });
    return banks.length > 0 ? { ...place, banks } : null;
  };
  return {
    readAt,
    size: places.length,
    at,
    summary(spot) {
      const place = at(spot);
      return place && summaryOf(place);
    },
  };
}

/** Null when no offer gives a number: "descuento" alone says too little for a list. */
export function summaryOf({ banks }: Pick<DiscountPlace, 'banks'>): CardSummary | null {
  const offers = banks.flatMap((bank) => bank.offers).filter((offer) => offer.pct != null);
  if (offers.length === 0) return null;
  const top = offers.reduce((a, b) => (b.pct! > a.pct! ? b : a));
  const twoForOne = top.label === '2x1' || (!top.label && percentIn(top.text) == null);
  const one = offers.length === 1 && top.label !== null;
  return { best: twoForOne ? '2x1' : `${one ? '' : 'Hasta '}${top.pct}\u00a0%`, banks: banks.map(({ bank }) => bank) };
}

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
