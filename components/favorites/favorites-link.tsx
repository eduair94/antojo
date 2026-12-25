'use client';

import { Heart } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useFavorites } from './favorite-store';

/** The heart in the header: the visitor's list one tap away from every page, with how many it holds. */
export function FavoritesLink() {
  const saved = useFavorites().items.length;
  return (
    <Button variant="ghost" size="icon" asChild>
      <Link href="/favoritos" className="relative" aria-label={saved ? `Tus favoritos: ${saved}` : 'Tus favoritos'}>
        <Heart className="size-5" aria-hidden="true" />
        {saved ? (
          <span
            className="tabular absolute top-0 right-0 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-ember px-1 text-xs leading-none font-semibold text-ember-foreground"
            aria-hidden="true"
          >
            {saved}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
