'use client';

import { daysFrom, WEEK } from '@/lib/card-places';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * "¿Qué día?": a bank's discount holds on some days, so the week from today on
 * is laid out with how many places each day has for the cards chosen. `today`
 * is null until the browser says which day it is (the page is cached).
 */
export function DayStrip({ counts, day, today, onChange }: { counts: readonly number[] | null; day?: number; today: number | null; onChange: (day?: number) => void }) {
  const cell = (key: number, short: string, long: string) => {
    const on = (day ?? 0) === key;
    const places = counts?.[key];
    return (
      <button
        key={key}
        type="button"
        aria-pressed={on}
        onClick={() => onChange(key || undefined)}
        className={cn(
          'flex h-12 min-w-0 flex-col items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
          on ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
        )}
      >
        <span aria-hidden="true" className="text-sm leading-tight font-semibold">
          {short}
        </span>
        <span aria-hidden="true" className={cn('tabular min-h-4 text-xs leading-4', on ? 'text-primary-foreground' : 'text-muted-foreground')}>
          {places == null ? '' : count(places)}
        </span>
        <span className="sr-only">
          {long}
          {places == null ? '' : `: ${count(places)} lugares`}
        </span>
      </button>
    );
  };

  return (
    <section aria-labelledby="que-dia" className="min-w-0">
      <div className="flex h-10 items-center justify-between gap-3">
        <h2 id="que-dia" className="text-base font-bold">
          ¿Qué día?
        </h2>
        <p className="text-sm text-muted-foreground">Lugares con descuento</p>
      </div>
      <div role="group" aria-labelledby="que-dia" className="grid grid-cols-8 gap-0.5 rounded-xl border border-border bg-card p-0.5">
        {cell(0, 'Todos', 'Cualquier día')}
        {daysFrom(today ?? 1).map((key) => cell(key, key === today ? 'Hoy' : WEEK[key - 1].slice(0, 3), key === today ? `Hoy, ${WEEK[key - 1]}` : WEEK[key - 1]))}
      </div>
    </section>
  );
}
