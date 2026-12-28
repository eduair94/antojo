'use client';

import { ListOrdered } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { AccountPanel } from '@/components/auth/account';
import { useAuth } from '@/components/auth/auth-store';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { useListsReady } from '@/components/saved/saved-store';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { OWN_TOPS_PATH, ownTopPath, topTitle, type OwnTop } from '@/lib/own-tops';
import { asPick, progressText, triedDishes, triedInTop, type TriedBook } from '@/lib/tried';
import { MakeTop } from './make-top';
import { restoreTop, useOwnTops } from './own-top-store';
import { ProgressBar } from './progress-bar';
import { TopEditor } from './top-editor';
import { useTried } from './tried-store';

/** A ranking of the site, for its progress. */
export interface Food {
  slug: string;
  name: string;
  href: string;
  total: number;
}

/** /mis-tops: the visitor's tops and what they tried, or one top being edited (?top=). */
export function MyTops({ foods }: { foods: readonly Food[] }) {
  const editing = useSearchParams().get('top');
  const { items } = useOwnTops();
  const ready = useListsReady();
  const [deleted, setDeleted] = useState<OwnTop | null>(null);
  const top = editing ? items.find((item) => item.id === editing) : undefined;

  if (!ready) return <Skeleton className="h-64 w-full rounded-2xl" />;
  if (top) return <TopEditor key={top.id} top={top} onDelete={setDeleted} />;
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Tops', href: '/tops' },
          { name: 'Mis tops', href: OWN_TOPS_PATH },
        ]}
      />
      <PageHeader title="Mis tops" lede="Tu ranking de lugares y platos. Es privado hasta que lo compartas." />
      <div role="status">
        {deleted && !items.some(({ id }) => id === deleted.id) ? (
          <p className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/60 py-1 pr-1 pl-4 text-sm">
            <span className="min-w-0 truncate" data-clarity-mask="true">
              Borraste «{topTitle(deleted)}».
            </span>
            <Button variant="ghost" onClick={() => restoreTop(deleted)}>
              Deshacer
            </Button>
          </p>
        ) : null}
      </div>
      {editing && deleted?.id !== editing ? (
        <p role="status" className="mb-4 rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm">
          Ese top no está en este dispositivo. Si lo hiciste en otro, entrá con tu cuenta también ahí.
        </p>
      ) : null}
      <OwnTops tops={items} />
      <TriedSummary foods={foods} />
      <AccountCard />
    </>
  );
}

function OwnTops({ tops }: { tops: readonly OwnTop[] }) {
  if (tops.length === 0) {
    return (
      <div className="mb-12 rounded-2xl border border-dashed border-border bg-muted/40 px-5 py-10 text-center">
        <ListOrdered className="mx-auto size-10 text-ember" aria-hidden="true" />
        <h2 className="mt-3 font-heading text-xl font-bold">Hacé tu primer top</h2>
        <p className="mx-auto mt-1 max-w-md text-muted-foreground">Elegí lugares o platos, ponelos en orden y contá por qué. Después lo mandás con un enlace.</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <MakeTop from="empty">Empezar de cero</MakeTop>
          <Button variant="outline" asChild>
            <Link href="/tops">Partir de un top de Antojo</Link>
          </Button>
        </div>
      </div>
    );
  }
  return (
    <section aria-label="Tus tops" className="mb-12">
      <ul className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-clarity-mask="true">
        {tops.map((top) => (
          <li key={top.id} className="flex min-w-0">
            <Link
              href={ownTopPath(top.id)}
              className="flex w-full min-w-0 flex-col rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className="font-heading text-lg leading-snug font-bold break-words">{topTitle(top)}</span>
              <ol className="mt-2 mb-3 space-y-0.5 text-sm text-muted-foreground">
                {top.entries.slice(0, 3).map((entry, index) => (
                  <li key={`${index}-${entry.name}`} className="truncate">
                    <span className="tabular font-semibold">{index + 1}.</span> {entry.name}
                  </li>
                ))}
              </ol>
              <span className="tabular mt-auto text-sm font-medium">
                {top.entries.length} {top.entries.length === 1 ? 'puesto' : 'puestos'} ·{' '}
                {top.shared ? (top.shared.version === top.savedAt ? 'Compartido' : 'Compartido, con cambios sin publicar') : 'Privado'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <MakeTop from="empty" variant="outline">
        Nuevo top
      </MakeTop>
    </section>
  );
}

function TriedSummary({ foods }: { foods: readonly Food[] }) {
  const book: TriedBook = useTried();
  const dishes = triedDishes(book);
  const started = foods.map((food) => ({ ...food, done: triedInTop(book, food.slug).length })).filter(({ done }) => done > 0);
  return (
    <section aria-labelledby="probe" className="mb-12">
      <SectionHeading id="probe" title="Lo que probé" lede="Tocá «Lo probé» en un plato o en los lugares de un top." />
      {started.length > 0 ? (
        <ul className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {started.map(({ slug, name, href, total, done }) => (
            <li key={slug} className="flex min-w-0">
              <Link
                href={href}
                className="w-full min-w-0 space-y-2 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="block font-bold">{name}</span>
                {/* The other view of a ranking may list places this one does not. */}
                <span className="tabular block text-sm text-muted-foreground">{progressText(done, Math.max(total, done))}</span>
                <ProgressBar done={done} total={total} />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {dishes.length > 0 ? (
        <div className="mb-6 space-y-3">
          <h3 className="font-bold">
            {dishes.length} {dishes.length === 1 ? 'plato' : 'platos'}
          </h3>
          <ChipList items={dishes.flatMap(({ name, href }) => (href ? [{ href, label: name }] : []))} label="Platos que probaste" rows={3} />
          {dishes.length > 1 ? (
            <MakeTop from="tried" title="Mis platos preferidos" entries={dishes.map(asPick)} variant="outline">
              Ordenarlos en un top
            </MakeTop>
          ) : null}
        </div>
      ) : null}
      {started.length + dishes.length < 3 ? (
        <ChipList
          items={foods.filter(({ slug }) => !started.some((food) => food.slug === slug)).map(({ name, href }) => ({ href, label: name }))}
          label="Tops para empezar"
          rows={2}
        />
      ) : null}
    </section>
  );
}

/** Asks for an account, or says what it is not taking. Nothing when all is well. */
function AccountCard() {
  const auth = useAuth();
  // Unknown: a session is being restored, so not a form that would vanish.
  if (auth.status === 'unknown' || (auth.status === 'signed-in' && !auth.listsError)) return null;
  return (
    <section aria-label="Tu cuenta" className="max-w-md rounded-2xl border border-border bg-card p-4">
      <AccountPanel />
    </section>
  );
}
