/**
 * How lists of places and their lines look: photo-led cards (the default) or
 * a compact list. One preference for the whole site, kept in the browser.
 *
 * The preference lives in localStorage and shows up as `data-view` on
 * `<html>`, which the `view-cards:` and `view-list:` variants of
 * `app/globals.css` read. `VIEW_BOOT_SCRIPT` sets that attribute before the
 * first paint, so cached pages (rendered once, as cards) open straight in the
 * visitor's view with no flash, and the lists keep one markup for both.
 */

export const VIEW_MODES = ['tarjetas', 'lista'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

export const DEFAULT_VIEW: ViewMode = 'tarjetas';
export const VIEW_STORAGE_KEY = 'antojo:vista';
/** Fired on `window` when this tab changes the view, so every toggle on the page follows. */
export const VIEW_EVENT = 'antojo:vista';

export const VIEW_LABELS: Record<ViewMode, string> = { tarjetas: 'Tarjetas', lista: 'Lista' };

/** A stored or attribute value as a view; anything unknown (or nothing) is the default. */
export function parseViewMode(value: string | null | undefined): ViewMode {
  return (VIEW_MODES as readonly string[]).includes(value ?? '') ? (value as ViewMode) : DEFAULT_VIEW;
}

/**
 * Inline script for `<head>`: copies the stored view onto `<html>` before the
 * page paints. Storage can throw (privacy modes): then the page stays cards.
 */
export const VIEW_BOOT_SCRIPT = `try{var v=localStorage.getItem(${JSON.stringify(VIEW_STORAGE_KEY)});if(v===${JSON.stringify('lista')})document.documentElement.dataset.view=v}catch(e){}`;
