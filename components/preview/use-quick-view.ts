'use client';

import { useRef, useState } from 'react';
import { offerSignIn } from '@/components/auth/ask-sign-in';
import { favoriteStore } from '@/components/favorites/favorite-store';
import { keepFavorite } from '@/components/favorites/keep-favorite';
import { track, type AnalyticsEvent, type PreviewLayout } from '@/lib/analytics';
import { cardsLeft, decide, liked, nextCard, passed, reshuffle, undo, within, type Deck, type DeckChoice, type DeckDecision } from '@/lib/deck';
import { isFavorite, MAX_FAVORITES } from '@/lib/favorites';
import type { PreviewCard, PreviewKind } from '@/lib/preview';

type SwipeMethod = Extract<AnalyticsEvent, { name: 'deck_swipe' }>['params']['method'];
type GoTo = Extract<AnalyticsEvent, { name: 'quick_view_go' }>['params']['to'];

/** Closing takes back a history entry; the sign-in prompt adds its own only after that. */
const AFTER_CLOSE_MS = 400;

interface Shown {
  /** Kept after closing, so the dialog fades out with its content; null before the first open. */
  id: string | null;
  open: boolean;
  layout: PreviewLayout;
  /** The end of the deck: what was chosen. */
  summary: boolean;
  /** The card just brought back by "Deshacer": it comes in from the side it left by. */
  returned: DeckDecision | null;
}

/**
 * The state of a list's quick view: which card, as a page or as the deck, and
 * what was decided in the deck. Decisions last while the page is open; what is
 * chosen is saved in the favorites at once. Every step is measured here, so
 * the components only draw. `onStep` hears the position shown, for lists that
 * bring more as they go.
 */
export function useQuickView({ cards, kind, context, onStep }: { cards: readonly PreviewCard[]; kind: PreviewKind; context: string; onStep?: (index: number) => void }) {
  const [shown, setShown] = useState<Shown>({ id: null, open: false, layout: 'ficha', summary: false, returned: null });
  const [deck, setDeck] = useState<Deck>([]);
  /** Decisions of this opening: closing without any says nothing of the deck. */
  const decidedHere = useRef(0);
  const savedHere = useRef(false);
  const opener = useRef<HTMLElement | null>(null);

  const ids = cards.map(({ id }) => id);
  const index = shown.id == null ? -1 : ids.indexOf(shown.id);
  /** What was decided of the cards in the list now. */
  const here = within(deck, ids);

  const start = (card: PreviewCard, at: number, total: number, layout: PreviewLayout, element: HTMLElement | null, summary = false) => {
    opener.current = element;
    decidedHere.current = 0;
    savedHere.current = false;
    setShown({ id: card.id, open: true, layout, summary, returned: null });
    track({ name: 'quick_view_open', params: { context, kind, layout, index: at, total } });
  };

  /** Opens one card of a list (`list`: the one on the page, which may not be the one drawn here yet). */
  const openCard = (list: readonly PreviewCard[], id: string, element: HTMLElement | null) => {
    const at = list.findIndex((card) => card.id === id);
    if (at >= 0) start(list[at], at, list.length, 'ficha', element);
  };

  /** Opens the deck at its first card without a decision, or at what was chosen when none is left. */
  const openDeck = (list: readonly PreviewCard[], element: HTMLElement | null) => {
    if (list.length === 0) return;
    const at = nextCard(
      list.map(({ id }) => id),
      deck,
    );
    start(list[at ?? 0], at ?? 0, list.length, 'cartas', element, at == null);
  };

  const step = (direction: 'prev' | 'next') => {
    const next = index + (direction === 'prev' ? -1 : 1);
    if (index < 0 || next < 0 || next >= cards.length) return;
    setShown((current) => ({ ...current, id: ids[next], returned: null }));
    onStep?.(next);
    track({ name: 'quick_view_navigate', params: { context, kind, direction } });
  };

  const setLayout = (layout: PreviewLayout) => {
    setShown((current) => ({ ...current, layout, summary: false, returned: null }));
    track({ name: 'quick_view_layout', params: { context, kind, layout } });
  };

  const goOn = (decisions: Deck, from: number) => {
    const next = nextCard(ids, decisions, from);
    setShown((current) => (next == null ? { ...current, summary: true, returned: null } : { ...current, id: ids[next], summary: false, returned: null }));
    if (next != null) onStep?.(next);
  };

  /** Decides on the card shown. The next one comes with the answer, once this one has left the screen. */
  const choose = (choice: DeckChoice, method: SwipeMethod): (() => void) => {
    const card = cards[index];
    if (!card) return () => {};
    const before = deck.find(({ id }) => id === card.id);
    const book = favoriteStore.get();
    let saved = before?.saved ?? false;
    if (choice === 'like' && !isFavorite(book, card.id) && book.items.length < MAX_FAVORITES) {
      // A full list would drop its oldest one: that one stays, and this card is only among the chosen ones.
      keepFavorite(card.favorite, true);
      saved = true;
      savedHere.current = true;
    }
    if (choice === 'pass' && saved) {
      keepFavorite(card.favorite, false);
      saved = false;
    }
    const decisions = decide(deck, { id: card.id, choice, ...(saved ? { saved: true as const } : {}) });
    decidedHere.current += 1;
    setDeck(decisions);
    track({ name: 'deck_swipe', params: { context, kind, choice, method, index } });
    return () => goOn(decisions, index);
  };

  const undoLast = () => {
    const { undone } = undo(here);
    const card = undone && cards.find(({ id }) => id === undone.id);
    if (!undone || !card) return;
    if (undone.saved) keepFavorite(card.favorite, false);
    setDeck(deck.filter(({ id }) => id !== undone.id));
    setShown((current) => ({ ...current, id: card.id, summary: false, returned: undone }));
    track({ name: 'deck_undo', params: { context, kind, choice: undone.choice } });
  };

  const report = () => {
    if (decidedHere.current === 0) return;
    decidedHere.current = 0;
    track({ name: 'deck_close', params: { context, kind, liked: liked(here).length, passed: passed(here).length, left: cardsLeft(ids, deck) } });
  };

  const close = () => {
    setShown((current) => ({ ...current, open: false }));
    report();
    // One offer for all that was chosen, once the list is back; never in the middle of the deck.
    if (savedHere.current) setTimeout(() => void offerSignIn('favorite'), AFTER_CLOSE_MS);
    savedHere.current = false;
  };

  return {
    ...shown,
    index,
    context,
    kind,
    opener,
    openCard,
    openDeck,
    step,
    setLayout,
    choose,
    undo: undoLast,
    canUndo: here.length > 0,
    close,
    chosen: liked(deck).flatMap((id) => cards.find((card) => card.id === id) ?? []),
    passedCount: passed(here).length,
    left: cardsLeft(ids, deck),
    upcoming: nextCard(ids, [...deck, ...(shown.id ? [{ id: shown.id, choice: 'pass' as const }] : [])], index),
    showSummary: () => setShown((current) => ({ ...current, summary: true, returned: null })),
    /** Back to the deck from what was chosen; `again` also brings back the passed ones. */
    resume: (again = false) => {
      const decisions = again ? reshuffle(deck) : deck;
      setDeck(decisions);
      goOn(decisions, again ? -1 : index - 1);
    },
    /** On to a page; when it opens in this tab the view goes away with this one. */
    go: (to: GoTo, leaves: boolean) => {
      track({ name: 'quick_view_go', params: { context, kind, to } });
      if (leaves) report();
    },
  };
}

export type QuickViewState = ReturnType<typeof useQuickView>;
