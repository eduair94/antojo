'use client';

import { GalleryHorizontalEnd } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** The lists on the page that can be gone through as a deck, by name. */
const decks = new Map<string, (element: HTMLElement) => void>();

export function offerDeck(list: string, open: (element: HTMLElement) => void): () => void {
  decks.set(list, open);
  return () => {
    if (decks.get(list) === open) decks.delete(list);
  };
}

/**
 * Opens a list as a deck of cards. `list`: the name its previews were given, so the button can stand in the heading
 * above it; `onOpen` instead, for a list that keeps its own quick view.
 */
export function DeckButton({ className, ...to }: { className?: string } & ({ list: string } | { onOpen: (element: HTMLElement) => void })) {
  return (
    <Button variant="outline" aria-haspopup="dialog" className={className} onClick={(event) => ('list' in to ? decks.get(to.list) : to.onOpen)?.(event.currentTarget)}>
      <GalleryHorizontalEnd aria-hidden="true" />
      {/* Short on a phone, where it shares its line with the switch of views. */}
      <span className="sm:hidden">Deslizar</span>
      <span className="max-sm:hidden">Elegir deslizando</span>
    </Button>
  );
}
