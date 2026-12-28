'use client';

import { Bell, Search, Store, UtensilsCrossed, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { askSignIn } from '@/components/auth/ask-sign-in';
import { useAuth } from '@/components/auth/auth-store';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { track } from '@/lib/analytics';
import { dishSubject } from '@/lib/follow/ids';
import type { FollowKind } from '@/lib/follow/subject';
import type { FollowBookView, FollowView } from '@/lib/follow/view';
import { follow, loadFollows, unfollow, useFollowBook, type Answer } from './follow-store';
import { NoticeSettings } from './notice-settings';

type ZoneGroups = { label: string; options: { value: string; label: string }[] }[];

const ICON = { lugar: Store, plato: UtensilsCrossed, busqueda: Search } satisfies Record<FollowKind, typeof Store>;
/** What each thing is followed for, while there is no news of it. */
const WATCHED: Record<FollowKind, string> = {
  lugar: 'Miramos sus precios y sus platos nuevos.',
  plato: 'Miramos el precio más bajo y, si son pocos, quién más lo vende.',
  busqueda: 'Miramos los resultados y el precio más bajo.',
};

const day = new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'long', timeZone: 'America/Montevideo' });

/** A dish is followed in one place at a time: the one chosen takes the place of the other. */
function ZoneSelect({ item, zones, busy, onChange }: { item: FollowView; zones: ZoneGroups; busy: boolean; onChange: (id: string) => void }) {
  const [path, zona = ''] = item.id.slice('plato:'.length).split('@');
  return (
    <div className="sm:w-52">
      <NativeSelect aria-label={`Dónde seguir ${item.name}`} value={zona} disabled={busy} onChange={(event) => onChange(dishSubject(path, event.target.value || undefined))}>
        <option value="">Todo Uruguay</option>
        {zones.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </optgroup>
        ))}
      </NativeSelect>
    </div>
  );
}

function FollowItem({ item, zones, busy, onMove, onRemove }: { item: FollowView; zones: ZoneGroups; busy: boolean; onMove: (id: string) => void; onRemove: () => void }) {
  const Icon = ICON[item.kind];
  return (
    <li className="flex min-w-0 items-start gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
      <Icon className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <h3 className="font-heading text-lg leading-snug font-bold">
            <Link href={item.href} className="break-words underline-offset-4 hover:underline">
              {item.name}
            </Link>
          </h3>
          <p className="text-sm text-muted-foreground">{item.gone ? 'Ya no lo encontramos en el catálogo. Si vuelve, seguimos.' : WATCHED[item.kind]}</p>
        </div>
        {item.kind === 'plato' && zones.length > 0 ? <ZoneSelect item={item} zones={zones} busy={busy} onChange={onMove} /> : null}
      </div>
      <Button variant="ghost" size="icon" disabled={busy} aria-label={`Dejar de seguir ${item.name}`} onClick={onRemove}>
        <X aria-hidden="true" />
      </Button>
    </li>
  );
}

