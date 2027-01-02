import { distanceMeters, nameWords } from './contact-match';
import { brandEverywhere, BRAND_POINTS, everywhereKey, reachOf, SAME_METERS } from './discount-match';
import { ALL_CARD_DISCOUNTS, type BankDiscounts, type CardDeal, type CardOffer, type CardSummary, type CardType, type DiscountPlace } from './card-offers';
import { CARD_BANKS } from './my-cards';

/**
 * Discounts for paying with a card at a place, as Cambio Uruguay publishes
 * them (https://cambio-uruguay.com/descuentos-con-tarjeta-uruguay): which bank,
 * how much, with which cards, on which days, up to how much and until when.
 * Pure, tested in tests/card-discounts.test.ts; lib/card-discounts-data.ts reads them.
 *
 * They usually hold when paying at the place, and few sources say whether an
 * app order counts. Nobody's price changes for them, except for who says which
 * cards they have (lib/my-cards.ts, lib/card-price.ts).
 */

/** The request for the discounts of every bank, since it answers nothing without a choice; `base` is CARD_DISCOUNTS_URL. */
export const discountsUrl = (base: string): string => `${base}?banks=${CARD_BANKS.map(({ id }) => id).join(',')}`;

interface SourceItem {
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
}

/** What is read of Cambio Uruguay's answer (/api/bankos/discounts). */
export interface DiscountsAnswer {
  generatedAt: string | null;
  items: SourceItem[];
  /** Brands it knows no address of. */
  brandOnly?: SourceItem[];
  brandFacts?: Record<string, { offers?: SourceOffer[] }>;
}

interface SourceOffer {
  bankId: string;
  kind: CardType;
  /** The cards it names (ids of lib/my-cards.ts); none = it does not say which. */
  productIds?: string[];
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

export interface CardDiscounts {
  /** When Cambio Uruguay last read its sources. */
  readAt: string | null;
  places: DiscountPlace[];
  /** The discounts of a brand at any branch of its own, by `everywhereKey`. */
  brands: Record<string, DiscountPlace>;
}

/** The kinds of business that can be a place of this site. */
const FOOD = new Set(['Restaurantes', 'Cafeterías', 'Heladerías', 'Mercados']);

const percentIn = (text: string): number | null => {
  const found = [...text.matchAll(/(\d{1,3})\s*%/g)].map((match) => Number(match[1])).filter((value) => value > 0 && value <= 100);
  return found.length > 0 ? Math.max(...found) : null;
};
const isTwoForOne = (text: string | null) => /\b2\s*x\s*1\b/i.test(text ?? '');

/** "Visa Infinite (crédito)"; the kind is left out when the cards already say it. */
function cardsText(cards: string | undefined, kind: CardType): string {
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
    kind: offer.kind,
    cards: offer.productIds ?? [],
  };
}

/** The same cards, number and conditions, published twice. */
const offerKey = ({ label, text, days, daysKnown, cap, until }: CardOffer) => JSON.stringify([label, text, days, daysKnown, cap, until]);

/** What the site needs of the answer: the food places, each with its discounts. */
export function readDiscounts(answer: DiscountsAnswer): CardDiscounts {
  const placed = (answer.brandOnly ?? []).flatMap((item) => {
    const point = BRAND_POINTS.get(nameWords(item.brandName).join(' '));
    return point ? [{ ...item, ...point }] : [];
  });
  const brands: CardDiscounts['brands'] = {};
  const places = [...answer.items, ...placed].flatMap((item): DiscountPlace[] => {
    if (!item.categories.some((category) => FOOD.has(category)) || !Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return [];
    const ofBrand = answer.brandFacts?.[item.brandId]?.offers ?? [];
    const known = ofBrand.filter((offer) => !offer.scopeUnresolved && (!offer.locationIds || offer.locationIds.includes(item.locationId)));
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
          kind,
          cards: [],
        });
      }
      const unique = [...new Map(offers.map((offer) => [offerKey(offer), offer])).values()].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
      return unique.length > 0 ? [{ id: bank.bankId, bank: bank.bankName, offers: unique }] : [];
    });
    if (banks.length === 0) return [];
    const place = { name: item.brandName, lat: item.lat, lng: item.lng, page: item.source ? null : `${ALL_CARD_DISCOUNTS}/local/${encodeURIComponent(item.locationId)}`, banks };
    const key = everywhereKey(item.brandName);
    // An offer for some addresses only says nothing of the others.
    if (key && !ofBrand.some((offer) => offer.locationIds || offer.scopeUnresolved)) brands[key] ??= { ...place, page: null, otherBranches: true };
    return [place];
  });
  return { readAt: answer.generatedAt, places, brands };
}

