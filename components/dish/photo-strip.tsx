import { Images } from 'lucide-react';
import { GalleryRoot, GalleryThumb, type GalleryOrder, type GalleryPhoto } from '@/components/gallery/photo-gallery';
import { thumbnail } from '@/lib/format';

/** A row of real photos that opens the gallery; the last tile says how many more there are and shows them all at once (its name starts with that "+N", so voice control finds it). */
export function PhotoStrip({ photos, label, context, order, visible = 6 }: { photos: GalleryPhoto[]; label: string; context: string; order?: GalleryOrder; visible?: number }) {
  if (photos.length === 0) return null;
  const shown = photos.slice(0, visible);
  return (
    <GalleryRoot photos={photos} label={label} context={context} order={order}>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {shown.map((photo, index) => {
          const more = index === shown.length - 1 && photos.length > shown.length ? photos.length - shown.length : 0;
          return (
            <li key={`${photo.src}-${index}`}>
              <GalleryThumb index={index} all={more > 0} label={more ? `+${more}: ver las ${photos.length} fotos` : `Ver foto: ${photo.title}`} className="aspect-square w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbnail(photo.src, 180)} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
                {more ? (
                  <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 text-sm font-semibold text-white">
                    <Images className="size-5" aria-hidden="true" />+{more}
                  </span>
                ) : null}
              </GalleryThumb>
            </li>
          );
        })}
      </ul>
    </GalleryRoot>
  );
}
