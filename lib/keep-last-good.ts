import type { Result } from './data';

/** Thrown so Next keeps the last good render of a cached page; Sentry groups every one under this name. */
export class CatalogUnavailable extends Error {
  override name = 'CatalogUnavailable';
}

/**
 * Next stores whatever a cached (ISR) page renders for its whole `revalidate`
 * window, error message included: on 2026-12-21 the catalog's Mongo hung for
 * 28 minutes and the home and dish pages kept saying "No pudimos leer los
 * precios" for up to 30 more after it was back.
 *
 * A cached page calls this with the reads whose failure it would show as that
 * message. If one failed, it throws: Next then keeps serving the last good
 * render and tries again on the next request; a page with no render yet
 * answers 500 (app/error.tsx in the browser) and nothing is stored. During
 * `next build` it does nothing, so a catalog outage bakes the inline message
 * (replaced on the first revalidation that works) instead of failing the
 * deploy. Checked end to end on 2026-12-21 against a production build with
 * the catalog switched off and on behind a proxy.
 *
 * Pages rendered per request (/buscar, /mapa) do not call it: nothing of
 * theirs is stored, and the inline message keeps the rest of the page usable.
 */
export function keepLastGood(...results: Result<unknown>[]): void {
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const failed = results.filter((result) => !result.ok).length;
  if (failed > 0) throw new CatalogUnavailable(`${failed} of ${results.length} catalog reads failed; keeping the last good render`);
}
