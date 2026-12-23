/**
 * Shape of data/tops/tops.json: what people say on the Internet about where to
 * eat each food in Uruguay, counted. Written by scripts/tops/build.ts, read by
 * the site (lib/tops/index.ts). It holds counts and links to the sources, never
 * who said what.
 */

export const TOP_TIERS = {
  S: { name: 'Los favoritos', about: 'Los más recomendados, con muy pocas opiniones en contra.' },
  A: { name: 'Muy recomendados', about: 'Aparecen seguido entre las respuestas.' },
  B: { name: 'Recomendados', about: 'Tienen su gente, con menos menciones.' },
  C: { name: 'También nombrados', about: 'Pocas menciones u opiniones divididas.' },
} as const;

export type TopTier = keyof typeof TOP_TIERS;
export const TOP_TIER_ORDER = Object.keys(TOP_TIERS) as TopTier[];

/** Where opinions come from. */
export type TopSource = 'reddit' | 'youtube' | 'press';

export interface TopLink {
  title: string;
  url: string;
  /** "r/uruguay", the video's channel or the publication. */
  channel: string;
  source: TopSource;
  /** YYYY-MM-DD. */
  at: string;
}

/** Where one of its places or branches is, to tell how far it is from a delivery address. */
export interface TopPoint {
  lat: number;
  lng: number;
  /** The page of that place or branch here. */
  href: string;
  /** Whether it takes orders to an address, as the delivery app says. Null: no source says (a place off the app). */
  delivers: true | null;
}

export interface TopEntry {
  slug: string;
  name: string;
  /** A place to go to, or a packaged brand. */
  kind: 'local' | 'marca';
  tier: TopTier;
  /** 0-100. */
  index: number;
  people: number;
  inFavour: number;
  against: number;
  /** People who call it the best. */
  favourite: number;
  sources: Partial<Record<TopSource, number>>;
  /** What to order there, by the people who name it. */
  products: { name: string; people: number }[];
  /** What they say about it, in a sentence. */
  why: string | null;
  links: TopLink[];
  /** Its page here: the best known of its places that has a menu. Null: a brand, or not in the catalog. */
  href: string | null;
  /** Its places and its branches on the delivery app, the best known first. Both empty: not in the catalog. */
  placeIds: string[];
  vendorIds: string[];
  /** Its open places, one per address: the branches that deliver, then the places off the app. */
  points: TopPoint[];
  /** Cities it is in, the main one first. */
  cities: string[];
  /** Profile picture of its Instagram or its delivery page. */
  logo: string | null;
  /** Its best known place on Google Maps. */
  google: { rating: number; count: number } | null;
}

export interface TopList {
  food: string;
  /** People and opinions counted, also about places that did not make the list. */
  people: number;
  opinions: number;
  threads: number;
  from: string;
  to: string;
  entries: TopEntry[];
  /** Threads and articles with the most opinions. */
  links: TopLink[];
}

export interface TopsData {
  /** YYYY-MM-DD. */
  updated: string;
  lists: TopList[];
}
