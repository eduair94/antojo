'use client';

import { useId, useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { price } from '@/lib/format';
import { filled, handlesOf, rangeOfHandles, type PriceRange, type PriceSpread } from '@/lib/price-spread';
import { cn } from '@/lib/utils';
import { useOfferFilters } from './offer-filters';

/** "Entre $600 y $800", "Desde $600", "Hasta $800". */
function rangeWords({ min, max }: PriceRange): string {
  if (min && max) return `Entre ${price(min)} y ${price(max)}`;
  return min ? `Desde ${price(min)}` : `Hasta ${price(max)}`;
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
  const range: PriceRange = moving ? rangeOfHandles(spread, moving) : { min: filters.min, max: filters.max };
  const handles = moving ?? handlesOf(spread, range);
  const whole = !range.min && !range.max;
  const [low, high] = whole ? [spread.low, spread.high] : handles;
  const tallest = Math.max(...spread.bars.map((bar) => bar.places));

  return (
    <div role="group" aria-labelledby={`${id}-title`} className={cn('flex flex-col justify-between gap-3', className)}>
      <p id={`${id}-title`} className="tabular font-semibold">
        {whole ? `La mitad cobra entre ${price(spread.low)} y ${price(spread.high)}` : rangeWords(range)}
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
          onValueChange={([from, to]) => setMoving([from, to])}
          onValueCommit={([from, to]) => {
            setFilters((current) => ({ ...current, ...rangeOfHandles(spread, [from, to]) }));
            setMoving(null);
          }}
          thumbLabels={['Precio mínimo', 'Precio máximo']}
          valueText={price}
          // The bars are part of the slider: a tap on one brings the nearest handle. A finger going up or down still scrolls the page.
          className="-mt-3 h-6 touch-pan-y before:absolute before:inset-x-0 before:bottom-full before:h-11 before:content-['']"
          thumbClassName="size-6 border-2 border-primary bg-card shadow-sm after:-inset-2.5"
        />
      </div>
      <div className="tabular flex min-h-6 items-center justify-between gap-3 text-sm">
        <span className={cn('font-semibold', !range.min && 'text-ember')}>{price(range.min ?? spread.prices[0])}</span>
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
        <span className="font-semibold">{price(range.max ?? spread.prices[spread.prices.length - 1])}</span>
      </div>
    </div>
  );
}
