/**
 * Shape of data/creators/videos.json: videos in which a food creator gives an
 * opinion of a place of the catalog. Written by scripts/creators/build.ts, read
 * by the site (lib/creators/index.ts). What they say is told in our words; the
 * video itself stays on its platform.
 */

import type { PlaceKind } from '../catalog';

export const PLATFORMS = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' } as const;
export type Platform = keyof typeof PLATFORMS;

/** What the creator thinks of the place, as the card says it. */
export const VERDICTS = {
  mejor: 'De sus favoritos',
  bueno: 'Le gustó',
  regular: 'Con peros',
  malo: 'No le gustó',
} as const;
export type Verdict = keyof typeof VERDICTS;

export interface CreatorVideo {
  /** Id on its platform: the shortcode on Instagram. */
  id: string;
  platform: Platform;
  /** "@burgereview.uy", or the channel's name on YouTube. */
  creator: string;
  /** YYYY-MM-DD. */
  at: string;
}

export interface CreatorOpinion {
  /** Index in `videos`. */
  video: number;
  verdict: Verdict;
  /** The video declares it: paid or invited by the place, or a raffle with it. */
  ad: boolean;
  /** What they ate, when they name it. */
  product: string | null;
  /** What they say of it, in a sentence of ours. */
  said: string;
  /** Second of the video where they talk about it; 0 when not known. */
  second: number;
  /** They talk about the business and not about one of its branches. */
  chain: boolean;
  placeIds: string[];
  vendorIds: string[];
}

/** A place or branch of the catalog that some opinion is about, as it was on the day of the build. */
export interface CreatorPlace {
  /** Id of its /restaurante page or, for a delivery branch no place is linked to, of its /local page. */
  id: string;
  branch: boolean;
  name: string;
  /** Null for a branch: the delivery app does not say it. */
  kind: PlaceKind | null;
  street: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  ratingCount: number | null;
}

export interface CreatorsData {
  /** YYYY-MM-DD. */
  updated: string;
  videos: CreatorVideo[];
  opinions: CreatorOpinion[];
  /** What the list of /videos says of each place without asking the catalog for all of them. */
  places: CreatorPlace[];
}
