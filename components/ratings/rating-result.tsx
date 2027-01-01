'use client';

import { Laugh } from 'lucide-react';
import { summaryText } from '@/lib/ratings';
import { cn } from '@/lib/utils';
import { useRatingResult } from './rating-store';

/** "Le gustó a 11 de 12" under a line; nothing until enough people rated it. Spans only: it goes inside buttons. */
export function RatingResult({ line, className }: { line: string; className?: string }) {
  const result = useRatingResult(line);
  if (!result) return null;
  return (
    <span className={cn('tabular flex items-center gap-1.5 text-sm font-medium text-foreground', className)}>
      <Laugh className="size-4 shrink-0 text-ember" aria-hidden="true" />
      {summaryText(result)}
    </span>
  );
}
