'use client';

import { track as vercelTrack } from '@vercel/analytics';

/**
 * Product events, sent to Vercel Web Analytics and, on the production
 * deployment, to Google Analytics 4. Names are snake_case GA4-style; parameters are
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
  | { name: 'snippet_copy'; params: { snippet: string } };

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function track(event: AnalyticsEvent): void {
  try {
    vercelTrack(event.name, event.params);
    window.gtag?.('event', event.name, event.params);
  } catch {
    // Analytics never breaks the page.
  }
}
