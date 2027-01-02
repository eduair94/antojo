'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DELIVERY_RADIUS_KM, WIDE_RADIUS_KM } from '@/lib/addresses';
import type { OfferRow } from '@/lib/offer-table';
import { useNearRows } from '@/lib/use-near-rows';

interface Area {
  lat: number;
  lng: number;
  radiusKm: typeof DELIVERY_RADIUS_KM | typeof WIDE_RADIUS_KM;
  /** The visitor's own position, not just where they moved the map. */
  located: boolean;
}

/**
 * The lines of a dish around where the visitor moved its map, or around them,
 * read apart because the page only holds the cheapest of its city. None that
 * close: it looks further. `rows` keeps the last answer while the next one is
 * read, so the pins do not go away in between, and it is null until there is
 * one. All of it goes away with the map (`on`).
 */
export function useMapArea(slug: string, on: boolean) {
  const [area, setArea] = useState<Area | null>(null);
  const [rows, setRows] = useState<OfferRow[] | null>(null);
  const [frames, setFrames] = useState(0);
  const near = useNearRows(slug, area, area?.radiusKm);
  const none = area?.radiusKm === DELIVERY_RADIUS_KM && near.rows?.length === 0;
  const wide = useNearRows(slug, none ? area : null, WIDE_RADIUS_KM);
  const answer = none ? wide : near;

  const clear = useCallback(() => {
    setArea(null);
    setRows(null);
    setFrames((times) => times + 1);
  }, []);
  useEffect(() => {
    if (!on) clear();
  }, [on, clear]);
  useEffect(() => {
    if (area && answer.rows) setRows(answer.rows);
  }, [area, answer.rows]);

  const user = useMemo(() => (area?.located ? { lat: area.lat, lng: area.lng } : null), [area]);

  return {
    rows: area ? rows : null,
    user,
    /** Changes when the map has to frame its places again: around the visitor, or back to the page's own. Not for a zone they moved it to. */
    frames,
    reading: answer.reading,
    note: answer.failed
      ? 'No pudimos buscar en esa zona. Probá de nuevo en un rato.'
      : rows && !answer.complete
        ? 'Hay más lugares de los que entran: acercá el mapa y buscá de nuevo en esa zona.'
        : undefined,
    search: (point: { lat: number; lng: number }, radiusKm: number) =>
      setArea({ lat: point.lat, lng: point.lng, radiusKm: radiusKm <= DELIVERY_RADIUS_KM ? DELIVERY_RADIUS_KM : WIDE_RADIUS_KM, located: false }),
    locate: (point: { lat: number; lng: number }) => {
      setArea({ ...point, radiusKm: DELIVERY_RADIUS_KM, located: true });
      setFrames((times) => times + 1);
    },
    clear,
  };
}
