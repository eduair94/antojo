import { describe, expect, it } from 'vitest';
import { SWIPE_COMMIT_PX, swipeAxis, swipeOutcome, swipeProgress, tapZone } from '@/lib/swipe';

describe('swipeAxis', () => {
  it('waits for 10 px before it says which way', () => {
    expect(swipeAxis(6, -9)).toBeNull();
    expect(swipeAxis(12, 4)).toBe('x');
    expect(swipeAxis(-5, 11)).toBe('y');
  });
  it('leaves an even diagonal to the scroll', () => expect(swipeAxis(14, 14)).toBe('y'));
});

describe('swipeOutcome', () => {
  it('counts past the distance, however slow', () => {
    expect(swipeOutcome(SWIPE_COMMIT_PX, 4000)).toBe(1);
    expect(swipeOutcome(-SWIPE_COMMIT_PX - 5, 4000)).toBe(-1);
  });
  it('counts a short quick flick', () => expect(swipeOutcome(-45, 60)).toBe(-1));
  it('sends the card back when it was neither', () => {
    expect(swipeOutcome(90, 900)).toBe(0);
    expect(swipeOutcome(25, 10)).toBe(0);
  });
  it('does not divide by a gesture of no time', () => expect(swipeOutcome(0, 0)).toBe(0));
});

it('swipeProgress stops at the point where letting go counts', () => {
  expect(swipeProgress(SWIPE_COMMIT_PX / 2)).toBe(0.5);
  expect(swipeProgress(-900)).toBe(-1);
});

it('tapZone: sides for the photos, middle for the details', () => {
  expect([20, 150, 290].map((x) => tapZone(x, 300))).toEqual(['previous', 'open', 'next']);
  expect(tapZone(0, 0)).toBe('open');
});
