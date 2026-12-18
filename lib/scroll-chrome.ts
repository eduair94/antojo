/**
 * Phones: the site header and the tab bar leave while the page scrolls down and
 * come back on the first scroll up (components/layout/scroll-chrome.tsx).
 * This is the decision, kept pure so it can be tested without a browser.
 */

export interface ChromeState {
  hidden: boolean;
  /** Last scroll position read, clamped to the page. */
  y: number;
  /** Distance travelled in the current direction since it last turned: positive going down. */
  travel: number;
}

export const CHROME = {
  /** Near the top of the page the bars always show. */
  topZone: 72,
  /** Pixels down before the bars leave: a nudge of the thumb does not count. */
  hideAfter: 24,
  /** Pixels up before they return: quicker than leaving, the reader is reaching for them. */
  showAfter: 10,
} as const;

export const CHROME_START: ChromeState = { hidden: false, y: 0, travel: 0 };

/**
 * `maxY` is the furthest the page scrolls. Readings outside 0..maxY are the
 * rubber band of iOS: clamped, so a bounce at the bottom does not bring the bars back.
 */
export function nextChrome(prev: ChromeState, scrollY: number, maxY: number): ChromeState {
  const y = Math.min(Math.max(0, scrollY), Math.max(0, maxY));
  if (y <= CHROME.topZone) return { hidden: false, y, travel: 0 };
  const delta = y - prev.y;
  if (delta === 0) return prev;
  const travel = Math.sign(delta) === Math.sign(prev.travel) ? prev.travel + delta : delta;
  let hidden = prev.hidden;
  if (travel >= CHROME.hideAfter) hidden = true;
  else if (travel <= -CHROME.showAfter) hidden = false;
  return { hidden, y, travel };
}
