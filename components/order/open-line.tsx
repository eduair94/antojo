'use client';

import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { openStatus, type Interval } from '@/lib/opening';
import { cn } from '@/lib/utils';

/** Hours already asked in this visit, by place id. */
const asked = new Map<string, Promise<Interval[] | null>>();

function hoursOf(id: string): Promise<Interval[] | null> {
  let hours = asked.get(id);
  if (!hours) {
    hours = fetch(`/api/mapa/horarios?ids=${id}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        return ((await response.json()) as { hours?: Record<string, Interval[] | null> }).hours?.[id] ?? null;
      })
      .catch(() => {
        asked.delete(id);
        return null;
      });
    asked.set(id, hours);
  }
  return hours;
}

function words(intervals: Interval[] | null): { text: string; open: boolean | null } {
  const status = openStatus(intervals ? { intervals, source: 'app' } : null, new Date());
  if (status.state === 'open') return { text: status.always ? 'Abierto las 24 horas' : `Abierto según su horario, hasta las ${status.closes}`, open: true };
  if (status.state === 'closed') return { text: status.opens ? `Cerrado ahora, abre ${status.opens.when} a las ${status.opens.time}` : 'Cerrado ahora', open: false };
  return { text: 'No sabemos si está abierto ahora', open: null };
}

/**
 * Open or closed right now, for a place opened from a list: nobody should
 * call a closed one. `id`: "app:12" or "carta:<Google id>". Its line is
 * always there, so the order button under it does not move when the answer comes.
 */
export function OpenLine({ id }: { id: string }) {
  const [answer, setAnswer] = useState<{ id: string; text: string; open: boolean | null } | null>(null);
  useEffect(() => {
    let current = true;
    void hoursOf(id).then((hours) => {
      if (current) setAnswer({ id, ...words(hours) });
    });
    return () => {
      current = false;
    };
  }, [id]);
  const known = answer?.id === id ? answer : null;
  return (
    <p
      className={cn(
        'tabular flex min-h-6 items-center gap-1.5 text-sm font-semibold',
        known?.open === true ? 'text-primary' : known?.open === false ? 'text-ember' : 'font-normal text-muted-foreground',
      )}
      aria-live="polite"
    >
      <Clock className="size-4 shrink-0" aria-hidden="true" />
      {known?.text ?? 'Viendo si está abierto…'}
    </p>
  );
}
