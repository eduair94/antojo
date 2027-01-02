'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CardSummary } from '@/lib/card-offers';
import { DISHES_BATCH, openBoard, openRows, type CardBoard, type CardPlace, type PackedRows } from '@/lib/card-places';
import type { OfferRow } from '@/lib/offer-table';
import { normalize, searchWords } from '@/lib/text';

type Rows = ReadonlyMap<string, OfferRow[]>;

async function readJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as T;
}

export const summaryIn = (places: readonly CardPlace[]): ((id: string) => CardSummary | undefined) => {
  const byId = new Map(places.map((place) => [place.id, place.cards]));
  return (id) => byId.get(id);
};

/**
 * Every place with a discount. The page comes with the first ones, for who
 * reads it without JavaScript; the rest arrive once, and are the same for everybody.
 */
export function useCardPlaces(first: CardBoard) {
  const initial = useMemo(() => openBoard(first), [first]);
  const [all, setAll] = useState<CardPlace[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let left = false;
    readJson<CardBoard>('/api/descuentos').then(
      (board) => !left && setAll(openBoard(board)),
      () => !left && setFailed(true),
    );
    return () => {
      left = true;
    };
  }, [attempt]);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((count) => count + 1);
  }, []);
  return { places: all ?? initial, whole: all !== null, failed, retry };
}

/** Waits for the list to settle before asking for the dishes in view. */
const SETTLE_MS = 120;

/** The dishes of the places in view, asked for as they come into the list. A place without an entry is still being read. */
export function usePlaceDishes(ids: readonly string[], first: PackedRows, places: readonly CardPlace[]): Rows {
  const summaryOf = useMemo(() => summaryIn(places), [places]);
  const [packed, setPacked] = useState<readonly PackedRows[]>([first]);
  const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set(Object.keys(first.places)));
  const sent = useRef(new Set(asked));
  const wanted = ids.join(' ');

  useEffect(() => {
    const timer = setTimeout(() => {
      const missing = wanted.split(' ').filter((id) => id && !sent.current.has(id));
      for (let from = 0; from < missing.length; from += DISHES_BATCH) {
        const batch = missing.slice(from, from + DISHES_BATCH);
        for (const id of batch) sent.current.add(id);
        // In the body: which places somebody looks at tells which cards they have, and URLs are kept in logs.
        readJson<PackedRows & { missed: string[] }>('/api/descuentos/platos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: batch }),
        })
          .then(({ missed, ...rows }) => {
            for (const id of missed) sent.current.delete(id);
            setPacked((before) => [...before, rows]);
          })
          // Asked again when the place comes back to the list; meanwhile the card says where its prices are.
          .catch(() => batch.forEach((id) => sent.current.delete(id)))
          .finally(() => setAsked((before) => new Set([...before, ...batch])));
      }
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [wanted]);

  return useMemo(() => {
    const rows = new Map<string, OfferRow[]>([...asked].map((id) => [id, []]));
    for (const some of packed) for (const [id, dishes] of openRows(some, summaryOf)) rows.set(id, dishes);
    return rows;
  }, [packed, asked, summaryOf]);
}

interface Found {
  words: string;
  rows: PackedRows | null;
}

/** The lines with the words searched, at every place with a discount. `rows` is null without a search and while it runs. */
export function useDishSearch(q: string, places: readonly CardPlace[]): { rows: Rows | null; loading: boolean; failed: boolean } {
  const words = normalize(searchWords(q) ?? '');
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    if (!words) return;
    const stop = new AbortController();
    readJson<PackedRows>(`/api/descuentos/platos?q=${encodeURIComponent(words)}`, { signal: stop.signal }).then(
      (rows) => setFound({ words, rows }),
      () => !stop.signal.aborted && setFound({ words, rows: null }),
    );
    return () => stop.abort();
  }, [words]);
  const summaryOf = useMemo(() => summaryIn(places), [places]);
  const answer = words && found?.words === words ? found : null;
  const rows = useMemo(() => (answer?.rows ? openRows(answer.rows, summaryOf) : null), [answer, summaryOf]);
  return { rows, loading: Boolean(words) && !answer, failed: answer !== null && answer.rows === null };
}
