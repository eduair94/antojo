import 'server-only';
import { cache } from 'react';
import { coverage, overview, placeFacets, priceChanges, type Coverage, type Overview, type PlaceFacets, type PlaceKind, type ProductHit } from './catalog';
import { attempt, comparableChanges, everyOffer, type Result } from './data';
import { getDish, type Dish } from './dish';
import { heatLevel, menuMix, nearestZone, spread, summarizeChanges, zoneIndexes, type ChangeSummary, type MixRow, type Spread, type ZoneIndex } from './insights';
import { montevideoBarrios, zoneSlug } from './location';
import { classify, taxonomyDishes } from './taxonomy';
import { NON_DISH_CATEGORIES, makersOf, type CategorySlug, type CuisineSlug, type DrinkTypeSlug, type Rarity } from './taxonomy/schema';

/**
 * Data behind /analiticas: the taxonomy index (local, always available) plus a
 * few aggregate catalog reads, each through attempt() so an outage shows a
 * notice. Math lives in lib/insights.ts (pure, tested).
 */

/** Everyday dishes used to compare prices and barrios; also the sample of /negocios. */
export const STAPLE_SLUGS = ['milanesa-napolitana', 'chivito-al-pan', 'pizza-muzzarella', 'hamburguesa', 'empanadas', 'rolls-de-sushi'] as const;

const MONTEVIDEO = { city: 'montevideo' };

type Failure = Extract<Result<unknown>, { ok: false }>;

function isFailure(answer: Result<unknown>): answer is Failure {
  return !answer.ok;
}

/** A place counts in the barrio whose centre is closest, when it is this close. */
export const BARRIO_REACH_KM = 2.5;
/** A barrio gets an index from this many prices of at least this many places. */
export const MIN_BARRIO_PRICES = 12;
export const MIN_BARRIO_PLACES = 5;
/** Barrios shown in the competition table: the ones with most places selling the staples. */
const COMPETITION_BARRIOS = 12;

/* ---------- Dataset ---------- */

export interface DatasetFacts {
  totals: Result<Overview>;
  harvest: Result<Coverage>;
}

export const datasetFacts = cache(async (): Promise<DatasetFacts> => {
  const [totals, harvest] = await Promise.all([attempt(() => overview()), attempt(() => coverage())]);
  return { totals, harvest };
});

export interface TaxonomyFacts {
  dishes: number;
  drinks: number;
  /** Dishes (not drinks) by rarity. */
  rarity: Record<Rarity, number>;
  /** Dishes only one place sells, of all dishes. */
  singlePlace: number;
}

function dishEntries() {
  // Without the base dishes made for a family (no product goes by their name alone): their variants are counted already.
  return taxonomyDishes().filter((entry) => (entry.names.length > 0 || entry.alsoNamed) && !entry.drinkType && !NON_DISH_CATEGORIES.has(entry.category));
}

export function taxonomyFacts(): TaxonomyFacts {
  const dishes = dishEntries();
  const rarity: Record<Rarity, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  for (const entry of dishes) rarity[entry.rarity] += 1;
  return {
    dishes: dishes.length,
    drinks: taxonomyDishes().filter((entry) => entry.drinkType).length,
    rarity,
    singlePlace: dishes.filter((entry) => makersOf(entry) <= 1).length,
  };
}

/* ---------- Menu mix (taxonomy) ---------- */

export interface MenuMixes {
  categories: MixRow<CategorySlug>[];
  cuisines: MixRow<CuisineSlug>[];
  drinks: MixRow<DrinkTypeSlug>[];
}

/** Supply and typical price by kind of dish, cuisine and kind of drink, from the taxonomy index. */
export function menuMixes(): MenuMixes {
  const dishes = dishEntries();
  return {
    categories: menuMix(dishes, (entry) => entry.category),
    cuisines: menuMix(dishes, (entry) => entry.cuisine),
    drinks: menuMix(
      taxonomyDishes().filter((entry) => entry.drinkType),
      (entry) => entry.drinkType,
    ),
  };
}

/* ---------- Staples: price spread, barrios, competition ---------- */

export interface StapleSpread {
  dish: Dish;
  spread: Spread | null;
}

export interface BarrioIndex extends ZoneIndex {
  name: string;
  slug: string;
}

export interface CompetitionRow {
  name: string;
  slug: string;
  /** Places selling each staple, in STAPLE_SLUGS order. */
  counts: number[];
  total: number;
}

export interface StapleMarket {
  staples: StapleSpread[];
  /** Null when the barrio list could not be read. */
  barrios: { indexes: BarrioIndex[]; competition: CompetitionRow[]; prices: number; placed: number } | null;
  /** Staples whose places could not be read. */
  missing: string[];
}

/** What a place charges for a dish: per piece for dishes sold by the unit (empanadas). */
export function offerPrice(dish: Dish, hit: ProductHit): number | null {
  const { price, units, unitPrice } = hit.product;
  if (price == null || price <= 0) return null;
  if (!dish.byUnit) return price;
  return unitPrice ?? price / Math.max(1, units ?? 1);
}

