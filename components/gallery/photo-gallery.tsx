'use client';

import { ChevronLeft, ChevronRight, LayoutGrid, X } from 'lucide-react';
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from '@/components/ui/carousel';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { OrderButtons } from '@/components/order/order-buttons';
import { track } from '@/lib/analytics';
import { thumbnail } from '@/lib/format';
import { shortOrder, type OrderChannels } from '@/lib/order-channels';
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
  /** The page of the place that published it, when the photos come from several. */
  place?: { href: string; label: string };
}

/** The place every photo of a gallery comes from: its caption offers to order from it. */
export interface GalleryOrder {
  channels: OrderChannels;
  /** The place, as analytics know it (`contactId`). */
  vendorId: string;
  name: string;
}

interface GalleryContextValue {
  /** Opens one photo, or with `all` every photo at once. */
  open: (index: number, all?: boolean) => void;
  count: number;
}

const GalleryContext = createContext<GalleryContextValue | null>(null);

/**
 * Holds a set of photos and the lightbox that shows them one by one.
 * Thumbnails anywhere inside (server-rendered lists included) open it at
 * their own index through <GalleryThumb>. Swipe, arrow keys and the buttons
 * move between photos; Escape and the browser's Back close. "Ver todas" shows
 * them together with their name and price, as the photos of a place on Google
 * Maps: people pressed "next" up to 95 times to see a whole menu.
 * `order`: how to order from the place the photos are of, one tap from any of them.
 */
export function GalleryRoot({ photos, label, context, order, children }: { photos: GalleryPhoto[]; label: string; context: string; order?: GalleryOrder; children: ReactNode }) {
  const [shown, setShown] = useState<{ index: number; all: boolean } | null>(null);
  const value = useMemo<GalleryContextValue>(
    () => ({
      count: photos.length,
      open: (index, all = false) => {
        // All of them start at the first one, whichever tile opened them.
        setShown({ index: all ? 0 : index, all });
        track({ name: 'gallery_open', params: { context, index, total: photos.length } });
        if (all) track({ name: 'gallery_grid', params: { context, total: photos.length, from: 'tile' } });
      },
    }),
    [photos.length, context],
  );

  return (
    <GalleryContext.Provider value={value}>
      {children}
      <Lightbox photos={photos} label={label} context={context} order={order} shown={shown} onShow={setShown} />
    </GalleryContext.Provider>
  );
}

/**
 * A thumbnail button that opens the gallery at `index`. With `wholeRow` a tap
 * anywhere in its nearest positioned ancestor (a list row marked `relative`)
 * opens it too: people tap the dish's name and price, not only its photo.
 * With `all` it shows every photo at once instead.
 */
