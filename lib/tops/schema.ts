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
  C: { name: 'Para tener en cuenta', about: 'Pocas menciones u opiniones divididas.' },
} as const;

export type TopTier = keyof typeof TOP_TIERS;

/** The same tiers in a ranking from the menus: nobody voted, so none is "the most recommended". */
export const CARTA_TIERS: Record<TopTier, string> = { S: 'Por acá primero', A: 'Muy buena opción', B: 'Buena opción', C: 'Para tener en cuenta' };

export const TOP_TIER_ORDER = Object.keys(TOP_TIERS) as TopTier[];

/**
 * The two rankings of a food: what people say on the Internet (`gente`), and
 * every source with Google Maps' scores (`fuentes`). The visitor switches.
 */
export type TopView = 'gente' | 'fuentes';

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
  /** A place to go to, a packaged brand, or a dish (in the rankings of dishes by diet). */
  kind: 'local' | 'marca' | 'plato';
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
  /** All its open places on Google Maps together. Only in the rankings of every source and from the menus. */
  reviews?: { rating: number; count: number };
  /** How many different ones its menu has, and whether it is among its most ordered. Only in a ranking from the menus. */
  menu?: {
    versions: number;
    popular: boolean;
    /** The place is about that food: Google's category or its own name says so. Only in the rankings by diet. */
    about?: true;
    /** With `versions: 0`: the catalog has its menu, and no line of it states the diet. */
    unmarked?: true;
  };
  /** Only a dish: who makes it. */
  dish?: TopDish;
}

export interface TopDish {
  /** Businesses whose menu states the diet on it, and how many have it among their most ordered. */
  places: number;
  popular: number;
  /** Its variants, the ones most places have first. */
  versions: { name: string; places: number }[];
  /** Some of those places, the best scored on Google first: the menu to read today's price from. */
  sellers: { name: string; href: string; vendorId: string | null; placeId: string | null }[];
}

/**
 * The ranking of every source: Google Maps' reviewers, what people say and the
 * press. Its entries may have no opinions (`people` 0): well scored places
 * nobody named.
 */
export interface BroadList {
  /** Reviews on Google Maps of all the places compared, and how many places. */
  reviews: number;
  places: number;
  entries: TopEntry[];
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
  /** Null for a food people buy packaged: Google Maps scores places, not brands. */
  broad: BroadList | null;
  /** Ranked from the menus (scripts/tops/carta.ts), not by opinions: how many businesses sell it, and their reviews on Google Maps. */
  carta?: { places: number; reviews: number };
}

export interface TopsData {
  /** YYYY-MM-DD. */
  updated: string;
  lists: TopList[];
}
