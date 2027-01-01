'use client';

import { Heart } from 'lucide-react';
import { useState } from 'react';
import { offerSignIn } from '@/components/auth/ask-sign-in';
import { offerFollow } from '@/components/follow/follow-notice-bus';
import { track } from '@/lib/analytics';
import { addFavorite, isFavorite, removeFavorite, type NewFavorite } from '@/lib/favorites';
import { cn } from '@/lib/utils';
import { favoriteStore, useFavorites } from './favorite-store';

/**
 * The heart that saves a place, a menu line or a dish, as on the delivery
 * apps. `photo` is the round one over a card's photo; `label` says "Guardar".
 * No account needed: it is saved here first, and then the sign-in prompt offers
 * to keep it in one (not again for days after a "no").
 */
export function FavoriteButton({
  favorite,
  variant = 'icon',
  onRemove,
  className,
}: {
  favorite: NewFavorite;
  variant?: 'icon' | 'photo' | 'label';
  /** Told when this heart takes it out, so a list can offer it back. */
  onRemove?: () => void;
  className?: string;
}) {
  const saved = isFavorite(useFavorites(), favorite.id);
  // Only the one just tapped jumps, not every heart of a page that opens.
  const [tapped, setTapped] = useState(false);
  const toggle = () => {
    setTapped(true);
    const book = favoriteStore.get();
    favoriteStore.set(saved ? removeFavorite(book, favorite.id) : addFavorite(book, { ...favorite, savedAt: Date.now() }));
    if (saved) onRemove?.();
    else {
      // Without an account the first asks for one; with one the second offers the notices. Never both.
      void offerSignIn('favorite');
      void offerFollow(favorite);
    }
    track({ name: 'favorite', params: { kind: favorite.kind, action: saved ? 'remove' : 'add' } });
  };
  const title = favorite.kind === 'linea' && favorite.detail ? `${favorite.name} de ${favorite.detail}` : favorite.name;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={saved}
      aria-label={`Guardar ${title} en favoritos`}
      className={cn(
        'inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        variant === 'label' ? 'border border-border bg-background px-3.5 hover:bg-muted' : 'w-10',
        variant === 'icon' && 'border border-border bg-background hover:bg-muted',
        variant === 'photo' && 'bg-card text-foreground shadow-sm hover:bg-muted',
        className,
      )}
    >
      <Heart className={cn('size-5', saved && 'fill-ember text-ember', saved && tapped && 'animate-pop')} aria-hidden="true" />
      {variant === 'label' ? <span aria-hidden="true">{saved ? 'Guardado' : 'Guardar'}</span> : null}
    </button>
  );
}
