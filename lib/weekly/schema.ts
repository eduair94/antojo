/**
 * Shape of data/weekly/<date>.json: the week's note of /novedades. The facts are
 * chosen by rules (lib/weekly/pick.ts); only `title`, `intro` and `words` are
 * written by Claude, and checked (lib/weekly/check.ts). Written by
 * scripts/weekly/build.ts, read by lib/weekly/index.ts.
 */

export const WEEKLY_PATH = '/novedades';

/** A branch that joined the delivery app since the last note. Not "just opened": no source says that. */
/** A note takes videos of two weeks: we read them once a week, and a creator may publish just after. */
export const VIDEO_DAYS = 14;

export interface NewBranch {
  href: string;
  name: string;
  city: string | null;
  street: string | null;
  /** Lines of its menu with a price. */
  lines: number;
  /** A few things it sells, the app's most ordered first, then the ones with a photo. */
  sells: { name: string; price: number }[];
  /** The first of them with a photo, as the place published it on the app. */
  photo: { url: string; name: string } | null;
}

/** A menu line whose price moved. `before` and `price` are both list prices, or the list price and the offer. */
export interface PriceMove {
  href: string;
  place: string;
  city: string | null;
  product: string;
  before: number;
  price: number;
  pct: number;
}

/** A line a menu added. */
export interface NewLine extends Pick<PriceMove, 'href' | 'place' | 'city' | 'product' | 'price'> {
  /** When it was first read. */
  at: string;
  image: string | null;
}

export interface CardPick {
  href: string;
  place: string;
  city: string | null;
  bank: string;
  /** "25 %", "2x1". */
  label: string;
  /** The cards it takes. */
  cards: string;
  /** "lunes y martes", "todos los días"; null when no source says. */
  days: string | null;
  cap: string | null;
  /** Last day, YYYY-MM-DD. */
  until: string | null;
}

export interface VideoPick {
  href: string;
  place: string;
  city: string | null;
  creator: string;
  platform: string;
  /** YYYY-MM-DD. */
  at: string;
  url: string;
  verdict: string;
  product: string | null;
  said: string;
  ad: boolean;
}

/** The best placed of a ranking that no recent note named. */
export interface TopPickEntry {
  href: string;
  place: string;
  food: string;
  topHref: string;
  position: number;
  people: number;
  inFavour: number;
  why: string;
}

export interface WeeklyFacts {
  branches: NewBranch[];
  /** How many joined, the ones not shown too. */
  branchesTotal: number;
  ups: PriceMove[];
  downs: PriceMove[];
  offers: PriceMove[];
  cards: CardPick[];
  videos: VideoPick[];
  picks: TopPickEntry[];
}

/** The parts of a note that have a comment of their own. */
export const WEEKLY_PARTS = ['branches', 'prices', 'cards', 'videos', 'picks'] as const;
export type WeeklyPart = (typeof WEEKLY_PARTS)[number];

export interface WeeklyWords {
  title: string;
  intro: string;
  words: Record<WeeklyPart, string>;
}

export interface WeeklyNote extends WeeklyWords {
  /** The day it was made and its address, YYYY-MM-DD. */
  date: string;
  /** First day it covers, YYYY-MM-DD. */
  from: string;
  facts: WeeklyFacts;
}

/** data/weekly/seen.json: the branches known so far, so the next note knows which are new. */
export interface SeenBranches {
  date: string;
  ids: string[];
}

export const weeklyPath = (date: string): string => `${WEEKLY_PATH}/${date}`;

/** Which parts a note has: one without facts is left out, heading and comment. */
export function partsOf({ branches, ups, downs, offers, cards, videos, picks }: WeeklyFacts): WeeklyPart[] {
  const has: Record<WeeklyPart, boolean> = {
    branches: branches.length > 0,
    prices: ups.length + downs.length + offers.length > 0,
    cards: cards.length > 0,
    videos: videos.length > 0,
    picks: picks.length > 0,
  };
  return WEEKLY_PARTS.filter((part) => has[part]);
}
