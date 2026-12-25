'use client';

import { ArrowRight, Heart, Store, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccountPanel } from '@/components/auth/account';
import { useAuth } from '@/components/auth/auth-store';
import { SectionHeading } from '@/components/layout/page-header';
import { OrderButtons } from '@/components/order/order-buttons';
import { PlaceReachNote, usePlaceReach } from '@/components/order/place-reach';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { hardlyServes } from '@/lib/delivery';
import { addFavorite, contactId, favoriteQuery, freshen, REFRESH_BATCH, type Favorite, type FavoriteUpdate } from '@/lib/favorites';
import { price, seen, thumbnail } from '@/lib/format';
import { orderLinks } from '@/lib/order-channels';
import { FavoriteButton } from './favorite-button';
import { favoriteStore, useFavorites } from './favorite-store';

const noChange = () => () => {};

type Shown = ReturnType<typeof freshen>;

/** Today's prices and contacts of the list, asked once per favorite while the page is open. What was saved shows meanwhile. */
function useUpdates(items: Favorite[]): Record<string, FavoriteUpdate> {
  const [updates, setUpdates] = useState<Record<string, FavoriteUpdate>>({});
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const missing = items.filter((item) => !asked.current.has(item.id) && favoriteQuery(item.id, item.name));
    for (const item of missing) asked.current.add(item.id);
    void (async () => {
      for (let start = 0; start < missing.length; start += REFRESH_BATCH) {
        try {
          const response = await fetch('/api/favoritos', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ items: missing.slice(start, start + REFRESH_BATCH).map(({ id, name }) => ({ id, name })) }),
          });
          if (!response.ok) return;
          const { updates: found } = (await response.json()) as { updates: Record<string, FavoriteUpdate> };
          setUpdates((known) => ({ ...known, ...found }));
        } catch {
          return;
        }
      }
    })();
  }, [items]);
  return updates;
}

function FavoriteCard({ favorite, onRemove }: { favorite: Shown; onRemove: (id: string) => void }) {
  const { id, kind, name, detail, href, image, order, closed } = favorite;
  const Icon = kind === 'lugar' ? Store : UtensilsCrossed;
  const vendorId = contactId(id);
  // Near is what one expects of a favorite; far or without delivery is worth saying before the call.
  const served = usePlaceReach(favorite.place ?? null);
  const unlikely = served != null && hardlyServes(served.reach);
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground/60">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbnail(image, 64)} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
          ) : (
            <Icon className="size-6" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-lg leading-snug font-bold">
            <Link href={href} className="line-clamp-2 underline-offset-4 hover:underline">
              {name}
            </Link>
          </h3>
          {detail ? <p className="line-clamp-2 text-sm text-muted-foreground">{detail}</p> : null}
          {closed ? (
            <p className="text-sm font-medium text-destructive">Cerró definitivamente, según Google Maps</p>
          ) : favorite.price ? (
            <p className="tabular text-sm">
              <span className="font-semibold">{price(favorite.price)}</span> <span className="text-xs text-muted-foreground">{seen(favorite.seenAt)}</span>
            </p>
          ) : null}
        </div>
        <FavoriteButton favorite={favorite} onRemove={() => onRemove(id)} />
      </div>
      {unlikely ? <PlaceReachNote served={served} /> : null}
      {vendorId && orderLinks(order).length > 0 ? (
        <OrderButtons channels={order} vendorId={vendorId} place={detail && kind === 'linea' ? detail : name} quiet={unlikely} className="mt-auto" />
      ) : (
        <Button variant="outline" asChild className="mt-auto w-full">
          <Link href={href}>
            {kind === 'plato' ? 'Ver dónde pedir' : closed ? 'Ver el local' : 'Ver el local y cómo pedir'}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      )}
    </li>
  );
}

function Group({ id, title, items, onRemove }: { id: string; title: string; items: Shown[]; onRemove: (id: string) => void }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mb-10">
      <SectionHeading id={id} title={title} />
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((favorite) => (
          <FavoriteCard key={favorite.id} favorite={favorite} onRemove={onRemove} />
        ))}
      </ul>
    </section>
  );
}

/** /favoritos: what the visitor saved, each with its order buttons. Everything comes from the browser (and the account). */
export function FavoriteList() {
  const { items } = useFavorites();
  const auth = useAuth();
  const updates = useUpdates(items);
  // A heart is easy to hit by mistake: what was just taken out can come back, until the account changes (a shared computer).
  const [removed, setRemoved] = useState<Favorite | null>(null);
  useEffect(() => setRemoved(null), [auth.status]);
  // The server and the first render know no list: a skeleton, not "you have none".
  const ready = useSyncExternalStore(
    noChange,
    () => true,
    () => false,
  );

  if (!ready) {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
        {[0, 1].map((index) => (
          <Skeleton key={index} className="h-40 rounded-2xl" />
        ))}
      </div>
    );
  }

  // From the list itself: `shown` has today's data over what was saved.
  const remove = (id: string) => setRemoved(items.find((item) => item.id === id) ?? null);
  const undone = removed && items.some((item) => item.id === removed.id);
  const shown = items.map((item) => freshen(item, updates[item.id]));
  return (
    <>
      <div role="status">
        {removed && !undone ? (
          <p className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/60 py-1 pr-1 pl-4 text-sm">
            <span className="min-w-0 truncate">Sacaste «{removed.name}».</span>
            <Button variant="ghost" onClick={() => favoriteStore.set(addFavorite(favoriteStore.get(), removed))}>
              Deshacer
            </Button>
          </p>
        ) : null}
      </div>
      {items.length === 0 ? (
        <div className="mb-10 rounded-2xl border border-dashed border-border bg-muted/40 px-5 py-10 text-center">
          <Heart className="mx-auto size-10 text-ember" aria-hidden="true" />
          <h2 className="mt-3 font-heading text-xl font-bold">Todavía no guardaste nada</h2>
          <p className="mx-auto mt-1 max-w-md text-muted-foreground">
            Tocá el corazón de una comida o un local. Acá te queda con el botón para llamar, escribir o entrar a su web.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/platos">Elegir una comida</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/restaurantes">Ver restaurantes</Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Group id="comidas" title="Comidas" items={shown.filter((item) => item.kind !== 'lugar')} onRemove={remove} />
          <Group id="restaurantes" title="Restaurantes" items={shown.filter((item) => item.kind === 'lugar')} onRemove={remove} />
        </>
      )}
      {auth.status === 'signed-in' && !auth.syncError && !auth.favoritesError ? null : (
        <section aria-label="Tu cuenta" className="max-w-md rounded-2xl border border-border bg-card p-4">
          <AccountPanel />
        </section>
      )}
    </>
  );
}
