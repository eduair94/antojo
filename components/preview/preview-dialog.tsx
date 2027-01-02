'use client';

import { ArrowRight } from 'lucide-react';
import { OfferPage } from '@/components/dish/offer-page';
import { Button } from '@/components/ui/button';
import { offerPlace } from '@/lib/offer-table';
import type { PreviewCard } from '@/lib/preview';
import { DishPage } from './dish-page';
import { GoLink } from './go-link';
import { PlacePage } from './place-page';
import type { PreviewList } from './previews';
import { QuickView } from './quick-view';
import type { QuickViewState } from './use-quick-view';

function Onward({ href, onGo, children }: { href: string; onGo: (leaves: boolean) => void; children: string }) {
  return (
    <Button asChild size="lg">
      <GoLink href={href} onGo={onGo}>
        {children}
        <ArrowRight aria-hidden="true" />
      </GoLink>
    </Button>
  );
}

/** The quick view of a list of dishes, places or menu lines (previews.tsx). */
export function PreviewDialog({ view, cards, list, back }: { view: QuickViewState; cards: readonly PreviewCard[]; list: PreviewList; back?: string }) {
  const { index } = view;
  const card = cards[index];
  const toPage = (leaves: boolean) => view.go('page', leaves);
  if (!card) return null;

  if (list.kind === 'plato') {
    const dish = list.items[index];
    return (
      <QuickView
        view={view}
        cards={cards}
        noun={dish.drinkType ? 'Bebida' : 'Plato'}
        page={<DishPage key={card.id} dish={dish} diets={list.diets} onPlace={(leaves) => view.go('place', leaves)} />}
        action={
          <Onward href={card.href} onGo={toPage}>
            {dish.vendors > 0 ? 'Ver todos los lugares y precios' : 'Ver quién lo hace'}
          </Onward>
        }
      />
    );
  }
  if (list.kind === 'lugar') {
    return (
      <QuickView
        view={view}
        cards={cards}
        noun="Lugar"
        page={<PlacePage key={card.id} place={list.items[index]} />}
        action={
          <Onward href={card.href} onGo={toPage}>
            Ver el lugar completo
          </Onward>
        }
      />
    );
  }
  const row = list.items[index];
  return (
    <QuickView
      view={view}
      cards={cards}
      noun="Opción"
      back={back}
      page={<OfferPage key={card.id} row={row} best={false} place={offerPlace(row, { from: list.from })} from={list.from} onGo={toPage} />}
    />
  );
}
