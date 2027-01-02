'use client';

import type { DeckChoice } from './deck';
import type { FeedbackKind, FeedbackSource } from './feedback';
import type { PreviewKind } from './preview';
import type { ReportProblem } from './reports';
import type { FollowKind } from './follow/subject';
import type { SignInReason } from './sign-in';
import { pageFields } from './tracking-url';
import { looksLikeAddress } from './typed-address';

/**
 * Product events, sent on the production deployment to Google Analytics 4 and
 * Microsoft Clarity (as Clarity custom events, so recordings can be filtered by them). Names are snake_case GA4-style; parameters are
 * flat strings or numbers and never carry personal data (no coordinates).
 */
/** How a quick view is looked at: one page at a time, or as a deck of cards. */
export type PreviewLayout = 'ficha' | 'cartas';

/** Only the kind of address ever leaves the browser, never its name or place. */
export type AddressKind = 'Casa' | 'Trabajo' | 'Otra';

/** Where "Seguir" was tapped: the page's own button, the hint of a page seen again, after a heart, a list of price changes, a search without results or /avisos. */
export type FollowSource = 'page' | 'hint' | 'favorite' | 'changes' | 'empty' | 'manage';

/** Where "Mis tarjetas" was opened. */
export type CardsSource = 'pill' | 'filters' | 'search' | 'dish' | 'quick_view' | 'place' | 'menu' | 'account' | 'discounts';

