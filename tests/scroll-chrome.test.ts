import { describe, expect, it } from 'vitest';
import { CHROME, CHROME_START, nextChrome, type ChromeState } from '@/lib/scroll-chrome';

const PAGE = 5000;
/** Feeds scroll readings one after the other and returns the last state. */
const scroll = (positions: number[], from: ChromeState = CHROME_START, maxY = PAGE) => positions.reduce((state, y) => nextChrome(state, y, maxY), from);
/** The page resting at `y` with the bars shown. */
const shownAt = (y: number): ChromeState => ({ hidden: false, y, travel: 0 });

describe('nextChrome', () => {
  it('keeps the bars near the top of the page, whatever the direction', () => {
    expect(scroll([10, 40, CHROME.topZone]).hidden).toBe(false);
    expect(scroll([CHROME.topZone, 30, 60]).hidden).toBe(false);
  });

  it('hides them once the page has gone down past the threshold', () => {
    expect(scroll([200 + CHROME.hideAfter - 1], shownAt(200)).hidden).toBe(false);
    expect(scroll([200 + CHROME.hideAfter], shownAt(200)).hidden).toBe(true);
  });

  it('adds up small steps in the same direction', () => {
    expect(scroll([208, 216], shownAt(200)).hidden).toBe(false);
    expect(scroll([208, 216, 224], shownAt(200)).hidden).toBe(true);
  });

  it('brings them back on a short scroll up, and not on a one pixel wobble', () => {
    const down = scroll([600], shownAt(200));
    expect(down.hidden).toBe(true);
    expect(scroll([599], down).hidden).toBe(true);
    expect(scroll([600 - CHROME.showAfter], down).hidden).toBe(false);
  });

  it('starts counting again when the direction turns', () => {
    const up = scroll([600, 580], shownAt(200));
    expect(up.hidden).toBe(false);
    // 20 px down after going up is under the threshold; 24 px is not.
    expect(scroll([600], up).hidden).toBe(false);
    expect(scroll([604], up).hidden).toBe(true);
  });

  it('shows them when the page returns to the top', () => {
    expect(scroll([900, 30], shownAt(200)).hidden).toBe(false);
  });

  it('ignores the rubber band past the end of the page', () => {
    const bottom = scroll([PAGE], shownAt(200));
    expect(bottom.hidden).toBe(true);
    // iOS reports positions past the end and then comes back to it.
    expect(scroll([PAGE + 60, PAGE + 20, PAGE], bottom).hidden).toBe(true);
    expect(scroll([-40]).y).toBe(0);
  });

  it('returns the same state when nothing moved', () => {
    const state = scroll([400], shownAt(200));
    expect(nextChrome(state, 400, PAGE)).toBe(state);
  });

  it('never hides on a page too short to leave the top zone', () => {
    expect(scroll([20, 50, 60], CHROME_START, 60).hidden).toBe(false);
  });
});
