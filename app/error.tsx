'use client';

import { Bug } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { openFeedback } from '@/components/feedback/open';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { AUTO_RETRY_DELAY_MS, claimAutoRetry } from '@/lib/error-retry';

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Asks the server for the page again. A reload, not reset(): the failure was
 * in a server render (often the 500 of a page with no cached render yet,
 * lib/keep-last-good.ts), and reset() only redraws what the browser has.
 */
function retry(mode: 'auto' | 'manual') {
  track({ name: 'error_retry', params: { mode } });
  window.location.reload();
}

export default function ErrorPage(_: { error: Error & { digest?: string }; reset: () => void }) {
  // Tries once more by itself a few seconds later (lib/error-retry.ts); after that, the button.
  const [retrying, setRetrying] = useState(false);
  useEffect(() => {
    if (!claimAutoRetry(sessionStore(), window.location.pathname + window.location.search, Date.now())) return;
    setRetrying(true);
    const timer = window.setTimeout(() => retry('auto'), AUTO_RETRY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="mx-auto max-w-2xl space-y-4 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">No pudimos cargar esta página</h1>
      <p role="status" className="text-lg text-muted-foreground">
        {retrying ? 'Los precios no respondieron a tiempo. Volvemos a probar en unos segundos…' : 'Los precios no respondieron a tiempo. Probá de nuevo en unos segundos.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="ember" onClick={() => retry('manual')}>
          Probar de nuevo
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/">Volver al inicio</Link>
        </Button>
        <Button variant="ghost" aria-haspopup="dialog" onClick={() => openFeedback({ kind: 'bug', source: 'error' })}>
          <Bug aria-hidden="true" />
          Reportar un error
        </Button>
      </div>
    </div>
  );
}