export type AnalyticsEvent =
  | { name: 'search'; params: { search_term: string; zone?: string; filters: string } }
  | { name: 'search_suggestion'; params: { dish: string } }
  /** What a search found (dishes + menu lines); `suggestion` is what the page offers when it found nothing (the spelling fix, a page of that name or the closest dish), else ''. */
  | { name: 'search_results'; params: { search_term: string; results: number; suggestion: string } }
  | { name: 'filter_apply'; params: { filters: string } }
  /** A search on /mapa: the words or dish, how many places it put on the map and the radius (never the point). */
  | { name: 'map_search'; params: { search_term: string; results: number; radius: number } }
  | { name: 'map_filter'; params: { filters: string } }
  /** The map of a list grew to the whole screen, or went back into the page. */
  | { name: 'map_fullscreen'; params: { open: 0 | 1; context: string } }
  /** "Buscar en esta zona" on the map of a list (never where). */
  | { name: 'map_area'; params: { context: string } }
  | { name: 'map_select'; params: { source: 'app' | 'carta' | 'lugar'; from: 'map' | 'list' } }
  | { name: 'locate'; params: { result: 'granted' | 'denied' | 'unsupported' } }
  | { name: 'address_add'; params: { kind: AddressKind; method: 'search' | 'location' | 'map'; pinned: 0 | 1 } }
  /** The map to mark a new address on opened: the search found none, did not answer, or found others. Never what was typed. */
  | { name: 'address_map'; params: { reason: 'empty' | 'error' | 'other' } }
  | { name: 'address_select'; params: { kind: AddressKind } }
  /** What an edit changed; `pinned` = the visitor moved the pin on the map. Never the address itself. */
  | { name: 'address_edit'; params: { kind: AddressKind; changed: 'name' | 'place' | 'both' | 'none'; pinned: 0 | 1 } }
  | { name: 'gallery_open'; params: { context: string; index: number; total: number } }
  /** Every photo at once, from the "+N" tile or from an open photo. */
  | { name: 'gallery_grid'; params: { context: string; total: number; from: 'tile' | 'photo' } }
  | { name: 'gallery_navigate'; params: { context: string; index: number } }
  /** An order button under a photo of a place's gallery (its `outbound_menu` or `direct_contact` is sent too). */
  | { name: 'gallery_order'; params: { context: string; channel: 'phone' | 'whatsapp' | 'web' | 'app' } }
  /** From a line of a place's menu to the dish's page, to compare prices: from the line itself or from its photo. */
  | { name: 'dish_compare'; params: { context: string; from: 'line' | 'photo' } }
  /** From the page of a place without a menu here to a similar one with prices; `place_id` is the page's own. */
  | { name: 'similar_place'; params: { place_id: string } }
  /**
   * The quick view of a list, before the page of what was tapped: a dish, a place or a line of a place's menu.
   * `index` = its position in the list; `layout` = opened as a page or as the card deck.
   */
  | { name: 'quick_view_open'; params: { context: string; kind: PreviewKind; layout: PreviewLayout; index: number; total: number } }
  | { name: 'quick_view_navigate'; params: { context: string; kind: PreviewKind; direction: 'prev' | 'next' } }
  /** From the quick view on to a page (`page` = of what it shows, `place` = of one of its cheapest places, `chosen` = of a card chosen in the deck). Opened minus this = who found enough in it, or left. */
  | { name: 'quick_view_go'; params: { context: string; kind: PreviewKind; to: 'page' | 'place' | 'chosen' } }
  /** The switch between the page and the deck, inside the quick view. */
  | { name: 'quick_view_layout'; params: { context: string; kind: PreviewKind; layout: PreviewLayout } }
  /** One card of the deck decided: to the right (saved) or to the left, and with what. */
  | { name: 'deck_swipe'; params: { context: string; kind: PreviewKind; choice: DeckChoice; method: 'gesture' | 'button' | 'key'; index: number } }
  | { name: 'deck_undo'; params: { context: string; kind: PreviewKind; choice: DeckChoice } }
  /** The deck left after deciding something in it; `left` = cards without a decision (0 = went through them all). */
  | { name: 'deck_close'; params: { context: string; kind: PreviewKind; liked: number; passed: number; left: number } }
  /** The cards / list switch of place lists (one preference for the whole site); `context` = the list it was used on. */
  | { name: 'view_mode'; params: { mode: 'tarjetas' | 'lista' | 'mapa'; context: string } }
  | { name: 'error_retry'; params: { mode: 'auto' | 'manual' } }
  | { name: 'outbound_menu'; params: { vendor_id: string } }
  | { name: 'outbound_place'; params: { place_id: string; target: 'maps' | 'reservation' | 'order' | 'menu' } }
  | { name: 'direct_contact'; params: { vendor_id: string; channel: 'phone' | 'whatsapp' | 'website' | 'instagram' } }
  /** A heart tapped: what kind of thing, never which one. */
  | { name: 'favorite'; params: { kind: 'lugar' | 'linea' | 'plato'; action: 'add' | 'remove' } }
  /** A face tapped on a line of a place's menu (`none` = taken back): which face and where, never which line. */
  | { name: 'rating'; params: { rating: 'mal' | 'bien' | 'rico' | 'none'; from: 'quick_view' | 'menu' } }
  /** More rare dishes asked for by moving the home's row. */
  | { name: 'rare_more'; params: { shown: number } }
  /** Something followed or left: what kind of thing and from where, never which one. */
  | { name: 'follow'; params: { kind: FollowKind; action: 'add' | 'remove'; source: FollowSource } }
  /** The hint to follow a page seen on another day. */
  | { name: 'follow_hint'; params: { kind: FollowKind; action: 'shown' | 'dismissed' } }
  /** How the notices arrive, changed on /avisos. */
  | { name: 'follow_channel'; params: { channel: 'mail' | 'push' | 'all'; action: 'on' | 'off' } }
  /** "Lo probé" on a place of a top or on a dish: what kind of thing, never which one. */
  | { name: 'tried'; params: { kind: 'lugar' | 'plato'; action: 'add' | 'remove' } }
  /** A visitor's own top: made (from what, with how many entries), published, taken back or deleted. Never its words. */
  | { name: 'own_top'; params: { action: 'create'; from: 'empty' | 'ranking' | 'tried' | 'shared'; entries: number } | { action: 'share' | 'unshare' | 'delete' } }
  /** The link of a shared top handed on: by its author or from its page. */
  | { name: 'top_share'; params: { method: 'native' | 'copy'; from: 'author' | 'page' } }
  /** Out to Cambio Uruguay from a place's card discounts: the place's page there or the one with all of them. */
  | { name: 'card_discounts'; params: { from: 'local' | 'restaurante'; target: 'place' | 'all' } }
  /** "Mis tarjetas" opened or closed, and whether the visitor has any chosen (1) then. Never which ones nor how many. */
  | { name: 'my_cards'; params: { action: 'open' | 'done'; source: CardsSource; chosen: 0 | 1 } }
  | { name: 'menu_filter'; params: { vendor_id: string } }
  /** A creator's video on a place's page: played here, or opened on its platform. */
  | { name: 'creator_video'; params: { vendor_id: string; platform: 'tiktok' | 'instagram' | 'youtube'; action: 'play' | 'open' } }
  | { name: 'delivery_check'; params: { verdict: 'inside' | 'edge' | 'outside'; kind: AddressKind } }
  | { name: 'snippet_copy'; params: { snippet: string } }
  | { name: 'login'; params: { method: 'google' | 'email' } }
  /** The sign-in link by email: sent, refused, or opened and no good. Never the address. */
  | { name: 'login_link'; params: { step: 'sent' | 'not_sent' | 'failed' } }
  /** The sign-in prompt, by what the visitor was doing (`later` = "Ahora no" or closed). */
  | { name: 'sign_in_prompt'; params: { reason: SignInReason; result: 'shown' | 'later' | 'done' } }
  /** The way to the repository to leave a star; whether they left it stays on GitHub. */
  | { name: 'github_star'; params: { source: 'footer' } }
  /** Out to this site's page on Trustpilot: to write, to see them all, or to read one. */
  | { name: 'trustpilot'; params: { action: 'write' | 'profile' | 'review' } }
  /** "¿Algo para mejorar?": never the message or the email, only the kind and where it opened. */
  | { name: 'feedback_open'; params: { kind: FeedbackKind; source: FeedbackSource } }
  | { name: 'feedback_sent'; params: { kind: FeedbackKind } }
  /** "Reportar un error" on a product, a dish or a menu: what is wrong, never what was written nor about which. */
  | { name: 'product_report'; params: { problem: ReportProblem; target: 'line' | 'dish' | 'menu' } };

/** Events that mean a visitor left to order from or contact a place (GA4 key events). */
export const KEY_EVENTS: ReadonlySet<AnalyticsEvent['name']> = new Set(['outbound_menu', 'outbound_place', 'direct_contact']);

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

/** Some visitors write their address where a dish goes: what is counted then is that they did, never the street. */
export const ADDRESS_TERM = '(dirección)';

function withoutAddress(event: AnalyticsEvent): AnalyticsEvent {
  if (!('search_term' in event.params) || !looksLikeAddress(event.params.search_term)) return event;
  return { ...event, params: { ...event.params, search_term: ADDRESS_TERM } } as AnalyticsEvent;
}

export function track(event: AnalyticsEvent): void {
  try {
    const safe = withoutAddress(event);
    sendToGa(window.gtag, safe, window.location.href);
    sendToClarity(window.clarity, safe);
  } catch {
    // Analytics never breaks the page.
  }
}

type GtagApi = (...args: unknown[]) => void;

/** Sends an event to GA4 with the page URL stated, without coordinates nor a shared top's address (gtag would read the raw one). */
export function sendToGa(gtag: GtagApi | undefined, event: AnalyticsEvent, href: string): void {
  gtag?.('event', event.name, { ...event.params, page_location: pageFields(href, '').page_location });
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