/** A place of this site, as the match needs it. */
export interface Spot {
  name: string | null;
  lat: number | null;
  lng: number | null;
  /** City slug: a brand named only after its city fits too many places. */
  city?: string | null;
}

/** Two entries of one brand this close are one branch, from two sources. */
const TWICE_METERS = 60;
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
  /** Every distinct discount in force somewhere, to know the most some cards can take off (`bestPct`). */
  deals(): readonly CardDeal[];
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
export function discountFinder({ readAt, places, brands }: CardDiscounts, today: () => string = todayInUruguay): DiscountFinder {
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
    const brand = near.length === 0 ? brandEverywhere({ name, city }) : null;
    const found = brand ? (brands[brand] ?? null) : joined(near);
    matched.set(key, found);
    return found;
  };
  const at = (spot: Spot): DiscountPlace | null => {
    const place = match(spot);
    if (!place) return null;
    const day = today();
    const banks = place.banks.flatMap(({ offers, ...bank }) => {
      const current = offers.filter((offer) => !offer.until || offer.until >= day);
      return current.length > 0 ? [{ ...bank, offers: current }] : [];
    });
    return banks.length > 0 ? { ...place, banks } : null;
  };
  // One object per place and day: a page sends it once to the browser, however many lines the place has there.
  const summaries = new Map<DiscountPlace, { day: string; summary: CardSummary | null }>();
  let all: { day: string; deals: CardDeal[] } | null = null;
  return {
    readAt,
    size: places.length,
    at,
    deals() {
      const day = today();
      if (all?.day !== day) {
        const banks = [...places, ...Object.values(brands)].flatMap((place) =>
          place.banks.map((bank) => ({ ...bank, offers: bank.offers.filter(({ until }) => !until || until >= day) })),
        );
        all = { day, deals: dealsOf(banks) };
      }
      return all.deals;
    },
    summary(spot) {
      const found = match(spot);
      if (!found) return null;
      const day = today();
      const before = summaries.get(found);
      if (before?.day === day) return before.summary;
      const place = at(spot);
      const summary = place && summaryOf(place);
      summaries.set(found, { day, summary });
      return summary;
    },
  };
}

/** The discounts with a number, best first. Those that differ only in the cards they take are one. */
export function dealsOf(banks: readonly BankDiscounts[]): CardDeal[] {
  const deals = new Map<string, CardDeal>();
  for (const { id: bank, offers } of banks)
    for (const { pct, label, text, kind, cards, daysKnown, days, cap } of offers) {
      if (pct == null) continue;
      const deal = { bank, pct, label: label ?? (percentIn(text) == null ? '2x1' : `${pct}\u00a0%`), kind, daysKnown, days, cap };
      // Cards somebody named and cards nobody did are never one list.
      const key = JSON.stringify([deal, cards.length > 0]);
      const before = deals.get(key);
      deals.set(key, { ...deal, cards: [...new Set([...(before?.cards ?? []), ...cards])] });
    }
  return [...deals.values()].sort((a, b) => b.pct - a.pct);
}

/** Null when no offer gives a number: "descuento" alone says too little for a list. */
export function summaryOf({ banks, otherBranches }: Pick<DiscountPlace, 'banks' | 'otherBranches'>): CardSummary | null {
  const offers = banks.flatMap((bank) => bank.offers).filter((offer) => offer.pct != null);
  if (offers.length === 0) return null;
  const top = offers.reduce((a, b) => (b.pct! > a.pct! ? b : a));
  const twoForOne = top.label === '2x1' || (!top.label && percentIn(top.text) == null);
  const one = offers.length === 1 && top.label !== null;
  return {
    best: twoForOne ? '2x1' : `${one ? '' : 'Hasta '}${top.pct}\u00a0%`,
    banks: banks.map(({ bank }) => bank),
    deals: dealsOf(banks),
    ...(otherBranches ? { ask: true as const } : {}),
  };
}
