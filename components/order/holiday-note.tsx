'use client';

import { CalendarClock } from 'lucide-react';
import { holidayNote } from '@/lib/holidays';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';

/** "Hoy es feriado (Navidad): confirmá el horario antes de ir.", beside what says "Abierto": published hours rarely know about holidays. Nothing on any other day. `at`: when the server answered, on a page rendered for each request. */
export function HolidayNote({ at, className }: { at?: number; className?: string }) {
  const now = useNow(at ? new Date(at) : null);
  const note = now && holidayNote(now);
  return note ? (
    <p className={cn('flex items-start gap-1.5 text-sm font-medium text-foreground', className)}>
      <CalendarClock className="mt-0.5 size-4 shrink-0 text-ember" aria-hidden="true" />
      {note}
    </p>
  ) : null;
}