export function GalleryThumb({
  index,
  label,
  className,
  wholeRow = false,
  all = false,
  children,
}: {
  index: number;
  label: string;
  className?: string;
  wholeRow?: boolean;
  all?: boolean;
  children: ReactNode;
}) {
  const gallery = useContext(GalleryContext);
  if (!gallery) throw new Error('GalleryThumb must be inside GalleryRoot');
  return (
    <button
      type="button"
      onClick={() => gallery.open(index, all)}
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

/**
 * What a photo shows and what to do about it. People tap the name and the
 * price: they lead to the same page as the link under them (what the dish
 * costs elsewhere, or the place that sells it).
 */
export function PhotoCaption({ photo, context, order }: { photo: GalleryPhoto; context: string; order?: GalleryOrder }) {
  const link = photo.compare ?? photo.place;
  const follow = photo.compare ? () => track({ name: 'dish_compare', params: { context, from: 'photo' } }) : undefined;
  const words = (
    <>
      <span className="block font-medium">{photo.title}</span>
      {photo.detail ? <span className="mt-0.5 block text-sm text-white/70">{photo.detail}</span> : null}
    </>
  );
  return (
    <div className="px-5 pt-3 pb-5 text-center">
      <div aria-live="polite">
        {link ? (
          <Link
            href={link.href}
            prefetch={false}
            // In place of the open photo's own history entry: Back from there finds the page, not a closed photo.
            replace
            onClick={follow}
            className="mx-auto block w-fit max-w-full rounded-md focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            {words}
            <span className="inline-flex min-h-8 items-center text-sm text-white/80 underline underline-offset-2">{link.label}</span>
          </Link>
        ) : (
          <p>{words}</p>
        )}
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
      </div>
      {order ? <GalleryOrderButtons order={order} context={context} className="mt-2" /> : null}
    </div>
  );
}

/** How to order from the place, under one photo or under all of them. */
function GalleryOrderButtons({ order, context, className }: { order: GalleryOrder; context: string; className?: string }) {
  return (
    <OrderButtons
      inline
      channels={shortOrder(order.channels)}
      vendorId={order.vendorId}
      place={order.name}
      onOrder={(channel) => track({ name: 'gallery_order', params: { context, channel } })}
      // The buttons keep the page's colours on the black background; the note under them does not.
      className={cn('justify-center text-foreground [&>p]:text-white/70', className)}
    />
  );
}

/** Every photo with its name and price; a tap opens it. `current`: the one just looked at, back in view and focused. */
export function PhotoGrid({ photos, current, onPick }: { photos: GalleryPhoto[]; current?: number; onPick: (index: number) => void }) {
  const last = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    last.current?.focus({ preventScroll: true });
    last.current?.scrollIntoView({ block: 'center' });
  }, []);
  return (
    <ul className="grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-x-2 gap-y-4 overflow-y-auto overscroll-contain px-3 pb-6 sm:grid-cols-3 sm:px-4 lg:grid-cols-4">
      {photos.map((photo, index) => (
        <li key={`${photo.src}-${index}`} className="min-w-0">
          <button
            type="button"
            ref={index === current ? last : undefined}
            onClick={() => onPick(index)}
            className="block w-full rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbnail(photo.src, 240)} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full rounded-lg bg-white/10 object-cover" />
            <span className="mt-1.5 line-clamp-2 text-sm leading-snug font-medium break-words">{photo.title}</span>
            {photo.detail ? <span className="tabular mt-0.5 block text-sm text-white/70">{photo.detail}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One photo at a time: swipe, arrow keys or the round buttons. */
function PhotoPager({
  photos,
  context,
  start,
  current,
  onCurrent,
}: {
  photos: GalleryPhoto[];
  context: string;
  start: number;
  current: number;
  onCurrent: (index: number) => void;
}) {
  const [api, setApi] = useState<CarouselApi>();

  useEffect(() => {
    if (!api) return;
    const onSelect = () => {
      const selected = api.selectedScrollSnap();
      onCurrent(selected);
      track({ name: 'gallery_navigate', params: { context, index: selected } });
    };
    api.on('select', onSelect);
    return () => {
      api.off('select', onSelect);
    };
  }, [api, context, onCurrent]);

  const go = useCallback((step: number) => (step < 0 ? api?.scrollPrev() : api?.scrollNext()), [api]);

  // The arrows work wherever the focus is in the dialog.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The carousel already moved when it has the focus itself.
      if (event.defaultPrevented) return;
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go]);

  return (
    <div className="relative min-h-0 flex-1">
      <Carousel setApi={setApi} opts={{ startIndex: start, loop: photos.length > 2 }} className="h-full [&>div]:h-full">
        <CarouselContent className="ml-0 h-full">
          {photos.map((item, itemIndex) => (
            <CarouselItem key={`${item.src}-${itemIndex}`} className="flex h-full items-center justify-center pl-0" aria-label={`Foto ${itemIndex + 1} de ${photos.length}`}>
              {/* 1200 px, sharp on any phone: the files restaurants upload weigh three times that or more. No referrer, as the crawler checked them. */}
              {isNear(itemIndex, current, photos.length) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumbnail(item.src, 600)} alt={item.alt} referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain select-none" draggable={false} />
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
  );
}

function Lightbox({
  photos,
  label,
  context,
  order,
  shown,
  onShow,
}: {
  photos: GalleryPhoto[];
  label: string;
  context: string;
  order?: GalleryOrder;
  /** What was opened: one photo, or all of them (`index` is then the one last looked at); null when closed. */
  shown: { index: number; all: boolean } | null;
  onShow: (shown: { index: number; all: boolean } | null) => void;
}) {
  // A photo opened from all of them, and the one in view (null until the first move).
  const [picked, setPicked] = useState<number | null>(null);
  const [moved, setMoved] = useState<number | null>(null);
  // What was last opened stays on screen while the dialog fades out; opening anything starts afresh.
  const [last, setLast] = useState(shown);
  if (shown && shown !== last) {
    setLast(shown);
    setPicked(null);
    setMoved(null);
  }
  const open = shown != null;
  const view = shown ?? last;
  const grid = Boolean(view?.all) && picked == null;
  const start = picked ?? view?.index ?? 0;
  const current = moved ?? start;
  const photo = photos[current];

  const close = () => onShow(null);
  /** All the photos, with the one in view where they left it. */
  const showAll = () => onShow({ index: current, all: true });
  // Back from a photo opened among all of them returns there; from anywhere else it closes.
  useOverlayBack(open && picked != null, showAll);
  useOverlayBack(open, close);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : close())}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[100dvh] max-h-none w-screen max-w-none flex-col gap-0 rounded-none border-0 bg-black p-0 text-white sm:h-[92dvh] sm:w-[min(96vw,1100px)] sm:max-w-none sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-2">
          <DialogTitle className="min-w-0 font-sans text-sm font-medium text-white/80">
            {label} <span className="tabular whitespace-nowrap text-white/60">· {grid ? photos.length : `${current + 1} de ${photos.length}`}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">{grid ? 'Tocá una foto para verla grande.' : 'Usá las flechas o deslizá para pasar de una foto a otra.'}</DialogDescription>
          <div className="flex shrink-0 items-center gap-1">
            {!grid && photos.length > 2 ? (
              <Button
                variant="ghost"
                className="h-10 text-white hover:bg-white/10 hover:text-white"
                onClick={() => {
                  if (picked == null) track({ name: 'gallery_grid', params: { context, total: photos.length, from: 'photo' } });
                  showAll();
                }}
              >
                <LayoutGrid aria-hidden="true" />
                Ver todas
              </Button>
            ) : null}
            <DialogClose asChild>
              <Button variant="ghost" size="icon" className="size-10 text-white hover:bg-white/10 hover:text-white" aria-label="Cerrar galería">
                <X />
              </Button>
            </DialogClose>
          </div>
        </div>

        {grid ? (
          <>
            <PhotoGrid photos={photos} current={view?.index} onPick={setPicked} />
            {order ? <GalleryOrderButtons order={order} context={context} className="border-t border-white/15 px-5 py-3" /> : null}
          </>
        ) : (
          <>
            <PhotoPager photos={photos} context={context} start={start} current={current} onCurrent={setMoved} />
            {photo ? <PhotoCaption photo={photo} context={context} order={order} /> : null}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
