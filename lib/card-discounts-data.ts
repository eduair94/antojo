import 'server-only';
import { sharedAnswerStore } from './answer-store';
import { discountFinder, readDiscounts, type CardDiscounts, type DiscountFinder, type DiscountsAnswer } from './card-discounts';
import { USER_AGENT } from './site';
import { within } from './within';

/**
 * The card discounts of food places, from Cambio Uruguay's API (the same
 * author's site, which gathers them every two hours). One request brings the
 * country: 430 KB compressed, 1.4 s from box13 (2027-01-01), so each process
 * reads it once, keeps it and reads it again every three hours. Pages look a
 * place up in memory and never wait for it, except the first ones after a
 * start, and those FIRST_READ_MS at most.
 *
 * The last good answer is also kept on disk (lib/answer-store.ts), so a deploy
 * or an outage there does not empty the section; past seven days it is
 * dropped. Off without CARD_DISCOUNTS_URL (CI, tests): then no place has any.
 */

/** Every issuer the API knows; it answers nothing without a choice. */
const BANKS = ['itau', 'bbva', 'santander', 'scotiabank', 'brou', 'oca', 'clubelpais', 'mercadopago', 'prex', 'anda'];
const FRESH_MS = 3 * 3_600_000;
const RETRY_MS = 10 * 60_000;
const MAX_AGE_MS = 7 * 24 * 3_600_000;
const FIRST_READ_MS = 2500;
const TIMEOUT_MS = 20_000;
/** It had 1,884 food places on 2027-01-01: far fewer is half an answer, and the one before is better. */
const MIN_PLACES = 500;
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';

const NONE: DiscountFinder = discountFinder({ readAt: null, places: [] });

let kept: { finder: DiscountFinder; at: number } | null = null;
let triedAt = 0;
let reading: Promise<DiscountFinder> | null = null;

async function ask(url: string): Promise<CardDiscounts> {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`answered ${response.status}`);
  const discounts = readDiscounts((await response.json()) as DiscountsAnswer);
  if (discounts.places.length < MIN_PLACES) throw new Error(`only ${discounts.places.length} places`);
  return discounts;
}

async function read(url: string): Promise<DiscountFinder> {
  const store = sharedAnswerStore();
  const stored = kept ? null : await store?.recall<CardDiscounts>(url);
  // After a deploy the copy on disk serves at once, with its own age.
  if (stored) kept = { finder: discountFinder(stored.body), at: Date.now() - stored.ageMs };
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.finder;
  triedAt = Date.now();
  try {
    const discounts = await ask(url);
    kept = { finder: discountFinder(discounts), at: Date.now() };
    console.info(`[card-discounts] ${discounts.places.length} food places read in ${Date.now() - triedAt} ms`);
    void store?.keep(url, discounts, { always: true });
  } catch (error) {
    console.warn('[card-discounts]', error instanceof Error ? error.message : error);
  }
  return current();
}

/** What is kept, unless it is too old to be true. */
const current = () => (kept && Date.now() - kept.at < MAX_AGE_MS ? kept.finder : NONE);

/** Discounts by place. Never throws: an empty finder means "none known this time". */
export async function cardDiscounts(): Promise<DiscountFinder> {
  const base = process.env.CARD_DISCOUNTS_URL?.trim();
  if (!base) return NONE;
  const now = Date.now();
  if ((!kept || now - kept.at >= FRESH_MS) && (reading || now - triedAt >= RETRY_MS)) {
    reading ??= read(`${base}?banks=${BANKS.join(',')}`).finally(() => {
      reading = null;
    });
    if (!kept) return BUILDING ? reading : within(FIRST_READ_MS, reading, NONE);
  }
  return current();
}
