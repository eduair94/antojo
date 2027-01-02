'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { track, type FollowSource } from '@/lib/analytics';
import { FOLLOWS_PATH } from '@/lib/follow/ids';
import type { FollowKind } from '@/lib/follow/subject';
import { noteVisit } from '@/lib/follow/visits';
import { cn } from '@/lib/utils';
import { FollowButton } from './follow-button';
import { followKind } from './use-follow';
import { useFollowing } from './follow-store';
import { readVisits, restOffers, writeVisits } from './visit-store';

/** What following each thing gives, next to its button. */
const GIVES: Record<FollowKind, string> = {
  lugar: 'Te avisamos si cambian sus precios o suma platos.',
  plato: 'Te avisamos si baja el precio o lo vende otro lugar.',
  busqueda: 'Te avisamos si aparece otro lugar o baja el precio.',
};

/**
 * "Seguir" with what it gives beside it. On a page seen on an earlier day the
 * same line turns into the hint to follow it, with a way to say no: it takes the
 * room it already had, so nothing moves and nothing covers the page.
 */
export function FollowRow({
  id,
  source,
  gives,
  label,
  strong = false,
  compact = false,
  className,
}: {
  id: string;
  source: FollowSource;
  gives?: string;
  label?: string;
  /** Following is the way out here (a search that found nothing). */
  strong?: boolean;
  /** Only the button, for a row of buttons. On a page seen on an earlier day it is filled instead of outlined: same size, nothing moves. */
  compact?: boolean;
  className?: string;
}) {
  const following = useFollowing(id);
  // The page it is for: a search changes its id without leaving the page.
  const [again, setAgain] = useState<string | null>(null);
  const kind = followKind(id);
  // Where it already stands out there is nothing to add, nor anything to dismiss.
  const hint = again === id && !following && !strong;

  useEffect(() => {
    const visit = noteVisit(readVisits(), id, Date.now());
    writeVisits(visit.visits);
    if (visit.again) setAgain(id);
  }, [id]);
  useEffect(() => {
    if (hint) track({ name: 'follow_hint', params: { kind, action: 'shown' } });
  }, [hint, kind]);

  if (compact) return <FollowButton id={id} source={hint ? 'hint' : source} label={label} variant={hint ? 'default' : 'outline'} className={className} />;
  return (
    <div
      className={cn(
        'flex min-h-14 items-center gap-3 rounded-2xl border border-transparent py-1.5 pr-1',
        (hint || strong) && 'border-gilt/60 bg-gilt/15 pl-1.5',
        strong && 'flex-wrap',
        className,
      )}
    >
      <FollowButton id={id} source={hint ? 'hint' : source} label={label} variant={hint || strong ? 'default' : 'outline'} />
      <p className={cn('min-w-0 flex-1 text-sm leading-snug text-muted-foreground', strong && 'basis-52 px-1.5')}>
        {following ? (
          <>
            Te avisamos cuando cambie.{' '}
            <Link href={FOLLOWS_PATH} className="font-medium text-foreground underline underline-offset-4">
              Ver tus avisos
            </Link>
          </>
        ) : hint ? (
          <span className="text-foreground">Ya lo miraste otro día. ¿Te avisamos si cambia?</span>
        ) : (
          (gives ?? GIVES[kind])
        )}
      </p>
      {hint ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label="No, gracias"
          onClick={() => {
            restOffers();
            setAgain(null);
            track({ name: 'follow_hint', params: { kind, action: 'dismissed' } });
          }}
        >
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
