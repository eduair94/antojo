'use client';

import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { openStatus, openWords, type Interval } from '@/lib/opening';
import { useNow } from '@/lib/use-now';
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

const words = (intervals: Interval[] | null): OpenNow => openWords(openStatus(intervals ? { intervals, source: 'app' } : null, new Date()));

interface OpenNow {
  text: string;
  /** Null when nobody publishes its hours. */
  open: boolean | null;
}

/** Whether a place opened from a list is open right now; null while its hours are read. `id`: "app:12" or "carta:<Google id>", null to ask nothing. */
export function useOpenNow(id: string | null): OpenNow | null {
  const [answer, setAnswer] = useState<(OpenNow & { id: string }) | null>(null);
  useEffect(() => {
    if (!id) return;
    let current = true;
    void hoursOf(id).then((hours) => {
      if (current) setAnswer({ id, ...words(hours) });
    });
    return () => {
      current = false;
    };
  }, [id]);
  return answer?.id === id ? answer : null;
}

/** Open or closed, above the order buttons: nobody should call a closed place. The line is there from the start, so the button under it does not move when the answer comes. */
export function OpenLine({ now, live = true }: { now: OpenNow | null; live?: boolean }) {
  return (
    <p
      className={cn(
        'tabular flex min-h-6 items-center gap-1.5 text-sm font-semibold',
        now?.open === true ? 'text-primary' : now?.open === false ? 'text-ember' : 'font-normal text-muted-foreground',
      )}
      aria-live={live ? 'polite' : undefined}
    >
      <Clock className="size-4 shrink-0" aria-hidden="true" />
      {now?.text ?? 'Viendo si está abierto…'}
    </p>
  );
}

/**
 * The same line for a place of a list of open ones, whose hours the page already has: "Hasta las 23:00", short enough
 * for a phone. `at`: when the server answered, so the first render says the same on both sides.
 */
export function OpenUntil({ intervals, at }: { intervals: Interval[]; at: number }) {
  const now = useNow(new Date(at)) ?? new Date(at);
  const status = openStatus({ intervals, source: 'google' }, now);
  return <OpenLine now={status.state === 'open' && !status.always ? { text: `Hasta las ${status.closes}`, open: true } : openWords(status)} live={false} />;
}
