'use client';

import { Bell, BellRing, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { FollowSource } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { useFollow } from './use-follow';

/** The bell that follows a place, a dish or a search (lib/follow/subject.ts names each one). `label`: what it says before the tap. */
export function FollowButton({
  id,
  source,
  label = 'Seguir',
  variant = 'outline',
  className,
}: {
  id: string;
  source: FollowSource;
  label?: string;
  variant?: 'outline' | 'default';
  className?: string;
}) {
  const { following, busy, toggle } = useFollow(id, source);
  const Icon = busy ? LoaderCircle : following ? BellRing : Bell;
  return (
    <Button variant={following ? 'secondary' : variant} onClick={toggle} aria-pressed={following} aria-busy={busy} className={cn('rounded-full', className)}>
      <Icon className={cn(busy && 'animate-spin', following && !busy && 'text-ember')} aria-hidden="true" />
      {following ? 'Siguiendo' : label}
    </Button>
  );
}
