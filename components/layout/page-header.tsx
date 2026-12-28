import type { ReactNode } from 'react';
import { FEEDBACK_HASH } from '@/lib/feedback';
import { cn } from '@/lib/utils';

/** Title block of a page: H1, an optional lede and anything below it (badges, stats, a search box). */
export function PageHeader({ title, lede, children, id = 'titulo', className }: { title: ReactNode; lede?: ReactNode; children?: ReactNode; id?: string; className?: string }) {
  return (
    <header className={cn('mb-8 space-y-3', className)}>
      <h1 id={id} className="text-3xl leading-tight font-extrabold tracking-tight text-foreground sm:text-4xl">
        {title}
      </h1>
      {lede ? <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">{lede}</p> : null}
      {children}
    </header>
  );
}

/** Section heading with an optional action link on the right. */
export function SectionHeading({ id, title, lede, action }: { id: string; title: ReactNode; lede?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div className="space-y-1">
        {/* Links to the section (the pager's #anchor) stop below the sticky header. */}
        <h2 id={id} className="scroll-mt-[calc(var(--header-h)+1rem)] text-2xl font-bold tracking-tight">
          {title}
        </h2>
        {lede ? <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">{lede}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Big number with its label, for price summaries. */
export function Stat({ label, value, accent = false }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className={`tabular mt-1 text-2xl font-bold ${accent ? 'text-ember' : 'text-foreground'}`}>{value}</dd>
    </div>
  );
}

/** A message in place of data. `report` (a catalog read that failed) adds the link that opens the bug report. */
export function Notice({ children, report = false }: { children: ReactNode; report?: boolean }) {
  return (
    <p className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-6 text-center text-muted-foreground">
      {children}
      {report ? (
        <>
          {' '}
          <a href={FEEDBACK_HASH.bug} className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
            Reportar un error
          </a>
        </>
      ) : null}
    </p>
  );
}
