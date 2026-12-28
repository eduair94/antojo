'use client';

import { Check, Circle } from 'lucide-react';
import { offerSignIn } from '@/components/auth/ask-sign-in';
import { track } from '@/lib/analytics';
import { dropItem, hasItem, putItem } from '@/lib/saved-list';
import { TRIED_BEFORE_OFFER } from '@/lib/sign-in';
import { MAX_TRIED, type NewTried } from '@/lib/tried';
import { cn } from '@/lib/utils';
import { triedStore, useTried } from './tried-store';

/**
 * "Lo probé": marks a place of a top, or a dish. No account needed; after a few
 * marks the sign-in prompt offers to keep them in one. `row` is a line of the
 * checklist, with the name of the thing.
 */
export function TriedButton({ item, variant = 'pill', className }: { item: NewTried; variant?: 'pill' | 'row'; className?: string }) {
  const tried = hasItem(useTried(), item.id);
  const toggle = () => {
    const book = triedStore.get();
    const next = tried ? dropItem(book, item.id) : putItem(book, { ...item, savedAt: Date.now() }, MAX_TRIED);
    triedStore.set(next);
    track({ name: 'tried', params: { kind: item.id.startsWith('top:') ? 'lugar' : 'plato', action: tried ? 'remove' : 'add' } });
    if (!tried && next.items.length >= TRIED_BEFORE_OFFER) void offerSignIn('tried');
  };
  const Icon = tried ? Check : Circle;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={tried}
      aria-label={variant === 'pill' ? `Probé ${item.name}` : undefined}
      className={cn(
        'inline-flex min-h-10 items-center gap-2 border text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        variant === 'pill' ? 'shrink-0 rounded-full px-3.5' : 'w-full rounded-xl px-3 py-1.5 text-left leading-tight',
        tried ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/85' : 'border-border bg-background hover:bg-muted',
        className,
      )}
    >
      <Icon className={cn('size-4 shrink-0', !tried && 'text-muted-foreground')} aria-hidden="true" />
      <span className="min-w-0 break-words">{variant === 'pill' ? 'Lo probé' : item.name}</span>
    </button>
  );
}

/** On the board: a mark by the places already tried. */
export function TriedTick({ id }: { id: string }) {
  if (!hasItem(useTried(), id)) return null;
  return (
    <span className="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
      <Check className="size-3.5" aria-hidden="true" />
      <span className="sr-only">Ya lo probaste</span>
    </span>
  );
}
