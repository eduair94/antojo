import 'server-only';
import { sharedAnswerStore } from './answer-store';
import { discountFinder, readDiscounts, type CardDiscounts, type DiscountFinder, type DiscountsAnswer } from './card-discounts';
import { CARD_BANKS, unknownCards } from './my-cards';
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
const BANKS = CARD_BANKS.map(({ id }) => id);
const FRESH_MS = 3 * 3_600_000;
const RETRY_MS = 10 * 60_000;
const MAX_AGE_MS = 7 * 24 * 3_600_000;
const FIRST_READ_MS = 2500;
const TIMEOUT_MS = 20_000;
/** It had 1,884 food places on 2027-01-01: far fewer is half an answer. */
const MIN_PLACES = 500;
/** Without its second source, BROU, Itaú or Scotiabank it keeps 72 to 83 % of the places: then the answer before is better. */
const WHOLE_SHARE = 0.85;
/** Part of the name on disk: raise it when CardDiscounts changes its shape. */
const SHAPE = 3;
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';

const NONE: DiscountFinder = discountFinder({ readAt: null, places: [], brands: {} });

let kept: { finder: DiscountFinder; at: number } | null = null;
let triedAt = 0;
let restoring: Promise<void> | null = null;
let reading: Promise<void> | null = null;

/** What is kept, unless it is too old to be true. */
const current = () => (kept && Date.now() - kept.at < MAX_AGE_MS ? kept.finder : NONE);
const warn = (error: unknown) => console.warn('[card-discounts]', error instanceof Error ? error.message : error);

/** After a deploy the copy on disk serves at once, with its own age. */
async function restore(request: string): Promise<void> {
  try {
    const stored = await sharedAnswerStore()?.recall<CardDiscounts>(request);
    if (stored) kept = { finder: discountFinder(stored.body), at: Date.now() - stored.ageMs };
  } catch (error) {
    warn(error);
  }
}

async function read(url: string, request: string): Promise<void> {
  triedAt = Date.now();
  try {
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    const discounts = readDiscounts((await response.json()) as DiscountsAnswer);
    const size = discounts.places.length;
    if (size < Math.max(MIN_PLACES, current().size * WHOLE_SHARE)) throw new Error(`only ${size} places`);
    kept = { finder: discountFinder(discounts), at: Date.now() };
    console.info(`[card-discounts] ${size} food places read in ${Date.now() - triedAt} ms`);
    // A card the picker does not offer: whoever has it only gets "Hasta", so add it to lib/my-cards.ts.
    const unknown = unknownCards(discounts.places.flatMap(({ banks }) => banks));
    if (unknown.length > 0) console.warn(`[card-discounts] cards missing in the picker: ${unknown.join(', ')}`);
    void sharedAnswerStore()?.keep(request, discounts, { always: true });
  } catch (error) {
    warn(error);
  }
}

/** Discounts by place. Never throws: an empty finder means "none known this time". */
export async function cardDiscounts(): Promise<DiscountFinder> {
  const base = process.env.CARD_DISCOUNTS_URL?.trim();
  if (!base) return NONE;
  const url = `${base}?banks=${BANKS.join(',')}`;
  const request = `${url}#${SHAPE}`;
  await (restoring ??= restore(request));
  const now = Date.now();
  if (!reading && (!kept || now - kept.at >= FRESH_MS) && now - triedAt >= RETRY_MS) {
    reading = read(url, request).finally(() => {
      reading = null;
    });
  }
  // What is kept serves while the new one is read; only a page with nothing to show waits.
  if (reading && current().size === 0) await (BUILDING ? reading : within(FIRST_READ_MS, reading, undefined));
  return current();
}
