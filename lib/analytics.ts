'use client';

import { track as vercelTrack } from '@vercel/analytics';

/**
 * Product events, sent to Vercel Web Analytics and, when NEXT_PUBLIC_GA_ID is
 * set, to Google Analytics 4. Names are snake_case GA4-style; parameters are
 * flat strings or numbers and never carry personal data (no coordinates).
 */
export type AnalyticsEvent =
  | { name: 'search'; params: { search_term: string; zone?: string; filters: string } }
  | { name: 'search_suggestion'; params: { dish: string } }
  | { name: 'filter_apply'; params: { filters: string } }
  | { name: 'locate'; params: { result: 'granted' | 'denied' | 'unsupported' } }
  | { name: 'gallery_open'; params: { context: string; index: number; total: number } }
  | { name: 'gallery_navigate'; params: { context: string; index: number } }
  | { name: 'outbound_menu'; params: { vendor_id: string } }
  | { name: 'menu_filter'; params: { vendor_id: string } };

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
