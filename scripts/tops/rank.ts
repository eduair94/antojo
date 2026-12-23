/**
 * From opinions to a ranking. Pure, tested in tests/tops-rank.test.ts; the
 * rules are written for readers in components/tops/top-method.tsx: change both.
 */
import { TOP_TIER_ORDER, type TopTier } from '../../lib/tops/schema';
import type { Article, RawVote } from './common';

/** One opinion with its place already known. */
export interface Opinion {
  /** The place or brand. */
  entity: string;
  person: string;
  stance: RawVote['stance'];
  source: 'reddit' | 'youtube' | 'press';
  /** Articles: who judged. */
  press?: Article['kind'];
  /** Votes the comment got from other readers. */
  score: number;
  /** YYYY-MM-DD. */
  at: string;
}

const VALUE: Record<RawVote['stance'], number> = { mejor: 1.5, bueno: 1, regular: -0.75, malo: -1.5 };
/** A jury tasted everything the same day; a list may be one journalist's afternoon. */
const PRESS_WEIGHT: Record<Article['kind'], number> = { jury: 4, critic: 3, public_vote: 3, list: 1.5, forum: 1.5 };
/** An opinion is worth half after three years: kitchens change hands. */
const HALF_LIFE_YEARS = 3;
/** The opinions a place starts with: 60 % in favour, so three fans are not a 100 %. */
const PRIOR_WEIGHT = 5;
const PRIOR_APPROVAL = 0.6;

/** What an opinion weighs: other readers' votes for it (up to three times), its age and who gives it. */
export function weight({ source, press, score, at }: Pick<Opinion, 'source' | 'press' | 'score' | 'at'>, today: string): number {
  const years = Math.max(0, (Date.parse(today) - Date.parse(at)) / (365.25 * 86_400_000));
  const readers = source === 'press' ? PRESS_WEIGHT[press ?? 'list'] : 1 + Math.min(2, Math.log2(Math.max(1, score)) / 2);
  return readers * 0.5 ** ((Number.isFinite(years) ? years : 5) / HALF_LIFE_YEARS);
}

export interface Tally {
  entity: string;
  people: number;
  inFavour: number;
  against: number;
  /** People who call it the best. */
  favourite: number;
  /** Weighted share in favour, 0-1, pulled to the prior while few speak. */
  approval: number;
  /** Weight in favour. */
  support: number;
}

/** One opinion per person and place, the newest: who repeats it in every thread counts once. */
export function onePerPerson(opinions: readonly Opinion[]): Opinion[] {
  const latest = new Map<string, Opinion>();
  for (const opinion of opinions) {
    const key = `${opinion.entity}\n${opinion.source}\n${opinion.person}`;
    const known = latest.get(key);
    if (!known || opinion.at > known.at || (opinion.at === known.at && Math.abs(VALUE[opinion.stance]) > Math.abs(VALUE[known.stance]))) latest.set(key, opinion);
  }
  return [...latest.values()];
}

export function tally(opinions: readonly Opinion[], today: string): Tally[] {
  const rows = new Map<string, Tally & { less: number }>();
  for (const opinion of onePerPerson(opinions)) {
    const row = rows.get(opinion.entity) ?? { entity: opinion.entity, people: 0, inFavour: 0, against: 0, favourite: 0, approval: 0, support: 0, less: 0 };
    const value = VALUE[opinion.stance] * weight(opinion, today);
    row.people++;
    if (value > 0) {
      row.inFavour++;
      row.support += value;
    } else {
      row.against++;
      row.less -= value;
    }
    if (opinion.stance === 'mejor') row.favourite++;
    rows.set(opinion.entity, row);
  }
  return [...rows.values()].map(({ less, ...row }) => ({ ...row, approval: (row.support + PRIOR_WEIGHT * PRIOR_APPROVAL) / (row.support + less + PRIOR_WEIGHT) }));
}

export interface Ranked extends Tally {
  /** 0-100: how much it is recommended, times how well it comes out. */
  index: number;
  tier: TopTier;
}

/** Fewer people than this naming a place is an anecdote, not a ranking. */
export const MIN_PEOPLE = 3;
/** More against than this, and it does not belong in a list of recommendations. */
export const MIN_APPROVAL = 0.45;

/**
 * How much of the leader's support a place has (in logarithm: from 5 to 10
 * recommendations says more than from 50 to 55) times its approval, 0-1.
 */
export const support = (row: Pick<Tally, 'support' | 'approval'>, leader: number): number =>
  leader > 0 ? (Math.log1p(row.support) / Math.log1p(leader)) ** 0.75 * row.approval : 0;

export function rank(tallies: readonly Tally[]): Ranked[] {
  const leader = Math.max(0, ...tallies.map((row) => row.support));
  return tallies
    .filter((row) => row.people >= MIN_PEOPLE && row.approval >= MIN_APPROVAL)
    .map((row) => ({ ...row, index: Math.round(100 * support(row, leader)) }))
    .sort((a, b) => b.index - a.index || b.people - a.people || a.entity.localeCompare(b.entity))
    .map((row, _, rows) => ({ ...row, tier: tierOf(row.index / rows[0].index, row.people) }))
    .sort((a, b) => TOP_TIER_ORDER.indexOf(a.tier) - TOP_TIER_ORDER.indexOf(b.tier)); // Few people keep a high index in a lower tier.
}

/** The people a place needs to be in a tier, however well they speak of it: three fans do not make a favourite. */
const PEOPLE_FOR: Record<TopTier, number> = { S: 6, A: 4, B: MIN_PEOPLE, C: MIN_PEOPLE };
export const SHARE_FOR: Record<TopTier, number> = { S: 0.88, A: 0.7, B: 0.5, C: 0 };

/** Tiers are cut against the first place (`share` of its index), so a food few talk about has them too. */
export function tierOf(share: number, people: number): TopTier {
  return TOP_TIER_ORDER.find((tier) => share >= SHARE_FOR[tier] && people >= PEOPLE_FOR[tier]) ?? 'C';
}
