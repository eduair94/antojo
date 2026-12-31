'use client';

import { DELIVERY_RADIUS_KM, type WIDE_RADIUS_KM } from './addresses';
import type { OfferRow } from './offer-table';
import { useAnswer } from './use-answer';

export interface NearRows {
  /** Null while they are read and when the read failed. */
  rows: OfferRow[] | null;
  reading: boolean;
  failed: boolean;
  /** False when more places sell it there than were read (the nearest ones are here). */
  complete: boolean;
}

interface Answer {
  rows: OfferRow[];
  complete: boolean;
}

const isUnread = ({ rows }: Answer) => rows.some(({ kitchen }) => kitchen === 'unread');

/**
 * The places that sell a dish around the visitor's address (`/api/cerca`);
 * nothing is asked without a point. It leaves the browser rounded to about
 * 100 m, without anything that says whose it is.
 */
export function useNearRows(slug: string, point: { lat: number; lng: number } | null, radiusKm: typeof DELIVERY_RADIUS_KM | typeof WIDE_RADIUS_KM = DELIVERY_RADIUS_KM): NearRows {
  const query = point && new URLSearchParams({ plato: slug, lat: point.lat.toFixed(3), lng: point.lng.toFixed(3) });
  if (query && radiusKm !== DELIVERY_RADIUS_KM) query.set('radio', String(radiusKm));
  const { answer, failed } = useAnswer<Answer>(query && `/api/cerca?${query}`, isUnread);
  return { rows: answer?.rows ?? null, reading: query != null && !answer && !failed, complete: answer?.complete ?? true, failed };
}
