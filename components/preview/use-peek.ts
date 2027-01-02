'use client';

import { useEffect, useState } from 'react';

/** Answers of this visit, by URL: stepping back to a card shows it whole at once. */
const answers = new Map<string, unknown>();
const reading = new Map<string, Promise<unknown>>();

function read(url: string): Promise<unknown> {
  let answer = reading.get(url);
  if (!answer) {
    answer = fetch(url)
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const body: unknown = await response.json();
        answers.set(url, body);
        return body;
      })
      // A failed one is asked again the next time it is shown.
      .finally(() => reading.delete(url));
    reading.set(url, answer);
  }
  return answer;
}

/**
 * What the server adds to a card (`/api/vistazo`). `delay`: how long the card
 * must stay in view before asking, so going fast through a list asks nothing.
 * `failed` leaves that part out of the view; the page behind it has it all.
 */
export function usePeek<T>(url: string | null, delay = 0): { data: T | null; failed: boolean } {
  const [settled, setSettled] = useState<{ url: string; failed: boolean } | null>(null);
  useEffect(() => {
    if (!url || answers.has(url)) return;
    let current = true;
    const timer = setTimeout(() => {
      read(url).then(
        () => current && setSettled({ url, failed: false }),
        () => current && setSettled({ url, failed: true }),
      );
    }, delay);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [url, delay]);
  return { data: url ? ((answers.get(url) as T | undefined) ?? null) : null, failed: settled?.url === url && settled.failed };
}
