import type { GalleryPhoto } from '@/components/gallery/photo-gallery';
import { amount } from './format';
import type { MenuLine } from './menu';
import { offerLook, showsFood } from './photo-insight';
import { photoInsight } from './taxonomy';

/** Most photos a place's strip opens. */
const LIMIT = 30;

/** The food photos of a menu, the most appetising first (the photo model's 1-5; unseen ones in the middle), each picture once. */
export function menuPhotos(lines: readonly MenuLine[]): GalleryPhoto[] {
  const seen = new Set<string>();
  return lines
    .flatMap((line) => {
      const insight = photoInsight(line.image);
      if (!line.image || !showsFood(insight) || seen.has(line.image)) return [];
      seen.add(line.image);
      const photo = { src: line.image, alt: line.name, title: line.name, detail: line.price != null ? amount(line.price, line.currency === 'USD' ? 'USD' : 'UYU') : undefined };
      return [{ photo, appeal: offerLook(insight)?.appeal ?? 3 }];
    })
    .sort((a, b) => b.appeal - a.appeal)
    .slice(0, LIMIT)
    .map(({ photo }) => photo);
}
