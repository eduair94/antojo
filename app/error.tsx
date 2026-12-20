'use client';

import { Bug } from 'lucide-react';
import Link from 'next/link';
import { openFeedback } from '@/components/feedback/open';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-2xl space-y-4 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">No pudimos cargar esta página</h1>
      <p className="text-lg text-muted-foreground">Los precios no respondieron a tiempo. Probá de nuevo en unos segundos.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="ember" onClick={reset}>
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
