'use client';

import { track } from '@/lib/analytics';
import { addFavorite, removeFavorite, type NewFavorite } from '@/lib/favorites';
import { favoriteStore } from './favorite-store';

/** Saves something or takes it out, and counts it: what the heart and the deck do alike. */
export function keepFavorite(favorite: NewFavorite, keep: boolean): void {
  const book = favoriteStore.get();
  favoriteStore.set(keep ? addFavorite(book, { ...favorite, savedAt: Date.now() }) : removeFavorite(book, favorite.id));
  track({ name: 'favorite', params: { kind: favorite.kind, action: keep ? 'add' : 'remove' } });
}
