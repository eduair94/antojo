'use client';

import { ChevronRight, Heart, Undo2 } from 'lucide-react';
import { DietTags } from '@/components/dish/diet-tags';
import { useFavorites } from '@/components/favorites/favorite-store';
import { Button } from '@/components/ui/button';
import { isFavorite, MAX_FAVORITES } from '@/lib/favorites';
import { count } from '@/lib/format';
import type { PreviewCard } from '@/lib/preview';
import { GoLink } from './go-link';
import { PhotoInitial, PreviewPhoto } from './preview-photos';
import type { QuickViewState } from './use-quick-view';

function Chosen({ card, onGo }: { card: PreviewCard; onGo: (leaves: boolean) => void }) {
  const image = card.photos[0] ?? card.favorite.image;
  return (
    <li>
      <GoLink href={card.href} onGo={onGo} className="flex min-h-16 items-center gap-3 px-3 py-2 outline-none hover:bg-muted focus-visible:bg-muted">
        {image ? (
          <PreviewPhoto src={image} width={64} className="size-12 shrink-0 rounded-lg" />
        ) : (
          <PhotoInitial name={card.title} className="size-12 shrink-0 rounded-lg text-xl" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-foreground">{card.title}</span>
          <span className="tabular block truncate text-sm text-muted-foreground">{[card.price, card.subtitle, card.facts[0]].filter(Boolean).join(' · ')}</span>
          <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs empty:hidden">
            <DietTags line={card.diets} />
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </GoLink>
    </li>
  );
}

/** What was chosen in the deck, to go on to one of them; at its end, and whenever the counter in the header is tapped. */
export function DeckSummary({ view }: { view: QuickViewState }) {
  const { chosen, left, passedCount } = view;
  const book = useFavorites();
  const unsaved = chosen.some((card) => !isFavorite(book, card.id));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6">
      <div className="mx-auto max-w-md space-y-5">
        <div className="space-y-1">
          <h3 className="font-heading text-2xl font-bold text-foreground">
            {chosen.length === 0 ? 'Nada te tentó todavía' : chosen.length === 1 ? 'Te tentó uno' : `Te tentaron ${count(chosen.length)}`}
          </h3>
          <p className="text-base text-muted-foreground">
            {chosen.length === 0
              ? 'Lo que mandes a la derecha queda acá y en tus favoritos.'
              : unsaved && book.items.length >= MAX_FAVORITES
                ? `Tus favoritos están llenos (${MAX_FAVORITES}): algunos quedan solo en esta lista.`
                : 'Ya están en tus favoritos. Tocá uno para ver dónde y cuánto.'}
          </p>
        </div>
        {chosen.length > 0 ? (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label="Lo que te tentó">
            {chosen.map((card) => (
              <Chosen key={card.id} card={card} onGo={(leaves) => view.go('chosen', leaves)} />
            ))}
          </ul>
        ) : null}
        <div className="flex flex-col gap-2">
          {left > 0 ? (
            <Button size="lg" onClick={() => view.resume()}>
              Seguir eligiendo ({count(left)})
            </Button>
          ) : null}
          {passedCount > 0 ? (
            <Button size="lg" variant="outline" onClick={() => view.resume(true)}>
              Ver de nuevo los que pasaste ({count(passedCount)})
            </Button>
          ) : null}
          {chosen.length > 0 ? (
            <Button size="lg" variant="outline" asChild>
              <GoLink href="/favoritos" onGo={(leaves) => view.go('chosen', leaves)}>
                <Heart aria-hidden="true" />
                Ver mis favoritos
              </GoLink>
            </Button>
          ) : null}
          {view.canUndo ? (
            <Button size="lg" variant="ghost" onClick={view.undo}>
              <Undo2 aria-hidden="true" />
              Deshacer la última
            </Button>
          ) : null}
          <Button size="lg" variant="ghost" onClick={view.close}>
            Volver a la lista
          </Button>
        </div>
      </div>
    </div>
  );
}