export const stapleMarket = cache(async (): Promise<Result<StapleMarket>> => {
  const dishes = STAPLE_SLUGS.map((slug) => getDish(slug)).filter((dish): dish is Dish => Boolean(dish));
  const [answers, barrios] = await Promise.all([Promise.all(dishes.map((dish) => everyOffer(dish, MONTEVIDEO))), montevideoBarrios()]);
  const failure = answers.find(isFailure);
  if (failure && answers.every(isFailure)) return failure;

  const staples: StapleSpread[] = [];
  const missing: string[] = [];
  const observations: { zone: string; place: string; ratio: number }[] = [];
  const counts = new Map<string, number[]>();
  let prices = 0;

  dishes.forEach((dish, column) => {
    const answer = answers[column];
    if (!answer.ok) {
      missing.push(dish.name);
      staples.push({ dish, spread: null });
      return;
    }
    const priced = answer.value.map((hit) => ({ hit, price: offerPrice(dish, hit) })).filter((row): row is { hit: ProductHit; price: number } => row.price != null);
    const dishSpread = spread(priced.map((row) => row.price));
    staples.push({ dish, spread: dishSpread });
    if (!dishSpread || barrios.length === 0) return;
    for (const { hit, price } of priced) {
      prices += 1;
      const { lat, lng } = hit.vendor;
      if (lat == null || lng == null) continue;
      const zone = nearestZone({ lat, lng }, barrios, BARRIO_REACH_KM);
      if (!zone) continue;
      observations.push({ zone: zone.id, place: hit.vendor.id, ratio: price / dishSpread.median });
      const row = counts.get(zone.id) ?? STAPLE_SLUGS.map(() => 0);
      row[column] += 1;
      counts.set(zone.id, row);
    }
  });

  if (barrios.length === 0) return { ok: true, value: { staples, barrios: null, missing } };
  const byId = new Map(barrios.map((zone) => [zone.id, zone]));
  const named = (id: string) => ({ name: byId.get(id)!.name, slug: zoneSlug(byId.get(id)!) });
  const indexes = zoneIndexes(observations, MIN_BARRIO_PRICES, MIN_BARRIO_PLACES).map((row) => ({ ...row, ...named(row.zone) }));
  const competition = [...counts.entries()]
    .map(([id, row]) => ({ ...named(id), counts: row, total: row.reduce((sum, value) => sum + value, 0) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, COMPETITION_BARRIOS);
  return { ok: true, value: { staples, barrios: { indexes, competition, prices, placed: observations.length }, missing } };
});

/** Shade steps for the competition table: 1-2 places, 3-5, 6-9, 10 or more. */
export const COMPETITION_STEPS = [3, 6, 10] as const;

export function competitionLevel(places: number) {
  return heatLevel(places, COMPETITION_STEPS);
}

/* ---------- Price changes ---------- */

/** Newest price changes read: the first five pages are the ones /subas reads too (same cache). */
const CHANGE_PAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
/** Groups that are not food and say nothing about the price of eating out. */
const NOT_FOOD: ReadonlySet<CategorySlug> = new Set(['no-comida', 'almacen', 'salsas-y-extras']);

export const priceTrend = cache(async (): Promise<Result<ChangeSummary<CategorySlug>>> => {
  const pages = await Promise.all(CHANGE_PAGES.map((page) => attempt(() => priceChanges({ kind: 'price', sort: 'newest', limit: 100, page }))));
  const failure = pages.find(isFailure);
  if (failure && pages.every(isFailure)) return failure;
  const changes = comparableChanges(pages.flatMap((answer) => (answer.ok ? answer.value.items : [])));
  return {
    ok: true,
    value: summarizeChanges(changes, (change) => {
      const category = classify(change.product)?.category;
      return category && !NOT_FOOD.has(category) ? category : null;
    }),
  };
});

/* ---------- Places to eat (Google Maps) ---------- */

/** Cities whose mix of places is broken down by kind. */
const MIX_CITIES = 6;

export interface PlacesMix {
  facets: PlaceFacets;
  /** Kinds of place in the cities with most places, biggest city first. */
  byCity: { city: string; name: string; places: number; kinds: Partial<Record<PlaceKind, number>> }[];
}

export const placesMix = cache(async (): Promise<Result<PlacesMix>> =>
  attempt(async () => {
    const facets = await placeFacets();
    const top = [...facets.cities].sort((a, b) => b.places - a.places).slice(0, MIX_CITIES);
    const perCity = await Promise.all(top.map((city) => placeFacets({ city: city.city })));
    return {
      facets,
      byCity: top.map((city, index) => ({
        city: city.city,
        name: city.name,
        places: city.places,
        kinds: Object.fromEntries(perCity[index].kinds.map((kind) => [kind.kind, kind.places])),
      })),
    };
  }),
);
