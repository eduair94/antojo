'use client';

import { ChevronDown, ListChecks } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { MIN_SHARED_ENTRIES, OWN_TOPS_PATH, STARTING_ENTRIES } from '@/lib/own-tops';
import { asPick, progressText, type NewTried } from '@/lib/tried';
import { cn } from '@/lib/utils';
import { MakeTop } from './make-top';
import { useOwnTops } from './own-top-store';
import { ProgressBar } from './progress-bar';
import { TriedButton } from './tried-button';
import { useTried } from './tried-store';

/**
 * Under the board of a ranking: how many of its places the visitor tried, the
 * whole list to mark them at one tap each, and a top of their own out of it.
 */
export function TopProgress({ food, entries }: { food: string; entries: readonly NewTried[] }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const { items } = useTried();
  const hasTops = useOwnTops().items.length > 0;
  const marked = new Set(items.map((item) => item.id));
  // In the order of this ranking: the person changes it to theirs.
  const tried = entries.filter((entry) => marked.has(entry.id));
  const enough = tried.length >= MIN_SHARED_ENTRIES;
  return (
    <div id="probaste" className="mt-4 scroll-mt-[calc(var(--header-h)+1rem)] rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56 space-y-2">
          <p className="tabular font-heading text-lg font-bold" role="status">
            {progressText(tried.length, entries.length)}
          </p>
          {tried.length > 0 ? (
            <ProgressBar done={tried.length} total={entries.length} />
          ) : (
            <p className="text-sm text-muted-foreground">Marcalos y llevá la cuenta. Después armá tu propio top.</p>
          )}
        </div>
        <Button type="button" variant="outline" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <ListChecks aria-hidden="true" />
          {open ? 'Cerrar la lista' : 'Marcar los que probé'}
          <ChevronDown className={cn('transition-transform', open && 'rotate-180')} aria-hidden="true" />
        </Button>
      </div>
      <ul id={id} hidden={!open} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {entries.map((entry) => (
          <li key={entry.id} className="flex">
            <TriedButton item={entry} variant="row" />
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <MakeTop
          from={enough ? 'tried' : 'ranking'}
          title={`Mi top de ${food.toLowerCase()}`}
          entries={(enough ? tried : entries.slice(0, STARTING_ENTRIES)).map(asPick)}
          variant={enough ? 'default' : 'ghost'}
        >
          {enough ? `Ordenar mis ${tried.length} en un top` : 'Hacer mi versión de este top'}
        </MakeTop>
        {hasTops || items.length > 0 ? (
          <Link href={OWN_TOPS_PATH} className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline underline-offset-4 hover:decoration-2">
            Mis tops
          </Link>
        ) : null}
      </div>
    </div>
  );
}
