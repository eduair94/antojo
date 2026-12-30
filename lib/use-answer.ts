'use client';

import { useEffect, useState } from 'react';

/** Answers of this visit, by address: going back to a page does not ask again. */
const known = new Map<string, unknown>();

/** One of the site's own JSON answers; nothing is asked without an address. `answer` is null while it is read and when the read failed. */
export function useAnswer<T>(url: string | null): { answer: T | null; failed: boolean } {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!url || known.has(url)) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        known.set(url, await response.json());
        setLoaded(url);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedUrl(url);
      });
    return () => controller.abort();
  }, [url]);

  return { answer: url && known.has(url) ? (known.get(url) as T) : null, failed: url != null && failedUrl === url };
}
