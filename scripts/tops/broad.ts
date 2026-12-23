/**
 * The ranking of every source: what Google Maps' reviewers score, what people
 * say (Reddit and YouTube) and what the press writes. Each source gives a
 * place 0 to 1 and they add up by weight, so the first places are the ones
 * several sources agree on. Pure, tested in tests/tops-broad.test.ts; the
 * rules are written for readers in components/tops/top-method.tsx: change both.
 */
import { TOP_TIER_ORDER, type TopTier } from '../../lib/tops/schema';
import { MIN_APPROVAL, MIN_PEOPLE, SHARE_FOR, support, tally, type Opinion, type Tally } from './rank';

export interface Reviews {
  /** Average of all its open places, by their reviews. */
  rating: number;
  count: number;
}

export interface Candidate {
  entity: string;
  reviews: Reviews | null;
  /** The place is about this food (a café, for coffee): its score on Google is one about the food. */
  specialist: boolean;
}

/** Google weighs half: it has a hundred times the people. The press, less than people: few articles, and some are paid for. */
const WEIGHTS = { google: 0.5, talk: 0.35, press: 0.15 };
/** Fewer reviews than this and a score says little. */
export const MIN_REVIEWS = 100;
/** The reviews of an average place a score starts with, so a 5.0 of friends does not beat a 4.8 of thousands. */
const PRIOR_REVIEWS = 150;
const PRIOR_RATING = 4.35;
/** Almost every place on Google scores between these two: the first is worth 0 and the second 1. */
const RATING_RANGE = [3.9, 4.8] as const;
/** From here on, more reviews prove nothing else. */
const MANY_REVIEWS = 5000;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** One score for a chain: every open place counts as much as its reviews. */
export function pooled(places: readonly { rating: number | null; ratingCount: number | null; closed: unknown }[]): Reviews | null {
  let sum = 0;
  let count = 0;
  for (const { rating, ratingCount, closed } of places) {
    if (closed || !rating || !ratingCount) continue;
    sum += rating * ratingCount;
    count += ratingCount;
  }
  return count > 0 ? { rating: Math.round((10 * sum) / count) / 10, count } : null;
}

/** What Google Maps says, 0-1: mostly the score, a part for how many gave it. */
export function googleScore({ rating, count }: Reviews): number {
  const fair = (rating * count + PRIOR_RATING * PRIOR_REVIEWS) / (count + PRIOR_REVIEWS);
  const quality = clamp((fair - RATING_RANGE[0]) / (RATING_RANGE[1] - RATING_RANGE[0]));
  return quality * (0.6 + 0.4 * clamp(Math.log1p(count) / Math.log1p(MANY_REVIEWS)));
}

/** What each place gets from one source of opinions, 0-1 against the first one there. */
function shares(opinions: readonly Opinion[], today: string): Map<string, number> {
  const rows = tally(opinions, today);
  const leader = Math.max(0, ...rows.map((row) => row.support));
  const scores = rows.map((row) => [row.entity, support(row, leader)] as const);
  const best = Math.max(0, ...scores.map(([, score]) => score));
  return new Map(scores.map(([entity, score]) => [entity, best > 0 ? score / best : 0]));
}

export interface BroadRanked {
  entity: string;
  /** 0-100. */
  index: number;
  tier: TopTier;
  reviews: Reviews;
  /** Its opinions of this food, when somebody gave one. */
  tally: Tally | null;
}

/** The cuts of the other ranking. The first tier needs more than one source: a good score on Google alone is not "everybody agrees". */
export const broadTier = (share: number, sources: number): TopTier => TOP_TIER_ORDER.find((tier) => share >= SHARE_FOR[tier] && (tier !== 'S' || sources > 1)) ?? 'C';

export function rankBroad(candidates: readonly Candidate[], opinions: readonly Opinion[], today: string): BroadRanked[] {
  const tallies = new Map(tally(opinions, today).map((row) => [row.entity, row]));
  const isPress = ({ source }: Opinion) => source === 'press';
  const talk = shares(
    opinions.filter((opinion) => !isPress(opinion)),
    today,
  );
  const press = shares(opinions.filter(isPress), today);
  return candidates
    .flatMap(({ entity, reviews, specialist }) => {
      const row = tallies.get(entity) ?? null;
      const people = row?.people ?? 0;
      if (!reviews || reviews.count < MIN_REVIEWS) return [];
      // The score of a bar is not one of its chivito, unless people name it for that.
      if (!specialist && people < MIN_PEOPLE) return [];
      if (row && people >= MIN_PEOPLE && row.approval < MIN_APPROVAL) return [];
      const [said, written] = [talk.get(entity) ?? 0, press.get(entity) ?? 0];
      const index = Math.round(100 * (WEIGHTS.google * googleScore(reviews) + WEIGHTS.talk * said + WEIGHTS.press * written));
      return [{ entity, index, reviews, tally: row, sources: 1 + Number(said > 0) + Number(written > 0) }];
    })
    .sort((a, b) => b.index - a.index || b.reviews.count - a.reviews.count || a.entity.localeCompare(b.entity))
    .map(({ sources, ...row }, _, rows) => ({ ...row, tier: broadTier(row.index / rows[0].index, sources) }))
    .sort((a, b) => TOP_TIER_ORDER.indexOf(a.tier) - TOP_TIER_ORDER.indexOf(b.tier));
}
