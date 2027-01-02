'use client';

import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import { DishPreviews } from '@/components/preview/previews';
import { DishCard, type DishCardData } from './dish-card';

/** How far the first card sits from the screen edge on phones, where the rail bleeds to both edges (the page's px-4). */
const PHONE_INSET = 16;
/** The gap between cards: each slide's left padding (pl-3), which Embla counts as part of the slide. */
const GAP = 12;

/**
 * Phones and tablets: one endless row (the last dish is followed by the
 * first again), swiped or dragged sideways; a vertical swipe still scrolls
 * the page. Large screens: Embla switches off and the same list is a grid.
 */
const RAIL_OPTIONS = {
  loop: true,
  align: () => PHONE_INSET + GAP,
  breakpoints: {
    '(min-width: 640px)': { align: 'start' as const },
    '(min-width: 1024px)': { active: false },
  },
};

export function DishRail({ dishes, label, headingLevel, priorityCount = 0 }: { dishes: DishCardData[]; label: string; headingLevel?: 'h2' | 'h3'; priorityCount?: number }) {
  return (
    // Around the carousel, not in it: its arrow keys must not turn the row behind the quick view.
    <DishPreviews dishes={dishes}>
      <Carousel opts={RAIL_OPTIONS} aria-label={label} className="-mx-4 sm:mx-0">
        <CarouselContent
          viewportClassName="pt-1 pb-2 lg:overflow-visible lg:p-0"
          // Before Embla starts, the server HTML already sits where the phone inset puts it, so nothing jumps on load.
          className="-ml-3 max-sm:[transform:translate3d(16px,0,0)] lg:ml-0 lg:grid lg:grid-cols-4 lg:gap-4"
        >
          {dishes.map((dish, index) => (
            <CarouselItem key={dish.slug} aria-label={`${index + 1} de ${dishes.length}`} className="w-[44vw] max-w-60 basis-auto pl-3 sm:w-56 lg:w-auto lg:max-w-none lg:pl-0">
              <DishCard dish={dish} headingLevel={headingLevel} priority={index < priorityCount} />
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>
    </DishPreviews>
  );
}
