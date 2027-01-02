'use client';

import { ChevronRight } from 'lucide-react';
import { RarityBadge } from '@/components/dish/dish-badges';
import { AskChip, DietTags } from '@/components/dish/diet-tags';
import { DishChannels } from '@/components/dish/dish-channels';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { toAsk } from '@/lib/diet-fit';
import { count, price } from '@/lib/format';
import { CHEAPEST_SHOWN, dishCard, dishOrigin, dishPeekUrl, dishPhotos, dishPricesUrl, type DishPeek, type DishPrices, type PreviewDish } from '@/lib/preview';
import type { DietSlug } from '@/lib/taxonomy/schema';
import { GoLink } from './go-link';
import { PreviewPhotos } from './preview-photos';
import { QuickViewPage } from './quick-view';
import { usePeek } from './use-peek';

/** The prices are as many catalog reads as the dish's page: only for a dish that is looked at, not for one stepped over. */
const PRICES_DELAY_MS = 400;

/** The three cheapest places, each leading to its page; the box keeps its height from the start. */
function Cheapest({ dish, onPlace }: { dish: PreviewDish; onPlace: (leaves: boolean) => void }) {
  const { data, failed } = usePeek<DishPrices>(dishPricesUrl(dish), PRICES_DELAY_MS);
  if (failed || data?.lines.length === 0) return null;
  return (
    <section aria-label="Dónde sale menos" className="space-y-2">
      <h3 className="text-base font-bold text-foreground">Dónde sale menos{data ? `, ${data.scope}` : ''}</h3>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-busy={!data}>
        {data
          ? data.lines.map((line) => (
              <li key={line.key}>
                <GoLink href={line.href} onGo={onPlace} className="flex min-h-16 items-center gap-3 px-3 py-2 outline-none hover:bg-muted focus-visible:bg-muted">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium text-foreground">{line.vendor ?? 'Local sin nombre'}</span>
                    <span className="block truncate text-sm text-muted-foreground">{[line.product, line.where].filter(Boolean).join(' · ')}</span>
                    <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs empty:hidden">
                      <DietTags line={line.gluten} />
                    </span>
                  </span>
                  <span className="tabular shrink-0 text-right">
                    <span className="block text-lg leading-tight font-bold text-foreground">{price(line.price)}</span>
                    {line.own ? <span className="block text-xs text-muted-foreground">en su carta</span> : null}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </GoLink>
              </li>
            ))
          : Array.from({ length: Math.min(CHEAPEST_SHOWN, dish.vendors) }, (_, index) => (
              <li key={index} className="flex h-16 items-center justify-between gap-3 px-3">
                <span className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="h-3 w-4/5" />
                </span>
                <Skeleton className="h-5 w-14" />
              </li>
            ))}
      </ul>
    </section>
  );
}

/** A dish before its page: what it is, what it costs and where it costs least. */
export function DishPage({ dish, diets = [], onPlace }: { dish: PreviewDish; diets?: readonly DietSlug[]; onPlace: (leaves: boolean) => void }) {
  const { data, failed } = usePeek<DishPeek>(dishPeekUrl(dish.slug));
  const origin = dishOrigin(dish);
  const doubts = toAsk(dish, diets);
  return (
    <QuickViewPage
      media={
        <PreviewPhotos photos={dishPhotos(dish, data?.photos)} name={dish.name}>
          <RarityBadge rarity={dish.rarity} className="absolute bottom-3 left-3 shadow-sm" />
        </PreviewPhotos>
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <DialogTitle className="font-heading text-2xl leading-tight font-bold break-words text-foreground">{dish.name}</DialogTitle>
          {origin ? <p className="text-base leading-snug text-muted-foreground">{origin}</p> : null}
        </div>
        <FavoriteButton favorite={dishCard(dish).favorite} />
      </div>

      {dish.median != null ? (
        <p className="tabular">
          <span className="block text-3xl leading-tight font-bold text-foreground">{price(dish.median)}</span>
          <span className="block text-sm text-muted-foreground">
            precio mediano en {count(dish.vendors)} {dish.vendors === 1 ? 'lugar' : 'lugares'} de Uruguay
          </span>
        </p>
      ) : (
        <p className="text-base text-muted-foreground">
          {dish.vendors > 0 ? `En ${count(dish.vendors)} ${dish.vendors === 1 ? 'lugar' : 'lugares'} de Uruguay` : 'Hay quien lo hace, sin precio publicado.'}
        </p>
      )}

      <DishChannels dish={dish} className="text-sm" />
      {/* Room for three lines, two on a wide screen: 99 % of the descriptions have 118 characters or fewer, so nothing under it moves when it arrives. */}
      <DialogDescription asChild>
        <div className={failed ? 'sr-only' : 'min-h-18 text-base leading-6 text-foreground md:min-h-12'} aria-busy={!data && !failed}>
          {data ? (
            data.summary
          ) : failed ? (
            dish.name
          ) : (
            <span className="block space-y-2 pt-1">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-2/3 md:hidden" />
            </span>
          )}
        </div>
      </DialogDescription>

      {doubts.length > 0 ? <AskChip diets={doubts} className="self-start" /> : null}
      {/* Not in a list by diet: these are the cheapest of all its lines, and a gluten-free pizza is not the cheapest pizza. */}
      {dish.vendors > 0 && diets.length === 0 ? <Cheapest dish={dish} onPlace={onPlace} /> : null}
    </QuickViewPage>
  );
}
