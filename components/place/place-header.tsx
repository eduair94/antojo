import { Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { count } from '@/lib/format';
import { PlaceLogo } from './place-logo';

export interface PlaceFact {
  label: string;
  value: ReactNode;
  /** Where the fact comes from, when it is not the page's main source. */
  source?: string;
  /** Anchor for links that point at this fact. */
  id?: string;
}

/**
 * The card a place's page opens with (/local and /restaurante): who it is on
 * the left (logo, name, address, ratings, phone, rankings), its facts as
 * label and value rows on the right. Under `lg` the facts go below, their
 * values on the name's left edge (label column = the logo's width); on a
 * phone each label sits over its value. `children` close the card.
 */
export function PlaceHeader({
  name,
  logo,
  category,
  address,
  ratings,
  contact,
  facts,
  children,
}: {
  name: string;
  logo?: string | null;
  category?: string;
  address?: ReactNode;
  ratings?: ReactNode;
  /** The phone and the rankings, side by side where they fit. */
  contact?: ReactNode;
  facts: readonly PlaceFact[];
  children?: ReactNode;
}) {
  return (
    <header className="mb-8 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:gap-8">
        <div className="flex min-w-0 flex-1 items-start gap-4 sm:gap-5">
          {logo ? <PlaceLogo src={logo} /> : null}
          <div className="min-w-0 space-y-1">
            {category ? <p className="text-sm font-medium text-primary">{category}</p> : null}
            <h1 className="text-2xl leading-tight font-extrabold tracking-tight break-words sm:text-3xl">{name}</h1>
            {address ? <div className="text-muted-foreground">{address}</div> : null}
            {ratings}
            {contact ? <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 empty:hidden sm:pt-2">{contact}</div> : null}
          </div>
        </div>

        {facts.length ? (
          <dl className="space-y-4 sm:space-y-3 lg:w-[26rem] lg:shrink-0 lg:border-l lg:border-border lg:pl-8">
            {facts.map(({ label, value, source, id }) => (
              <div
                key={label}
                id={id}
                className="scroll-mt-24 sm:grid sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:items-baseline sm:gap-x-5 lg:scroll-mt-32 lg:grid-cols-[6.5rem_minmax(0,1fr)] lg:gap-x-4"
              >
                <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {label}
                  {source ? (
                    <span className="tracking-normal normal-case sm:block">
                      <span className="sm:hidden"> · </span>
                      {source}
                    </span>
                  ) : null}
                </dt>
                <dd className="mt-0.5 break-words sm:mt-0">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {children}
    </header>
  );
}

/** "★ 4,5 / 5 · 648 opiniones" and where the rating comes from. */
export function PlaceRating({ value, ratings, source }: { value: number; ratings: number | null | undefined; source: ReactNode }) {
  return (
    <p className="tabular flex flex-wrap items-center gap-x-1 text-sm">
      <Star className="size-4 fill-gilt text-gilt" aria-hidden="true" />
      <span>
        {value.toLocaleString('es-UY', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 5{ratings ? ` · ${count(ratings)} opiniones` : ''}
      </span>
      <span className="text-muted-foreground">{source}</span>
    </p>
  );
}

/** A week's opening hours: the days in one column, their times in the other. */
export function HoursTable({ rows }: { rows: readonly { days: string; times: string }[] }) {
  return (
    <span className="tabular grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
      {rows.map(({ days, times }, index) => (
        <span key={index} className="contents">
          <span>
            {days}
            <span className="sr-only">:</span>
          </span>
          <span className={times === 'Cerrado' ? 'text-muted-foreground' : undefined}>{times}</span>
        </span>
      ))}
    </span>
  );
}
