'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, type CarouselApi } from '@/components/ui/carousel';
import { DeckButton } from '@/components/preview/deck-button';
import { DishPreviews } from '@/components/preview/previews';
import { Skeleton } from '@/components/ui/skeleton';
import { track } from '@/lib/analytics';
import { RARE_BATCH, addSeen, parseSeen, rareHref, unseenFirst, type RareBatch } from '@/lib/rare-rail';
import { DishCard, type DishCardData } from './dish-card';

const SEEN_KEY = 'antojo:raros';
/** A card's place in the row. */
const CARD = 'w-[44vw] max-w-60 basis-auto pl-3 last:mr-5 sm:w-56 sm:last:mr-0 sm:max-w-none lg:w-auto lg:basis-1/4';
/** The next batch is asked for when the end of the row is nearer than this: three turns of a large screen and some. */
const AHEAD_PX = 4000;
/** With only this much of the row peeking in at the bottom of the screen, its cards can still change places unnoticed. */
const PEEK_PX = 96;
/** In the quick view or the deck, the next batch is asked for when this many dishes are left. */
const AHEAD_CARDS = 5;
const DECK = 'platos-exoticos';

/**
 * From `sm` the row turns by screens, with arrows. On phones Embla is off and
 * the browser scrolls it: cards can then join a row that is moving, which
 * Embla would stop short, so a finger that never rests does not reach the end.
 */
const OPTIONS = { align: 'start' as const, active: false, breakpoints: { '(min-width: 640px)': { active: true, slidesToScroll: 'auto' as const } } };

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

/**
 * Runs once a turn of the row is over to the eye (its last pixel takes Embla
 * half a second more): new cards would stop it short. At once on phones,
 * where Embla does not move the row.
 */
function whenStill(api: NonNullable<CarouselApi>, run: () => void): void {
  const { dragHandler, location, target, options } = api.internalEngine();
  const still = () => !options.active || (!dragHandler.pointerDown() && Math.abs(target.get() - location.get()) < 1);
  if (still()) return run();
  const look = () => {
    if (!still()) return;
    api.off('scroll', look);
    api.off('settle', look);
    run();
  };
  api.on('scroll', look);
  api.on('settle', look);
}

/** The end of the row while there is more to come: a card on its way, or the button that asks for it again. */
function RowTail({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (failed) {
    return (
      <div className="flex h-full min-h-60 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-3 text-center">
        <p className="text-sm text-muted-foreground">No pudimos traer más platos.</p>
        <Button variant="outline" className="h-10" onClick={onRetry}>
          Reintentar
        </Button>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card" aria-hidden="true">
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="mt-auto h-4 w-2/3" />
      </div>
    </div>
  );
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
  const [ended, setEnded] = useState(first.next == null);
  const [failed, setFailed] = useState(false);
  /** Where the next batch starts; null after the last one. */
  const next = useRef(first.next);
  const loading = useRef(false);
  const tail = useRef<HTMLDivElement>(null);

  const load = useCallback(async (): Promise<DishCardData[]> => {
    if (next.current == null || loading.current) return [];
    loading.current = true;
    setFailed(false);
    try {
      const response = await fetch(rareHref(seed, next.current));
      // A page kept open for more than a week asks for an order that is gone: its row ends, and "Ver todos" is above it.
      if (!response.ok && response.status !== 400) throw new Error(String(response.status));
      const batch: RareBatch<DishCardData> = response.ok ? await response.json() : { dishes: [], next: null };
      next.current = batch.next;
      setEnded(batch.next == null);
      return batch.dishes;
    } catch {
      // `next` stays: coming back to the end of the row, or its button, asks again.
      setFailed(true);
      return [];
    } finally {
      loading.current = false;
    }
  }, [seed]);

  // What was on the screen counts as shown, not what was only loaded.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (cards) => {
        const shown = cards.flatMap(({ isIntersecting, target }) => (isIntersecting ? ((target as HTMLElement).dataset.dish ?? []) : []));
        if (shown.length > 0) remember(shown);
      },
      { threshold: 0.5 },
    );
    row.current?.querySelectorAll('[data-dish]').forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [dishes]);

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

  const more = useCallback(async () => {
    const batch = await load();
    if (!api || batch.length === 0) return;
    whenStill(api, () => {
      setDishes((now) => joined(now, batch));
      const moved = api.rootNode().scrollLeft > 0 || api.selectedScrollSnap() > 0;
      if (moved) track({ name: 'rare_more', params: { shown: dishes.length + batch.length } });
    });
  }, [api, dishes.length, load]);

  // Asks for more while the row is on the screen and its end is near; each batch that joins it looks again.
  useEffect(() => {
    if (!api || !tail.current) return;
    let onScreen = false;
    let nearEnd = false;
    const check = () => {
      if (onScreen && nearEnd) void more();
    };
    const screen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      check();
    });
    const end = new IntersectionObserver(
      ([entry]) => {
        nearEnd = entry.isIntersecting;
        check();
      },
      { root: api.rootNode(), rootMargin: `0px ${AHEAD_PX}px 0px 0px` },
    );
    screen.observe(api.rootNode());
    end.observe(tail.current);
    return () => {
      screen.disconnect();
      end.disconnect();
    };
  }, [api, more]);

  // A phone that turns sideways hands the row to Embla, which counts from an unscrolled one.
  useEffect(() => {
    if (!api) return;
    const reset = () => {
      if (api.internalEngine().options.active) api.rootNode().scrollLeft = 0;
    };
    api.on('reInit', reset);
    return () => {
      api.off('reInit', reset);
    };
  }, [api]);

  return (
    <div ref={row}>
      <DishPreviews
        dishes={dishes}
        name={DECK}
        onStep={(index) => {
          if (index >= dishes.length - AHEAD_CARDS) void more();
        }}
      >
        <Carousel opts={OPTIONS} setApi={setApi} aria-label={label} className="-mx-4 sm:mx-0">
          <CarouselContent
            viewportClassName="pt-1 pb-2 max-sm:no-scrollbar max-sm:overflow-x-auto max-sm:overscroll-x-contain"
            // On phones the row bleeds to both edges, and its first and last cards stop at the page's 16 px.
            className="ml-1 sm:-ml-3"
          >
            {dishes.map((dish, index) => (
              <CarouselItem key={dish.slug} data-dish={dish.slug} aria-label={dish.name} className={CARD}>
                <div className={index >= RARE_BATCH ? 'h-full animate-in duration-300 fade-in-0' : 'h-full'}>
                  <DishCard dish={dish} priority={index < 2} prefetch={false} />
                </div>
              </CarouselItem>
            ))}
            {ended ? null : (
              <CarouselItem key="tail" ref={tail} className={CARD}>
                <RowTail failed={failed} onRetry={() => void more()} />
              </CarouselItem>
            )}
          </CarouselContent>
          <div className="mt-3 flex items-center gap-2 max-sm:px-4">
            <DeckButton list={DECK} className="mr-auto max-sm:w-full" />
            <CarouselPrevious size="icon" className="static my-0 size-10 max-sm:hidden" aria-label="Platos anteriores" />
            <CarouselNext size="icon" className="static my-0 size-10 max-sm:hidden" aria-label="Más platos exóticos" />
          </div>
        </Carousel>
      </DishPreviews>
    </div>
  );
}
