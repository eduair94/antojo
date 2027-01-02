'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useAddressBook } from '@/components/address/address-store';
import { useMyCards } from '@/components/cards/cards-store';
import type { DishCardData } from '@/components/dish/dish-card';
import { dietParam } from '@/lib/diet-pages';
import { dishPath } from '@/lib/dish-path';
import { measureFrom, offerPlace, withCardPrices, type OfferRow } from '@/lib/offer-table';
import { dishCard, offerCard, placeCard, toPreviewDish, type PreviewCard, type PreviewDish, type PreviewPlace } from '@/lib/preview';
import type { DietSlug } from '@/lib/taxonomy/schema';
import { offerDeck } from './deck-button';
import { PreviewContext } from './preview-link';
import { useQuickView } from './use-quick-view';

/** Downloaded with the first touch of a card, so a page nobody taps does not pay for it. */
const loadDialog = () => import('./preview-dialog');
const PreviewDialog = dynamic(() => loadDialog().then((module) => module.PreviewDialog));

/** What a list holds; each kind has its own page in the quick view. */
export type PreviewList =
  | { kind: 'plato'; items: readonly PreviewDish[]; diets: readonly DietSlug[] }
  | { kind: 'lugar'; items: readonly PreviewPlace[] }
  | { kind: 'linea'; items: readonly OfferRow[]; from?: string };

interface Props {
  /** Where the list is, for analytics; the section of the site by default. */
  context?: string;
  /** Names the list for a <DeckButton>. */
  name?: string;
  /** Hears the position shown, for a list that brings more. */
  onStep?: (index: number) => void;
  /** Where closing the view leads, when it is not a list. */
  back?: string;
  children: ReactNode;
}

function Previews({ list, cards, context, name, onStep, back, children }: Props & { list: PreviewList; cards: readonly PreviewCard[] }) {
  const section = usePathname()?.split('/')[1] || 'inicio';
  const view = useQuickView({ cards, kind: list.kind, context: context ?? section, onStep });
  const current = useRef({ view, cards });
  useEffect(() => {
    current.current = { view, cards };
  });

  useEffect(
    () =>
      name
        ? offerDeck(name, (element) => {
            const { view: now, cards: all } = current.current;
            now.openDeck(all, element);
          })
        : undefined,
    [name],
  );

  const value = useMemo(() => {
    const ids = new Set(cards.map(({ id }) => id));
    return { has: (id: string) => ids.has(id), open: (id: string, element: HTMLElement) => current.current.view.openCard(cards, id, element) };
  }, [cards]);

  return (
    <div data-preview-list="" className="contents" onPointerDownCapture={() => void loadDialog()}>
      <PreviewContext value={value}>{children}</PreviewContext>
      {view.id != null ? <PreviewDialog view={view} cards={cards} list={list} back={back} /> : null}
    </div>
  );
}

/** Dish cards that open a quick view. `diets`: the ones the list was asked for, which the dish's page opens with. */
export function DishPreviews({ dishes, diets, ...props }: Props & { dishes: readonly (DishCardData & { href?: string })[]; diets?: readonly DietSlug[] }) {
  const list = useMemo(
    () => ({
      kind: 'plato' as const,
      diets: diets ?? [],
      items: dishes.map((dish) => toPreviewDish(dish, dish.href ?? (diets?.length ? `${dishPath(dish)}${dietParam(diets)}` : undefined))),
    }),
    [dishes, diets],
  );
  const cards = useMemo(() => list.items.map((dish) => dishCard(dish, list.diets)), [list]);
  return <Previews {...props} list={list} cards={cards} />;
}

export function PlacePreviews({ places, ...props }: Props & { places: readonly PreviewPlace[] }) {
  const list = useMemo(() => ({ kind: 'lugar' as const, items: places }), [places]);
  const cards = useMemo(() => places.map(placeCard), [places]);
  return <Previews {...props} list={list} cards={cards} />;
}

/** Lines as this visitor reads them: measured from their address (`from`, its name) and with the price their cards make. */
export function useMyRows(rows: readonly OfferRow[]): { items: OfferRow[]; from?: string } {
  const { selected } = useAddressBook();
  const ids = useMyCards();
  return useMemo(() => {
    const mine = withCardPrices([...rows], ids);
    return { items: selected ? measureFrom(mine, selected) : mine, from: selected?.label };
  }, [rows, selected, ids]);
}

/** Lines of menus. With an address, distances are measured from it, and with the visitor's cards they say that price, as on a dish's own page. */
export function OfferPreviews({ rows, ...props }: Props & { rows: readonly OfferRow[] }) {
  const mine = useMyRows(rows);
  const list = useMemo(() => ({ kind: 'linea' as const, ...mine }), [mine]);
  const cards = useMemo(() => list.items.map((row) => offerCard(row, offerPlace(row, { from: list.from }))), [list]);
  return <Previews {...props} list={list} cards={cards} />;
}
