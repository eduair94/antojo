'use client';

import { X } from 'lucide-react';
import { DietTags } from '@/components/dish/diet-tags';
import { OfferPhoto, OfferPrice } from '@/components/dish/offer-parts';
import { Button } from '@/components/ui/button';
import { rowFavorite } from '@/lib/favorites';
import type { OfferRow } from '@/lib/offer-table';
import { cn } from '@/lib/utils';

interface Props {
  row: OfferRow;
  /** Its street, and how far it is. */
  place: string | null;
}

function Line({ row, place }: Props) {
  return (
    <>
      <OfferPhoto row={row} width={80} className="size-20 shrink-0 self-start rounded-lg" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block font-heading text-base leading-snug font-bold">{row.vendor ?? 'Local sin nombre'}</span>
        <span className="line-clamp-1 block text-sm text-muted-foreground">{row.product}</span>
        {place ? <span className="line-clamp-1 block text-sm text-muted-foreground">{place}</span> : null}
        <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground empty:hidden">
          <DietTags line={row} />
        </span>
      </span>
    </>
  );
}

/** The place tapped on the map, at its foot: what it is, its price, and the way to the quick view, where one orders. `others`: places at the same point, under this one. */
export function MapCard({ row, place, others, onOpen, onClose }: Props & { others: number; onOpen: (element: HTMLElement) => void; onClose: () => void }) {
  return (
    <article className="relative w-full overflow-hidden rounded-2xl border border-border bg-card shadow-lg sm:max-w-md">
      <button
        type="button"
        data-preview-id={rowFavorite(row).id}
        aria-haspopup="dialog"
        onClick={(event) => onOpen(event.currentTarget)}
        className="flex w-full flex-col gap-2 p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset"
      >
        {/* Room for the button that closes it. */}
        <span className="flex w-full gap-3 pr-9">
          <Line row={row} place={place} />
        </span>
        <span className="flex w-full items-end justify-between gap-3">
          <OfferPrice row={row} />
          <span className="inline-flex h-10 items-center rounded-lg bg-ember px-4 text-sm font-medium text-ember-foreground">Ver y pedir</span>
        </span>
        {others > 0 ? (
          <span className="block text-xs text-muted-foreground">{others === 1 ? 'Hay otro lugar' : `Hay ${others} lugares más`} en este punto: tocalo de nuevo para verlo.</span>
        ) : null}
      </button>
      <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={onClose} className="absolute top-1 right-1 size-10">
        <X aria-hidden="true" />
      </Button>
    </article>
  );
}

/** One place of the list beside the map. Pointing at it lights its pin. */
export function MapListItem({ row, place, selected, onHover, onPick }: Props & { selected: boolean; onHover: (on: boolean) => void; onPick: (element: HTMLElement) => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={(event) => onPick(event.currentTarget)}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      className={cn(
        'flex w-full gap-3 rounded-xl border bg-card p-3 text-left transition-colors outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50',
        selected ? 'border-ember ring-1 ring-ember' : 'border-border',
      )}
    >
      <Line row={row} place={place} />
      <OfferPrice row={row} className="shrink-0 text-right" />
    </button>
  );
}
