'use client';

import { Flag } from 'lucide-react';
import { openFeedback, preloadFeedback } from '@/components/feedback/open';

/** Under a shared top: the feedback form, set to report this page (lib/feedback.ts, `topReport`). */
export function ReportTop() {
  return (
    <button
      type="button"
      onClick={() => openFeedback({ kind: 'bug', source: 'top' })}
      onPointerEnter={preloadFeedback}
      onFocus={preloadFeedback}
      className="inline-flex min-h-10 items-center gap-1.5 underline underline-offset-4 outline-none hover:text-foreground focus-visible:rounded focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Flag className="size-4" aria-hidden="true" />
      Reportar
    </button>
  );
}
