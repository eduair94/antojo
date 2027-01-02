import { shortDays, type CardDeal } from './card-offers';
import { price as pesos } from './format';
import { myDeals, type MyDeal } from './my-cards';
import { lowestPrice } from './own-price';

/**
 * What a line costs paying with the visitor's own cards (owner, 2027-01-01:
 * it is shown in the search and its orders count it). Pure, tested in
 * tests/card-price.test.ts.
 *
 * An order only counts what is theirs for sure today: the source names their
 * card, and today is one of its days. The rest is said and moves nothing: a
 * bank chosen without its card ("Desde"), another day ("los jueves"), a 2x1,
 * which is not half the price of one.
 */

/** A line's prices, as lib/own-price.ts reads them, and the app's price before its own discount. */
export interface PriceLine {
  price: number;
  ownPrice?: number | null;
  originalPrice?: number | null;
}

export interface CardPrice {
  price: number;
  deal: MyDeal;
  /** Theirs for sure, and today: orders and price filters count it. */
  counts: boolean;
}

/** ISO day of the week in Uruguay (UTC-3, no summer time), 1 = Monday. */
export const weekdayInUruguay = (now = Date.now()): number => new Date(now - 3 * 3_600_000).getUTCDay() || 7;

/** "Tope de $2.000 por mes", "Tope de compra $10.000", "UYU 2.000 por mes en crédito…": the first amount in pesos. */
function pesosIn(cap: string | null): number | null {
  const found = /(?:\$|UYU)\s*(\d{1,3}(?:\.\d{3})+|\d+)/.exec((cap ?? '').replace(/U\$S|US\$/g, 'USD'));
  return found ? Number(found[1].replaceAll('.', '')) : null;
}

/** What a deal takes off an amount, within its limit. */
export function cardSaving(amount: number, { pct, cap }: Pick<CardDeal, 'pct' | 'cap'>): number {
  const limit = pesosIn(cap);
  // A limit "de compra" is on what is paid; the others are on what comes back.
  const onPurchase = /tope de compra/i.test(cap ?? '');
  const counted = onPurchase && limit != null ? Math.min(amount, limit) : amount;
  const saved = (counted * pct) / 100;
  return !onPurchase && limit != null ? Math.min(saved, limit) : saved;
}

/** The price a card's discount is taken off: the place's own when it is known, else the app's list price, since promotions rarely add up. */
const basePrice = ({ price, ownPrice, originalPrice }: PriceLine): number => ownPrice ?? Math.max(originalPrice ?? 0, price);

/**
 * The best price of a line with these cards, or null when none of them makes
 * it cheaper than it already is. One that counts comes before a lower one that does not.
 */
export function cardPrice(line: PriceLine, deals: readonly CardDeal[] | undefined, ids: ReadonlySet<string>, weekday = weekdayInUruguay()): CardPrice | null {
  if (!deals || ids.size === 0) return null;
  const [base, now] = [basePrice(line), lowestPrice(line)];
  let best: CardPrice | null = null;
  for (const deal of myDeals(deals, ids)) {
    if (deal.label === '2x1') continue;
    const price = Math.round(base - cardSaving(base, deal));
    if (price <= 0 || price >= now) continue;
    const counts = deal.sure && deal.daysKnown && (deal.days == null || deal.days.includes(weekday));
    if (!best || (counts === best.counts ? price < best.price : counts)) best = { price, deal, counts };
  }
  return best;
}

/** What the visitor pays for a line today at its cheapest: the app, the place's own menu, or their card. */
export const payPrice = (line: PriceLine, card: CardPrice | null | undefined): number => (card?.counts ? card.price : lowestPrice(line));

/** "con Itaú · 25 %", under a price that counts it; "hoy" when it does not hold every day. */
export const cardPriceSource = ({ deal }: CardPrice): string => `con ${deal.bankName} · ${deal.label}${shortDays(deal.days) ? ' hoy' : ''}`;

/** "$375 con Itaú · jue", "Desde $375 con Itaú": what a card would make it, beside a price that does not count it. */
export function cardPriceNote({ price, deal }: CardPrice): string {
  const when = deal.daysKnown ? shortDays(deal.days) : 'preguntá qué días';
  return `${deal.sure ? '' : 'Desde '}${pesos(price)} con ${deal.bankName}${when ? ` · ${when}` : ''}`;
}

/** The most any of these cards takes off somewhere today, percent: how far past a price limit a line may still fit in it. */
export function bestPct(deals: readonly CardDeal[], ids: ReadonlySet<string>, weekday = weekdayInUruguay()): number {
  return Math.max(
    0,
    ...myDeals(deals, ids)
      .filter((deal) => deal.label !== '2x1' && deal.sure && deal.daysKnown && (deal.days == null || deal.days.includes(weekday)))
      .map(({ pct }) => pct),
  );
}
