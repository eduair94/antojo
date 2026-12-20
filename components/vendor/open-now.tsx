'use client';

import { ChevronRight, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { openStatus, type WeeklyHours } from '@/lib/opening';
import { cn } from '@/lib/utils';

/** The current time, refreshed every minute; null on the server and the first render so cached pages never show a stale answer. */
function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

const SOURCE = { app: 'según su horario en la app de delivery', google: 'según su horario en Google Maps' } as const;

/**
 * "Abierto ahora, cierra a las 15:00" or "Cerrado, abre mañana a las 12:00",
 * worked out in the browser on Uruguay's clock (pages are cached for half an
 * hour). Renders nothing until then, or when the place publishes no hours.
 * With `hoursHref` the badge is a link to the week's hours: visitors tap it
 * expecting them (Clarity, 2026-12-19: 8 dead and 3 rage clicks on it in one visit).
 */
export function OpenNow({ hours, hoursHref, className }: { hours: WeeklyHours | null; hoursHref?: string; className?: string }) {
  const now = useNow();
  if (!hours || !now) return null;
  const status = openStatus(hours, now);
  if (status.state === 'unknown') return null;

  const open = status.state === 'open';
  const closingSoon = status.state === 'open' && !status.always && status.minutesLeft <= 45;
  const headline = open ? (closingSoon ? 'Cierra pronto' : 'Abierto ahora') : 'Cerrado ahora';
  const detail =
    status.state === 'open'
      ? status.always
        ? 'abierto las 24 horas'
        : `cierra a las ${status.closes}`
      : status.opens
        ? `abre ${status.opens.when} a las ${status.opens.time}`
        : null;

  const badgeClass = cn(
    'inline-flex items-center gap-1.5 rounded-full px-3 text-sm font-semibold',
    hoursHref ? 'h-10' : 'h-8',
    open && !closingSoon && 'bg-primary text-primary-foreground',
    closingSoon && 'bg-gilt/25 text-foreground',
    !open && 'bg-ember/10 text-ember',
  );
  const badge = (
    <>
      <Clock className="size-4" aria-hidden="true" />
      {headline}
    </>
  );

  return (
    <p className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', className)}>
      {hoursHref ? (
        <a href={hoursHref} className={cn(badgeClass, 'transition-opacity hover:opacity-90')}>
          {badge}
          <span className="sr-only">: ver el horario de la semana</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </a>
      ) : (
        <span className={badgeClass}>{badge}</span>
      )}
      {detail ? <span className="tabular font-medium">{detail}</span> : null}
      <span className="text-sm text-muted-foreground">({SOURCE[hours.source]})</span>
    </p>
  );
}
