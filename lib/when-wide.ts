/**
 * Runs `onWide` once, as soon as the element has a width: now, or when it gets
 * one (a hidden tab, a collapsed box). Returns the cleanup.
 */
export function whenWide(element: HTMLElement, onWide: () => void): () => void {
  if (element.offsetWidth > 0) {
    onWide();
    return () => {};
  }
  const observer = new ResizeObserver(() => {
    if (element.offsetWidth === 0) return;
    observer.disconnect();
    onWide();
  });
  observer.observe(element);
  return () => observer.disconnect();
}
