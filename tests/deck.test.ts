import { describe, expect, it } from 'vitest';
import { cardsLeft, decide, liked, nextCard, passed, reshuffle, undo, within, type Deck } from '@/lib/deck';

const CARDS = ['ramen', 'poke', 'chivito', 'asado'];
const deck: Deck = [
  { id: 'ramen', choice: 'like', saved: true },
  { id: 'poke', choice: 'pass' },
];

describe('the deck', () => {
  it('keeps one decision per card, the last one', () => {
    const again = decide(deck, { id: 'ramen', choice: 'pass' });
    expect(liked(again)).toEqual([]);
    expect(passed(again)).toEqual(['poke', 'ramen']);
  });

  it('undoes in the reverse order, down to nothing', () => {
    const first = undo(deck);
    expect(first.undone).toEqual({ id: 'poke', choice: 'pass' });
    const second = undo(first.deck);
    expect(second.undone).toEqual({ id: 'ramen', choice: 'like', saved: true });
    expect(undo(second.deck)).toEqual({ deck: [], undone: null });
  });

  it('goes to the next card without a decision, and back for the ones skipped', () => {
    expect(nextCard(CARDS, deck)).toBe(2);
    expect(nextCard(CARDS, deck, 2)).toBe(3);
    // Opened in the middle: after the last one come those before it.
    expect(nextCard(CARDS, [{ id: 'asado', choice: 'like' }], 3)).toBe(0);
  });

  it('ends when every card has a decision, and with no cards', () => {
    const all = CARDS.reduce<Deck>((done, id) => decide(done, { id, choice: 'pass' }), []);
    expect(nextCard(CARDS, all, 3)).toBeNull();
    expect(cardsLeft(CARDS, all)).toBe(0);
    expect(nextCard([], [])).toBeNull();
  });

  it('does not count decisions about cards that are no longer in the list', () => {
    expect(cardsLeft(['asado'], deck)).toBe(1);
  });

  it('undoes and counts only what the list still holds', () => {
    // A filter took the last one decided away: the one before is what "Deshacer" brings back.
    expect(undo(within(deck, ['ramen', 'asado'])).undone?.id).toBe('ramen');
    expect(passed(within(deck, ['ramen', 'asado']))).toEqual([]);
    expect(within(deck, [])).toEqual([]);
  });

  it('brings back what was passed and keeps what was chosen', () => {
    expect(reshuffle(deck)).toEqual([{ id: 'ramen', choice: 'like', saved: true }]);
  });
});
