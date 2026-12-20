'use client';

import { Bug, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FEEDBACK_COPY, FEEDBACK_HEADING, type FeedbackKind, type FeedbackSource } from '@/lib/feedback';
import { cn } from '@/lib/utils';
import { openFeedback, preloadFeedback } from './open';

const ENTRIES = [
  { kind: 'suggestion', icon: Lightbulb },
  { kind: 'bug', icon: Bug },
] as const satisfies readonly { kind: FeedbackKind; icon: unknown }[];

/**
 * "¿Algo para mejorar?" with its two entries, "Enviar una sugerencia" and
 * "Reportar un error". In the footer of every page (`tone="footer"`, on the
 * dark band) and in the phone menu. `openVia` lets the menu close itself first.
 */
export function FeedbackEntries({
  source,
  tone,
  className,
  openVia,
}: {
  source: FeedbackSource;
  tone: 'footer' | 'menu';
  className?: string;
  openVia?: (open: () => void) => void;
}) {
  const headingId = `feedback-heading-${source}`;
  return (
    <section aria-labelledby={headingId} className={className}>
      <p id={headingId} className={cn('mb-2 font-semibold', tone === 'menu' && 'text-sm text-muted-foreground')}>
        {FEEDBACK_HEADING}
      </p>
      <ul className="space-y-1">
        {ENTRIES.map(({ kind, icon: Icon }) => (
          <li key={kind}>
            <Button
              type="button"
              variant="ghost"
              aria-haspopup="dialog"
              onPointerEnter={preloadFeedback}
              onFocus={preloadFeedback}
              onClick={() => {
                const open = () => openFeedback({ kind, source });
                if (openVia) openVia(open);
                else open();
              }}
              className={cn(
                'h-10 w-full justify-start gap-2.5 px-2 text-sm font-normal whitespace-normal',
                tone === 'footer' ? '-mx-2 text-primary-foreground/85 hover:bg-primary-foreground/10 hover:text-primary-foreground' : 'px-3 text-base font-medium',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {FEEDBACK_COPY[kind].entry}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
