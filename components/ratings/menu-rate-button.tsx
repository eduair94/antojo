'use client';

import { SmilePlus } from 'lucide-react';
import { RATINGS } from '@/lib/ratings';
import { cn } from '@/lib/utils';
import { FACES } from './faces';
import { useOwnRating } from './rating-store';

/** At the end of a menu's line: opens its faces, and shows the one this browser chose. Its margins keep the line as tall as it was. */
export function MenuRateButton({ line, name, open, controls, onClick }: { line: string; name: string; open: boolean; controls: string; onClick: () => void }) {
  const own = useOwnRating(line);
  const Icon = own ? FACES[own].icon : SmilePlus;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      aria-label={own ? `Tu calificación de ${name}: ${RATINGS[own - 1].label}. Cambiarla` : `Calificar o guardar ${name}`}
      // Above the row's stretched photo button, under the menu's sticky bar.
      className={cn(
        'relative z-1 -my-2 -mr-2 -ml-1 inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
        own ? 'text-foreground' : 'text-muted-foreground',
        open && 'bg-muted text-foreground',
      )}
    >
      <Icon className={cn('size-5', own === 3 && 'text-ember')} aria-hidden="true" />
    </button>
  );
}
