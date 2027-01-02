/**
 * When a drag is a swipe and to which side: the sums behind the card deck
 * (components/preview/swipe-deck.tsx). The same rules as Cambio Uruguay's
 * (`utils/swipeGesture.ts`), tried there on phones: the axis is settled once,
 * at 10 px, so a vertical scroll that bends a little stays a scroll; letting
 * go counts past 110 px, or after a quick flick of 30 px or more. Pure, tested
 * in tests/swipe.test.ts.
 */

export const SWIPE_LOCK_PX = 10;
export const SWIPE_COMMIT_PX = 110;
/** Pixels per millisecond. */
export const SWIPE_FLICK_SPEED = 0.6;
export const SWIPE_FLICK_MIN_PX = 30;
/** A press that moved less than this is a tap. */
export const TAP_PX = 8;

export type SwipeAxis = 'x' | 'y';
/** -1 to the left, 1 to the right, 0 not enough: the card goes back. */
export type SwipeOutcome = -1 | 0 | 1;

/** The axis of a drag, or null while it has not moved enough to tell. */
export function swipeAxis(dx: number, dy: number): SwipeAxis | null {
  if (Math.abs(dx) < SWIPE_LOCK_PX && Math.abs(dy) < SWIPE_LOCK_PX) return null;
  return Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
}

/** What letting go after `dx` pixels and `ms` milliseconds means. */
export function swipeOutcome(dx: number, ms: number): SwipeOutcome {
  const distance = Math.abs(dx);
  const flicked = distance >= SWIPE_FLICK_MIN_PX && distance / Math.max(ms, 1) >= SWIPE_FLICK_SPEED;
  if (distance < SWIPE_COMMIT_PX && !flicked) return 0;
  return dx < 0 ? -1 : 1;
}

/** How close a drag is to counting, from -1 to 1: the stamp on the card lights up with it. */
export const swipeProgress = (dx: number): number => Math.max(-1, Math.min(1, dx / SWIPE_COMMIT_PX));

export type TapZone = 'previous' | 'open' | 'next';

/** A tap on the card: its sides change the photo, its middle opens the details. */
export function tapZone(x: number, width: number): TapZone {
  const at = width > 0 ? x / width : 0.5;
  return at < 1 / 3 ? 'previous' : at > 2 / 3 ? 'next' : 'open';
}
