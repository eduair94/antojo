'use client';

import { useEffect, useState } from 'react';

/** Answers of this visit, by address: going back to a page does not ask again before `until`. */
const known = new Map<string, { body: unknown; until: number }>();
const BRIEF_MS = 60_000;

/**
 * One of the site's own JSON answers; nothing is asked without an address.
 * `answer` is null while it is read and when the read failed. `isBrief` (a
 * constant function) tells an answer that is missing something: a page opened
 * a minute later asks again.
 */
export function useAnswer<T>(url: string | null, isBrief?: (answer: T) => boolean): { answer: T | null; failed: boolean } {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!url || Date.now() < (known.get(url)?.until ?? 0)) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const body: T = await response.json();
        known.set(url, { body, until: isBrief?.(body) ? Date.now() + BRIEF_MS : Infinity });
        setLoaded(url);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedUrl(url);
      });
    return () => controller.abort();
  }, [url, isBrief]);

  return { answer: url && known.has(url) ? (known.get(url)!.body as T) : null, failed: url != null && failedUrl === url };
}
