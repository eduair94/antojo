'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from '@/components/ui/carousel';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { thumbnail } from '@/lib/format';
import { useOverlayBack } from '@/lib/use-overlay-back';
import { cn } from '@/lib/utils';

export interface GalleryPhoto {
  /** The image as published; each viewer asks for the size it shows (`thumbnail`). */
  src: string;
  alt: string;
  /** Main caption line (the product). */
  title: string;
  /** Second line: place, price, when it was seen. */
  detail?: string;
  /** Where the photo was published, linked under the caption. */
  source?: { href: string; label: string };
  /** The dish's own page, to compare what other places charge for it. */
  compare?: { href: string; label: string };
}

interface GalleryContextValue {
  open: (index: number) => void;
  count: number;
}

const GalleryContext = createContext<GalleryContextValue | null>(null);

/**
 * Holds a set of photos and the lightbox that shows them one by one.
 * Thumbnails anywhere inside (server-rendered lists included) open it at
 * their own index through <GalleryThumb>. Swipe, arrow keys and the buttons
 * move between photos; Escape and the browser's Back close.
 */
export function GalleryRoot({ photos, label, context, children }: { photos: GalleryPhoto[]; label: string; context: string; children: ReactNode }) {
  const [index, setIndex] = useState<number | null>(null);
  const value = useMemo<GalleryContextValue>(
    () => ({
      count: photos.length,
      open: (start) => {
        setIndex(start);
        track({ name: 'gallery_open', params: { context, index: start, total: photos.length } });
      },
    }),
    [photos.length, context],
  );

  return (
    <GalleryContext.Provider value={value}>
      {children}
      <Lightbox photos={photos} label={label} context={context} start={index} onClose={() => setIndex(null)} />
    </GalleryContext.Provider>
  );
}

/**
 * A thumbnail button that opens the gallery at `index`. With `wholeRow` a tap
 * anywhere in its nearest positioned ancestor (a list row marked `relative`)
 * opens it too: people tap the dish's name and price, not only its photo.
 */
export function GalleryThumb({
  index,
  label,
  className,
  wholeRow = false,
  children,
}: {
  index: number;
  label: string;
  className?: string;
  wholeRow?: boolean;
  children: ReactNode;
}) {
  const gallery = useContext(GalleryContext);
  if (!gallery) throw new Error('GalleryThumb must be inside GalleryRoot');
  return (
    <button
      type="button"
      onClick={() => gallery.open(index)}
      aria-label={label}
      aria-haspopup="dialog"
      className={cn(
        'group/thumb relative block overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/60 [&_img]:transition-transform [&_img]:duration-300 hover:[&_img]:scale-105',
        wholeRow && 'static overflow-visible after:absolute after:inset-0',
        className,
      )}
    >
      {wholeRow ? <span className="block size-full overflow-hidden rounded-[inherit]">{children}</span> : children}
    </button>
  );
}

/** Only the shown photo and its neighbours load (the carousel loops, so the ends are neighbours). */
function isNear(index: number, current: number, total: number): boolean {
  const distance = Math.abs(index - current);
  return Math.min(distance, total - distance) <= 1;
}

function Lightbox({ photos, label, context, start, onClose }: { photos: GalleryPhoto[]; label: string; context: string; start: number | null; onClose: () => void }) {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(start ?? 0);
  useOverlayBack(start != null, onClose);

  useEffect(() => {
    if (!api || start == null) return;
    api.scrollTo(start, true);
    setCurrent(start);
    const onSelect = () => {
      const selected = api.selectedScrollSnap();
      setCurrent(selected);
      track({ name: 'gallery_navigate', params: { context, index: selected } });
    };
    api.on('select', onSelect);
    return () => {
      api.off('select', onSelect);
    };
  }, [api, start, context]);

  const go = useCallback((step: number) => (step < 0 ? api?.scrollPrev() : api?.scrollNext()), [api]);
  const photo = photos[current];

  return (
    <Dialog open={start != null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[100dvh] max-h-none w-screen max-w-none flex-col gap-0 rounded-none border-0 bg-black p-0 text-white sm:h-[92dvh] sm:w-[min(96vw,1100px)] sm:max-w-none sm:rounded-2xl"
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') go(-1);
          if (event.key === 'ArrowRight') go(1);
        }}
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
          <DialogTitle className="font-sans text-sm font-medium text-white/80">
            {label}{' '}
            <span className="tabular text-white/60">
              · {current + 1} de {photos.length}
            </span>
          </DialogTitle>
          <DialogDescription className="sr-only">Usá las flechas o deslizá para pasar de una foto a otra.</DialogDescription>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" aria-label="Cerrar galería">
              <X />
            </Button>
          </DialogClose>
        </div>

        <div className="relative min-h-0 flex-1">
          <Carousel setApi={setApi} opts={{ startIndex: start ?? 0, loop: photos.length > 2 }} className="h-full [&>div]:h-full">
            <CarouselContent className="ml-0 h-full">
              {photos.map((item, itemIndex) => (
                <CarouselItem key={`${item.src}-${itemIndex}`} className="flex h-full items-center justify-center pl-0" aria-label={`Foto ${itemIndex + 1} de ${photos.length}`}>
                  {/* 1200 px, sharp on any phone: the files restaurants upload weigh three times that or more. No referrer, as the crawler checked them. */}
                  {isNear(itemIndex, current, photos.length) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbnail(item.src, 600)}
                      alt={item.alt}
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain select-none"
                      draggable={false}
                    />
                  ) : null}
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>
          {photos.length > 1 ? (
            <>
              <Button
                variant="ghost"
                size="icon-lg"
                onClick={() => go(-1)}
                aria-label="Foto anterior"
                className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white"
              >
                <ChevronLeft className="size-6" />
              </Button>
              <Button
                variant="ghost"
                size="icon-lg"
                onClick={() => go(1)}
                aria-label="Foto siguiente"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white"
              >
                <ChevronRight className="size-6" />
              </Button>
            </>
          ) : null}
        </div>

        {photo ? (
          <div className="px-5 pt-3 pb-5 text-center" aria-live="polite">
            <p className="font-medium">{photo.title}</p>
            {photo.detail ? <p className="mt-0.5 text-sm text-white/70">{photo.detail}</p> : null}
            {photo.source ? (
              <a
                href={photo.source.href}
                target="_blank"
                rel="nofollow noopener"
                className="inline-flex min-h-10 items-center text-sm text-white/80 underline underline-offset-2 hover:text-white"
              >
                {photo.source.label}
                <span className="sr-only"> (se abre en otra pestaña)</span>
              </a>
            ) : null}
            {photo.compare ? (
              <Link
                href={photo.compare.href}
                prefetch={false}
                onClick={() => track({ name: 'dish_compare', params: { context, from: 'photo' } })}
                className="mt-1 inline-flex min-h-10 items-center text-sm text-white/80 underline underline-offset-2 hover:text-white"
              >
                {photo.compare.label}
              </Link>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
