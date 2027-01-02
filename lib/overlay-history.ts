/**
 * The browser history of the overlays (quick view, filters, gallery, the
 * full-screen map): Back closes the one on top. Used through `useOverlayBack`.
 *
 * Each open overlay has a history entry of its own, which says how many are
 * open there and whose it is. An entry whose overlay is no longer open is
 * skipped as soon as it is the current one. So an overlay can close under
 * another (a filter leaves out the place whose card is open): the one on top
 * keeps its entry, and the other's goes away when it is reached. Entries also
 * carry their order, so that Forward skips it forwards, to the page after it.
 */

const MARK = 'antojoOverlay';
const OWNER = 'antojoOverlayOwner';
/** The page's own entry, marked for an overlay that was open when it changed its URL: nobody added it, so it stays. */
const KEPT = 'antojoOverlayKept';
/** Where the entry is in the history: later ones have a larger number. */
const STEP = 'antojoOverlayStep';

export interface OverlayEntry {
  id: string;
  level: number;
}

/** The open overlays and the level of each. */
const open = new Map<string, number>();
let opened = 0;
let listening = false;
/** The closed overlay whose entry is being taken back: going back takes a moment, and asking twice would leave the page. */
let leaving: string | null = null;
/** An overlay closed in this same tick: its entry is still to be left. */
let closing: ReturnType<typeof setTimeout> | null = null;
/** The order of the last entry seen here, and the last number given. */
let step: number | null = null;
let lastStep = 0;

const state = (): Record<string, unknown> => window.history.state ?? {};

/** How many overlays the current history entry has open. */
export const overlayDepth = () => Number(state()[MARK] ?? 0);

/** Whether some overlay is open over the page. */
export const overlayOpen = () => overlayDepth() > 0;

/**
 * Before a navigation that replaces the open overlay's own entry (the filters
 * applied from their sheet): the entry stops being the overlay's, so closing it
 * does not go back, which would cancel the navigation.
 */
export function releaseOverlay(): void {
  window.history.replaceState({ ...state(), [MARK]: 0, [OWNER]: undefined, [KEPT]: undefined }, '');
}

/** The overlay of the current entry, when it is closed. */
function closedOwner(): string | null {
  const { [OWNER]: owner } = state();
  return typeof owner === 'string' && !open.has(owner) && owner !== leaving ? owner : null;
}

/** Gives the current entry to the last overlay still open, or to the page when there is none. */
function handOver(): void {
  const top = [...open].sort(([, a], [, b]) => b - a)[0];
  if (!top) return releaseOverlay();
  window.history.replaceState({ ...state(), [MARK]: top[1], [OWNER]: top[0], [KEPT]: undefined }, '');
}

/** Leaves the current entry when its overlay is closed, the way the visitor was going. */
function settle(forward = false): void {
  const owner = closedOwner();
  if (!owner) return;
  if (state()[KEPT]) return releaseOverlay();
  // Nothing after it: it stays there, and Back leaves as usual.
  if (forward) return window.history.forward();
  leaving = owner;
  window.history.back();
}

function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', () => {
    leaving = null;
    const from = step;
    const { [STEP]: to } = state();
    step = typeof to === 'number' ? to : null;
    settle(from !== null && step !== null && step > from);
  });
}

/** Larger than any number given before, also before a reload. */
const nextStep = () => (lastStep = Math.max(lastStep + 1, Date.now()));

/**
 * An overlay opens: one more entry, with the same URL and the router's own
 * state, so Next.js sees the same page on both. `before` is the entry the same
 * overlay had: opened again at once (React's StrictMode, or closing and
 * reopening in one go), it keeps it.
 */
export function enterOverlay(before: OverlayEntry | null): OverlayEntry {
  listen();
  if (before && before.id !== leaving && state()[OWNER] === before.id) {
    open.set(before.id, before.level);
    return before;
  }
  // An entry left from before a reload, or where Forward ended: nobody is going to close it, and leaving it later would cancel a navigation.
  if (!closing && closedOwner()) handOver();
  // Nothing comes after the current entry once this one is added, so both numbers are the largest.
  if (typeof state()[STEP] !== 'number') window.history.replaceState({ ...state(), [STEP]: nextStep() }, '');
  step = nextStep();
  const entry = { id: `${Date.now().toString(36)}-${++opened}`, level: overlayDepth() + 1 };
  open.set(entry.id, entry.level);
  window.history.pushState({ ...state(), [MARK]: entry.level, [OWNER]: entry.id, [KEPT]: undefined, [STEP]: step }, '');
  return entry;
}

/** An overlay closes, by Back or from inside: a tick later, so that it can open again at once, its entry goes away. */
export function leaveOverlay({ id }: OverlayEntry): void {
  open.delete(id);
  if (closing) clearTimeout(closing);
  closing = setTimeout(() => {
    closing = null;
    settle();
  }, 0);
}

/** The page changed its URL under an open overlay, and the new entry says nothing of it: now it does. */
export function adoptOverlay({ id, level }: OverlayEntry): void {
  if (overlayDepth() >= level) return;
  window.history.replaceState({ ...state(), [MARK]: level, [OWNER]: id, [KEPT]: true }, '');
}
