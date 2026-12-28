'use client';

import { createSavedStore, useSaved } from '@/components/saved/saved-store';
import { parseFavoriteBook, type Favorite, type FavoriteBook } from '@/lib/favorites';

/** The visitor's favorites, shared by every heart, the header's counter and /favoritos (components/saved keeps them here and in the account). */
export const favoriteStore = createSavedStore<Favorite>({ key: 'antojo:favoritos', collection: 'antojo_favorites', parse: parseFavoriteBook });

/** The list; empty on the server and on the first client render. */
export const useFavorites = (): FavoriteBook => useSaved(favoriteStore);
