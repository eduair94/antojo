import type { CreatorVideo } from './schema';

/** Addresses of a video on its platform. Pure, tested. */

type Ref = Pick<CreatorVideo, 'id' | 'platform' | 'creator'>;

/** The video's page, at the second they talk about the place when the platform allows it. */
export function videoUrl({ id, platform, creator }: Ref, second = 0): string {
  if (platform === 'tiktok') return `https://www.tiktok.com/${creator}/video/${id}`;
  if (platform === 'instagram') return `https://www.instagram.com/reel/${id}/`;
  return `https://www.youtube.com/watch?v=${id}${second > 0 ? `&t=${second}s` : ''}`;
}

/** The platform's own player, for an iframe. */
export function playerUrl({ id, platform }: Ref, second = 0): string {
  if (platform === 'tiktok') return `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0`;
  if (platform === 'instagram') return `https://www.instagram.com/reel/${id}/embed/`;
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1${second > 0 ? `&start=${second}` : ''}`;
}
