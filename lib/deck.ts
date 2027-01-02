/**
 * What a visitor decides card by card in the deck: this one yes, that one no.
 * Pure, tested in tests/deck.test.ts. A "no" only takes the card out of the
 * deck while the page is open: not wanting sushi tonight says nothing of
 * tomorrow, so the list behind never loses it.
 */

export type DeckChoice = 'like' | 'pass';

export interface DeckDecision {
  id: string;
  choice: DeckChoice;
  /** This like put it in the favorites: undoing it takes it out again. One that was there before stays. */
  saved?: true;
}

/** In the order they were made, one per card. */
export type Deck = readonly DeckDecision[];

/** Deciding again on a card replaces what was said of it. */
export const decide = (deck: Deck, decision: DeckDecision): Deck => [...deck.filter(({ id }) => id !== decision.id), decision];

/** The decisions about cards the list still holds: a filter changed behind the deck may have taken some away. */
export function within(deck: Deck, cards: readonly string[]): Deck {
  const held = new Set(cards);
  return deck.filter(({ id }) => held.has(id));
}

/** Takes the last decision back; `undone` is null when there is none. */
export function undo(deck: Deck): { deck: Deck; undone: DeckDecision | null } {
  return { deck: deck.slice(0, -1), undone: deck.at(-1) ?? null };
}

const ids = (deck: Deck, choice: DeckChoice): string[] => deck.filter((decision) => decision.choice === choice).map(({ id }) => id);
export const liked = (deck: Deck): string[] => ids(deck, 'like');
export const passed = (deck: Deck): string[] => ids(deck, 'pass');

/** The passed cards go back to the deck; the chosen ones stay chosen. */
export const reshuffle = (deck: Deck): Deck => deck.filter(({ choice }) => choice === 'like');

/**
 * The card to show after the one at `from`: the next without a decision, and
 * past the end the ones skipped before it. Null when all have one.
 */
export function nextCard(cards: readonly string[], deck: Deck, from = -1): number | null {
  const decided = new Set(deck.map(({ id }) => id));
  for (let step = 1; step <= cards.length; step++) {
    const index = (from + step) % cards.length;
    if (!decided.has(cards[index])) return index;
  }
  return null;
}

/** Cards still without a decision. */
export function cardsLeft(cards: readonly string[], deck: Deck): number {
  const decided = new Set(deck.map(({ id }) => id));
  return cards.filter((id) => !decided.has(id)).length;
}
