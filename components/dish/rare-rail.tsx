'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from '@/components/ui/carousel';
import { track } from '@/lib/analytics';
import { RARE_BATCH, addSeen, parseSeen, rareHref, unseenFirst, type RareBatch } from '@/lib/rare-rail';
import { DishCard, type DishCardData } from './dish-card';

const SEEN_KEY = 'antojo:raros';
/** The next batch is asked for when fewer cards than this are left ahead: two turns of a large screen and some. */
const AHEAD = 10;
/** With only this much of the row peeking in at the bottom of the screen, its cards can still change places unnoticed. */
const PEEK_PX = 96;

const OPTIONS = { align: 'start' as const, breakpoints: { '(min-width: 640px)': { slidesToScroll: 'auto' as const } } };

function readSeen(): string[] {
  try {
    return parseSeen(JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null'));
  } catch {
    return [];
  }
}

function remember(slugs: string[]): void {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(addSeen(readSeen(), slugs)));
  } catch {
    // Without storage the row still changes every half hour.
  }
}

/** A batch after the row; a dish already in it stays where it is. */
function joined(row: DishCardData[], batch: DishCardData[]): DishCardData[] {
  const shown = new Set(row.map(({ slug }) => slug));
  return [...row, ...batch.filter(({ slug }) => !shown.has(slug))];
}

/** Runs once the row is still: new cards put in while it moves would stop it short. */
function whenStill(api: NonNullable<CarouselApi>, run: () => void): void {
  const { dragHandler, scrollBody } = api.internalEngine();
  if (!dragHandler.pointerDown() && scrollBody.settled()) return run();
  const settle = () => {
    api.off('settle', settle);
    run();
  };
  api.on('settle', settle);
}

/**
 * The home's rare dishes: a row that keeps bringing more as it moves and does
 * not show the same ones every time. The server's first cards change every
 * half hour; a browser that already showed some of them gets the ones it has
 * not seen first, as long as the row is still out of view.
 */
export function RareRail({ first, seed, label }: { first: RareBatch<DishCardData>; seed: number; label: string }) {
  const [dishes, setDishes] = useState(first.dishes);
  const [api, setApi] = useState<CarouselApi>();
  const row = useRef<HTMLDivElement>(null);
  /** Where the next batch starts; null after the last one, or after one that failed. */
  const next = useRef(first.next);
  const loading = useRef(false);
  const inView = useRef(false);
  const moved = useRef(false);

  const load = useCallback(async (): Promise<DishCardData[]> => {
    if (next.current == null || loading.current) return [];
    loading.current = true;
    try {
      const response = await fetch(rareHref(seed, next.current));
      if (!response.ok) throw new Error(String(response.status));
      const batch = (await response.json()) as RareBatch<DishCardData>;
      next.current = batch.next;
      return batch.dishes;
    } catch {
      // The row stays as it is, and "Ver todos" is above it.
      next.current = null;
      return [];
    } finally {
      loading.current = false;
    }
  }, [seed]);

  // What was on the screen counts as shown, not what was only loaded.
  useEffect(() => {
    if (!api) return;
    const note = () => {
      if (!inView.current) return;
      const cards = api.slidesInView().flatMap((index) => dishes[index]?.slug ?? []);
      if (cards.length > 0) remember(cards);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView.current = entry.isIntersecting;
        note();
      },
      { threshold: 0.5 },
    );
    observer.observe(api.rootNode());
    api.on('slidesInView', note);
    return () => {
      observer.disconnect();
      api.off('slidesInView', note);
    };
  }, [api, dishes]);

  // Somebody who comes back: the dishes this browser did not show yet go first.
  useEffect(() => {
    const seen = new Set(readSeen());
    if (!first.dishes.some(({ slug }) => seen.has(slug))) return;
    void load().then((more) => {
      const box = row.current?.getBoundingClientRect();
      if (!box) return;
      const outOfView = box.top >= window.innerHeight - PEEK_PX || box.bottom <= 0;
      setDishes((now) => (outOfView ? unseenFirst(joined(now, more), seen) : joined(now, more)));
    });
  }, [first, load]);

  useEffect(() => {
    if (!api) return;
    const more = async () => {
      // The cards of the stop it is at: `slidesInView` is still that of the last one while it moves.
      const last = Math.max(...(api.internalEngine().slideRegistry[api.selectedScrollSnap()] ?? [0]));
      if (last + AHEAD < dishes.length) return;
      const batch = await load();
      if (batch.length === 0) return;
      whenStill(api, () => {
        setDishes((now) => joined(now, batch));
        if (moved.current) track({ name: 'rare_more', params: { shown: dishes.length + batch.length } });
      });
    };
    const onSelect = () => {
      moved.current = true;
      void more();
    };
    // Once it is on the screen it already has where to go.
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && void more());
    observer.observe(api.rootNode());
    api.on('select', onSelect);
    return () => {
      observer.disconnect();
      api.off('select', onSelect);
    };
  }, [api, dishes.length, load]);

  return (
    <div ref={row}>
      <Carousel opts={OPTIONS} setApi={setApi} aria-label={label} className="-mx-4 sm:mx-0">
        <CarouselContent
          viewportClassName="pt-1 pb-2"
          // On phones the row bleeds to both edges, and its first and last cards stop at the page's 16 px.
          className="ml-1 sm:-ml-3"
        >
          {dishes.map((dish, index) => (
            <CarouselItem key={dish.slug} aria-label={dish.name} className="w-[44vw] max-w-60 basis-auto pl-3 last:mr-5 sm:w-56 sm:last:mr-0 sm:max-w-none lg:w-auto lg:basis-1/4">
              <div className={index >= RARE_BATCH ? 'h-full animate-in duration-300 fade-in-0' : 'h-full'}>
                <DishCard dish={dish} priority={index < 2} prefetch={false} />
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <div className="mt-3 hidden justify-end gap-2 sm:flex">
          <CarouselPrevious size="icon" className="static my-0 size-10" aria-label="Platos anteriores" />
          <CarouselNext size="icon" className="static my-0 size-10" aria-label="Más platos exóticos" />
        </div>
      </Carousel>
    </div>
  );
}
