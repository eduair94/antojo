import type { CardsSource } from '@/lib/analytics';

/** Asks the page's CardsHost (root layout) for "Mis tarjetas". */
export const CARDS_OPEN_EVENT = 'antojo:tarjetas-abrir';

export interface CardsRequest {
  source: CardsSource;
  /** Runs once the picker closed, when the visitor has some card. */
  onDone?: () => void;
}

export function openCards(request: CardsRequest): void {
  window.dispatchEvent(new CustomEvent<CardsRequest>(CARDS_OPEN_EVENT, { detail: request }));
}

/** The picker is a chunk of its own, fetched on the first open. */
export const loadCardsDialog = () => import('./cards-dialog');
