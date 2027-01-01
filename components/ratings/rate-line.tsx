'use client';

import { useState } from 'react';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { triedStore } from '@/components/my-tops/tried-store';
import { track } from '@/lib/analytics';
import type { NewFavorite } from '@/lib/favorites';
import { MIN_VOTES, RATINGS, summaryText, type Rating } from '@/lib/ratings';
import { hasItem, putItem } from '@/lib/saved-list';
import { MAX_TRIED, type NewTried } from '@/lib/tried';
import { cn } from '@/lib/utils';
import { FACES } from './faces';
import { rate, useOwnRating, useRatingProblem, useRatingResult } from './rating-store';

/**
 * How was it? Three faces, one tap, no form and no account (lib/ratings.ts).
 * Another face changes it and the same one takes it back. What was rated was
 * eaten, so its dish is marked as "Lo probé". The heart comes with the faces,
 * or only once they liked it where the page already shows one (`heart="after"`).
 */
export function RateLine({
  favorite,
  tried,
  heart = 'always',
  from,
  className,
}: {
  /** The line, as the heart saves it: its id is the one that is rated. */
  favorite: NewFavorite;
  /** The dish of the line, when it has a page. */
  tried?: NewTried;
  heart?: 'always' | 'after';
  from: 'quick_view' | 'menu';
  className?: string;
}) {
  const line = favorite.id;
  const own = useOwnRating(line);
  const result = useRatingResult(line);
  const problem = useRatingProblem(line);
  // Only the face just tapped jumps, not the one that was chosen on another day.
  const [tapped, setTapped] = useState<Rating | null>(null);

  const choose = (value: Rating) => {
    const next = own === value ? null : value;
    rate(line, next);
    setTapped(next);
    if (next && tried && !hasItem(triedStore.get(), tried.id)) triedStore.set(putItem(triedStore.get(), { ...tried, savedAt: Date.now() }, MAX_TRIED));
    track({ name: 'rating', params: { rating: next ? RATINGS[next - 1].slug : 'none', from } });
  };

  const showHeart = heart === 'always' || (own ?? 0) >= 2;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <p className="font-medium">{own ? 'Tu calificación' : '¿Lo probaste? ¿Qué tal estuvo?'}</p>
      <div role="group" aria-label={`Calificar ${favorite.name}`} className="grid grid-cols-3 gap-2">
        {RATINGS.map(({ value, label }) => {
          const { icon: Icon, chosen } = FACES[value];
          const on = own === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => choose(value)}
              className={cn(
                'group/face flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-center text-sm leading-tight font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                on ? chosen : 'border-border bg-background hover:border-primary/40 hover:bg-muted',
              )}
            >
              <Icon
                className={cn('size-7 transition-transform duration-200 group-hover/face:scale-110', on && tapped === value && 'animate-pop')}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              {label}
            </button>
          );
        })}
      </div>
      <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2', !own && !problem && !result && !showHeart && 'sr-only')}>
        <p role="status" className={cn('min-w-0 flex-1 text-sm', problem ? 'font-medium text-destructive' : 'text-muted-foreground')}>
          {problem ?? (result ? `${summaryText(result)}.` : own ? `¡Gracias! Mostramos el resultado desde ${MIN_VOTES} calificaciones.` : '')}
        </p>
        {showHeart ? <FavoriteButton favorite={favorite} variant="label" /> : null}
      </div>
    </div>
  );
}
