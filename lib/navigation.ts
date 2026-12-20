/**
 * Does following `target` from `current` load another page of this site?
 * Another site, the same page, or only a different #anchor do not: those show
 * no loading feedback (components/layout/navigation-progress.tsx).
 */
export function isPageChange(current: string, target: string): boolean {
  let from: URL;
  let to: URL;
  try {
    from = new URL(current);
    to = new URL(target, from);
  } catch {
    return false;
  }
  if (to.protocol !== 'http:' && to.protocol !== 'https:') return false;
  if (to.origin !== from.origin) return false;
  return to.pathname !== from.pathname || to.search !== from.search;
}
