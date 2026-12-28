import type { GalleryPhoto } from '@/components/gallery/photo-gallery';
import type { PlaceMedia } from './catalog';
import { amount, monthYear } from './format';
import { comparison, type MenuLine } from './menu';
import { offerLook, showsFood } from './photo-insight';
import { dishOfProduct, photoInsight } from './taxonomy';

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
      const photo: GalleryPhoto = {
        src: line.image,
        alt: line.name,
        title: line.name,
        detail: line.price != null ? amount(line.price, line.currency === 'USD' ? 'USD' : 'UYU') : undefined,
        compare: comparison(dishOfProduct(line.name)) ?? undefined,
      };
      return [{ photo, appeal: offerLook(insight)?.appeal ?? 3 }];
    })
    .sort((a, b) => b.appeal - a.appeal)
    .slice(0, LIMIT)
    .map(({ photo }) => photo);
}

/** The photos a place posts on its Instagram, each credited with a link to its post. */
export function ownPhotos(media: PlaceMedia | null | undefined): GalleryPhoto[] {
  return (media?.photos ?? []).map((photo) => ({
    src: photo.url,
    alt: photo.alt,
    title: photo.alt,
    detail: monthYear(photo.takenAt),
    source: { href: photo.postUrl, label: 'Ver la publicación en Instagram' },
  }));
}