/** Everything told lately, newest first, one card per followed thing. */
function Latest({ follows }: { follows: FollowView[] }) {
  const changed = follows.filter(({ news }) => news.length > 0).sort((a, b) => b.news[0].at - a.news[0].at);
  if (changed.length === 0) {
    return <Notice>Todavía no hay novedades. Miramos todo una vez por día: lo que cambie desde ahora aparece acá.</Notice>;
  }
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {changed.map(({ id, name, href, news }) => (
        <li key={id} className="min-w-0 rounded-2xl border border-border bg-card p-4">
          <h3 className="font-heading text-lg leading-snug font-bold">
            <Link href={href} className="break-words underline-offset-4 hover:underline">
              {name}
            </Link>
          </h3>
          <ul className="mt-1 space-y-2">
            {news.map(({ at, text }, index) => (
              <li key={index}>
                <span className="block text-xs text-muted-foreground">{day.format(at)}</span>
                {text}.
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

const WAYS = [
  { Icon: Store, title: 'Un local', text: 'Te avisamos si cambian sus precios o suma platos a la carta.', href: '/restaurantes', go: 'Buscar un local' },
  { Icon: UtensilsCrossed, title: 'Una comida', text: 'Te avisamos si baja el precio o la vende otro lugar.', href: '/platos', go: 'Elegir una comida' },
  { Icon: Search, title: 'Una búsqueda', text: 'Con tus filtros: te avisamos si aparece otro lugar o baja el precio.', href: '/buscar', go: 'Hacer una búsqueda' },
] as const;

/** Nothing followed yet, or nobody signed in: what can be followed and where the button is. */
function HowItWorks({ signedOut }: { signedOut: boolean }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-muted/40 px-4 py-8 sm:px-6">
      <div className="text-center">
        <Bell className="mx-auto size-10 text-ember" aria-hidden="true" />
        <h2 className="mt-3 font-heading text-xl font-bold">{signedOut ? 'Seguí lo que te gusta' : 'Todavía no seguís nada'}</h2>
        <p className="mx-auto mt-1 max-w-md text-muted-foreground">
          Tocá «Seguir» en su página. Si algo cambia te llega un aviso por correo o al celular, uno por día como máximo.
        </p>
        {signedOut ? (
          <Button className="mt-4" onClick={() => void askSignIn({ reason: 'follow' })}>
            Ingresar
          </Button>
        ) : null}
      </div>
      <ul className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
        {WAYS.map(({ Icon, title, text, href, go }) => (
          <li key={title} className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4">
            <p className="flex items-center gap-2 font-heading text-lg font-bold">
              <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
              {title}
            </p>
            <p className="mt-1 mb-3 flex-1 text-sm text-muted-foreground">{text}</p>
            <Button variant="outline" asChild>
              <Link href={href}>{go}</Link>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Loading() {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
      {[0, 1].map((index) => (
        <Skeleton key={index} className="h-32 rounded-2xl" />
      ))}
    </div>
  );
}

function Book({ book, zones }: { book: FollowBookView; zones: ZoneGroups }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removed, setRemoved] = useState<FollowView | null>(null);
  const run = async (work: () => Promise<Answer>): Promise<boolean> => {
    setBusy(true);
    const answer = await work();
    setBusy(false);
    setError(answer.ok ? null : answer.error);
    return answer.ok;
  };
  const remove = async (item: FollowView) => {
    if (!(await run(() => unfollow(item.id)))) return;
    setRemoved(item);
    track({ name: 'follow', params: { kind: item.kind, action: 'remove', source: 'manage' } });
  };
  const undo = async (item: FollowView) => {
    if (!(await run(() => follow(item.id)))) return;
    setRemoved(null);
    track({ name: 'follow', params: { kind: item.kind, action: 'add', source: 'manage' } });
  };
  const { follows } = book;
  return (
    <div className="space-y-10" data-clarity-mask="true">
      {/* In view however far down the list the one just removed was. */}
      <div role="status" className="under-header z-10 space-y-3 empty:hidden">
        {error ? <p className="rounded-xl border border-destructive/40 bg-card px-4 py-3 text-sm text-destructive">{error}</p> : null}
        {removed && !follows.some(({ id }) => id === removed.id) ? (
          <p className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card py-1 pr-1 pl-4 text-sm shadow-sm">
            <span className="min-w-0 truncate">Ya no seguís {removed.name}.</span>
            <Button variant="ghost" disabled={busy} onClick={() => void undo(removed)}>
              Deshacer
            </Button>
          </p>
        ) : null}
      </div>
      {follows.length === 0 ? (
        <HowItWorks signedOut={false} />
      ) : (
        <>
          <section aria-labelledby="cambio">
            <SectionHeading id="cambio" title="Lo que cambió" />
            <Latest follows={follows} />
          </section>
          <section aria-labelledby="sigo">
            <SectionHeading id="sigo" title="Lo que seguís" />
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {follows.map((item) => (
                <FollowItem key={item.id} item={item} zones={zones} busy={busy} onMove={(id) => void run(() => follow(id, item.id))} onRemove={() => void remove(item)} />
              ))}
            </ul>
          </section>
        </>
      )}
      <NoticeSettings book={book} />
    </div>
  );
}

/** /avisos: what the account follows, what changed and how it is told. */
export function FollowBook({ zones }: { zones: ZoneGroups }) {
  const auth = useAuth();
  const book = useFollowBook();
  const [error, setError] = useState<string | null>(null);
  const uid = auth.status === 'signed-in' ? auth.user.uid : null;
  const load = () => void loadFollows().then((answer) => setError(answer.ok ? null : answer.error));
  // Once per account: what the buttons left in memory may be hours old.
  useEffect(() => {
    if (uid) load();
  }, [uid]);

  if (auth.status === 'unknown') return <Loading />;
  if (!uid) return <HowItWorks signedOut />;
  if (book) return <Book book={book} zones={zones} />;
  if (!error) return <Loading />;
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/50 px-4 py-6 text-center">
      <p className="text-muted-foreground">{error}</p>
      <Button variant="outline" className="mt-3" onClick={load}>
        Probar de nuevo
      </Button>
    </div>
  );
}
