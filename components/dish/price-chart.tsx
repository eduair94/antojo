'use client';

import { useId, useRef, useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { price } from '@/lib/format';
import { filled, handlesOf, middleOf, rangeAfter, type PriceRange, type PriceSpread } from '@/lib/price-spread';
import { cn } from '@/lib/utils';
import { useOfferFilters } from './offer-filters';

/** "Entre $600 y $800", "Desde $600", "Hasta $800". */
function rangeWords({ min, max }: PriceRange): string {
  if (min && max) return `Entre ${price(min)} y ${price(max)}`;
  return min ? `Desde ${price(min)}` : `Hasta ${price(max)}`;
}

/** What most places charge, for a range that cuts nothing. */
function usualWords({ low, high }: PriceSpread): string {
  return low < high ? `La mitad cobra entre ${price(low)} y ${price(high)}` : `Lo más común es ${price(low)}`;
}

/**
 * How many places charge each price, over the two handles that cut the list by
 * it (after "Range Histogram" of Tinkerers Labs, 21st.dev, on our own slider).
 * With nothing chosen, the dark bars are the half of the places in the middle.
 * The places in a range are counted by the list alone: it also takes in a place
 * whose dearer variants fit, and the bars hold one price per place.
 * The list changes when a handle is let go, not on every pixel: each change is
 * written in the URL, and Safari refuses more than 100 in 30 seconds.
 */
export function PriceChart({ spread, className }: { spread: PriceSpread; className?: string }) {
  const id = useId();
  const { filters, setFilters } = useOfferFilters();
  const [moving, setMoving] = useState<[number, number] | null>(null);
  // Set while a finger or the mouse holds the slider. Radix reports a key's change after its commit, and no commit at all when the gesture is cancelled or ends where it began.
  const held = useRef(false);
  const range: PriceRange = moving ? rangeAfter(spread, filters, moving) : { min: filters.min, max: filters.max };
  const handles = moving ?? handlesOf(spread, range);
  const whole = !range.min && !range.max;
  const [low, high] = whole ? middleOf(spread) : [range.min ?? spread.from, range.max ?? spread.to];
  const [lowest, dearest] = [spread.prices[0], spread.prices[spread.prices.length - 1]];
  const apply = (next: [number, number]) => setFilters((current) => ({ ...current, ...rangeAfter(spread, current, next) }));
  const letGo = () => {
    held.current = false;
    setMoving(null);
  };
  const tallest = Math.max(...spread.bars.map((bar) => bar.places));

  return (
    <div role="group" aria-labelledby={`${id}-title`} className={cn('flex flex-col justify-between gap-3', className)}>
      <p id={`${id}-title`} className="tabular font-semibold">
        {whole ? usualWords(spread) : rangeWords(range)}
      </p>
      <div>
        {/* As wide as the path of the handles' centres, so a bar stands over its price. */}
        <div className="flex h-14 items-end gap-0.5 px-3" aria-hidden="true">
          {spread.bars.map((bar) => {
            const part = filled(bar, low, high);
            return (
              <span
                key={bar.start}
                className="relative min-w-0 flex-1 overflow-hidden rounded-t-sm bg-muted-foreground/25"
                style={{ height: bar.places === 0 ? 0 : `max(3px, ${(bar.places / tallest) * 100}%)` }}
              >
                {part.width > 0 ? <span className="absolute inset-y-0 bg-primary" style={{ left: `${part.left}%`, width: `${part.width}%` }} /> : null}
              </span>
            );
          })}
        </div>
        <Slider
          value={handles}
          min={spread.from}
          max={spread.to}
          step={spread.step}
          minStepsBetweenThumbs={1}
          onPointerDown={() => {
            held.current = true;
          }}
          onPointerCancel={letGo}
          onLostPointerCapture={letGo}
          onValueChange={([from, to]) => (held.current ? setMoving([from, to]) : apply([from, to]))}
          onValueCommit={([from, to]) => {
            if (held.current) apply([from, to]);
          }}
          thumbLabels={['Precio mínimo', 'Precio máximo']}
          valueText={(_, index) => price(index === 0 ? (range.min ?? lowest) : (range.max ?? dearest))}
          // The bars are part of the slider: a tap on one brings the nearest handle. A finger going up or down still scrolls the page.
          className="-mt-3 h-6 touch-pan-y before:absolute before:inset-x-0 before:bottom-full before:h-11 before:content-['']"
          thumbClassName="size-6 border-2 border-primary bg-card shadow-sm after:-inset-2.5"
        />
      </div>
      <div className="tabular flex min-h-6 items-center justify-between gap-3 text-sm">
        <span className={cn('font-semibold', !range.min && 'text-ember')}>{price(range.min ?? lowest)}</span>
        {whole ? (
          <span className="text-center text-muted-foreground">Mové los extremos para filtrar</span>
        ) : (
          <button
            type="button"
            onClick={() => setFilters((current) => ({ ...current, min: undefined, max: undefined }))}
            className="-my-2 inline-flex h-10 items-center rounded-lg px-3 font-medium underline underline-offset-4 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Ver todos los precios
          </button>
        )}
        <span className="font-semibold">{price(range.max ?? dearest)}</span>
      </div>
    </div>
  );
}
