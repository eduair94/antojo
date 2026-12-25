'use client';

import { useEffect, useState } from 'react';
import type { OfferRow } from './offer-table';

/** Answers of this visit, by dish and point: going back to a dish does not ask again. */
const known = new Map<string, OfferRow[]>();

export interface NearRows {
  /** Null while they are read and when the read failed. */
  rows: OfferRow[] | null;
  failed: boolean;
}

/**
 * The places that sell a dish around the visitor's address (`/api/cerca`);
 * nothing is asked without a point. It leaves the browser rounded to about
 * 100 m, without anything that says whose it is.
 */
export function useNearRows(slug: string, point: { lat: number; lng: number } | null): NearRows {
  const key = point ? `${slug}|${point.lat.toFixed(3)}|${point.lng.toFixed(3)}` : null;
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!key || known.has(key)) return;
    const [plato, lat, lng] = key.split('|');
    const controller = new AbortController();
    fetch(`/api/cerca?${new URLSearchParams({ plato, lat, lng })}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        known.set(key, ((await response.json()) as { rows: OfferRow[] }).rows);
        setLoaded(key);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedKey(key);
      });
    return () => controller.abort();
  }, [key]);

  return { rows: (key && known.get(key)) || null, failed: key != null && failedKey === key };
}
