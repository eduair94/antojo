'use client';

/**
 * Product events, sent on the production deployment to Google Analytics 4 and
 * Microsoft Clarity (as Clarity custom events, so recordings can be filtered by them). Names are snake_case GA4-style; parameters are
 * flat strings or numbers and never carry personal data (no coordinates).
 */
/** Only the kind of address ever leaves the browser, never its name or place. */
export type AddressKind = 'Casa' | 'Trabajo' | 'Otra';

export type AnalyticsEvent =
  | { name: 'search'; params: { search_term: string; zone?: string; filters: string } }
  | { name: 'search_suggestion'; params: { dish: string } }
  /** What a search found (dishes + menu lines); `suggestion` is the spelling fix offered when it found nothing, else ''. */
  | { name: 'search_results'; params: { search_term: string; results: number; suggestion: string } }
  | { name: 'filter_apply'; params: { filters: string } }
  | { name: 'locate'; params: { result: 'granted' | 'denied' | 'unsupported' } }
  | { name: 'address_add'; params: { kind: AddressKind; method: 'search' | 'location' } }
  | { name: 'address_select'; params: { kind: AddressKind } }
  | { name: 'gallery_open'; params: { context: string; index: number; total: number } }
  | { name: 'gallery_navigate'; params: { context: string; index: number } }
  | { name: 'outbound_menu'; params: { vendor_id: string } }
  | { name: 'outbound_place'; params: { place_id: string; target: 'maps' | 'reservation' | 'order' | 'menu' } }
  | { name: 'direct_contact'; params: { vendor_id: string; channel: 'phone' | 'whatsapp' | 'website' | 'instagram' } }
  | { name: 'menu_filter'; params: { vendor_id: string } }
  | { name: 'delivery_check'; params: { verdict: 'inside' | 'edge' | 'outside'; kind: AddressKind } }
  | { name: 'snippet_copy'; params: { snippet: string } }
  | { name: 'login'; params: { method: 'google' } };

/** Events that mean a visitor left to order from or contact a place (GA4 key events). */
export const KEY_EVENTS: ReadonlySet<AnalyticsEvent['name']> = new Set(['outbound_menu', 'outbound_place', 'direct_contact']);

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function track(event: AnalyticsEvent): void {
  try {
    window.gtag?.('event', event.name, event.params);
    sendToClarity(window.clarity, event);
  } catch {
    // Analytics never breaks the page.
  }
}

type ClarityApi = (...args: unknown[]) => void;

/**
 * Mirrors an event in Clarity: a custom event per name, the search term as a
 * session tag, and key events upgrade the session so its recording is kept.
 * Clarity is absent off production and while the URL holds coordinates.
 */
export function sendToClarity(clarity: ClarityApi | undefined, event: AnalyticsEvent): void {
  if (!clarity) return;
  clarity('event', event.name);
  if (event.name === 'search') clarity('set', 'search_term', event.params.search_term);
  if (event.name === 'search_results' && event.params.results === 0) clarity('set', 'search_empty', event.params.search_term);
  if (KEY_EVENTS.has(event.name)) clarity('upgrade', event.name);
}
