import { ExternalLink, MapPin } from 'lucide-react';
import Link from 'next/link';
import { TrackLink } from '@/components/analytics/track-link';
import { SectionHeading } from '@/components/layout/page-header';
import type { PlaceDish } from '@/lib/catalog';
import { dishPath } from '@/lib/dish-path';
import { cityName, distance, seen } from '@/lib/format';
import { placePath } from '@/lib/places';
import { dishOfProduct } from '@/lib/taxonomy';
import { hasPage } from '@/lib/taxonomy/schema';
import { sourceName, type UnpricedRow } from '@/lib/unpriced';

/** Where the dish was read and when, linked so the visitor can check it. */
function Source({ dish, placeId }: { dish: PlaceDish; placeId: string }) {
  return (
    <TrackLink
      href={dish.sourceUrl}
      rel="nofollow noopener"
      target="_blank"
      className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground underline underline-offset-2"
      event={{ name: 'outbound_place', params: { place_id: placeId, target: 'menu' } }}
    >
      <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
      <span>
        Lo nombra {sourceName(dish)}, {dish.publishedAt ? seen(dish.publishedAt).replace('visto', 'publicado') : seen(dish.seenAt)}
        <span className="sr-only"> (se abre en otra pestaña)</span>
      </span>
    </TrackLink>
  );
}

/** Places that make a dish and do not publish what it costs. Nothing when there are none. */
export function UnpricedPlaces({ rows, title, lede }: { rows: UnpricedRow[]; title: string; lede: string }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="sin-precio" className="mb-10">
      <SectionHeading id="sin-precio" title={title} lede={lede} />
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map(({ dish, place, branches }) => (
          <li key={place.id} className="flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-card p-4">
            <h3 className="leading-snug font-bold break-words">
              <Link href={placePath(place)} className="inline-flex min-h-10 items-center underline-offset-4 hover:underline">
                {place.name}
              </Link>
            </h3>
            <p className="text-sm break-words">{dish.name}</p>
            <p className="flex items-start gap-1 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">
                {[distance(place.distanceMeters), place.street, place.cityName ?? cityName(place.city), branches > 1 ? `${branches} locales` : null].filter(Boolean).join(' · ')}
              </span>
            </p>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3">
              <Source dish={dish} placeId={place.id} />
              <span className="text-sm font-medium">Sin precio publicado</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What a place says it makes without a price, each one linked to the dish's page when it has one. */
export function PlaceDishes({ dishes, placeId, name }: { dishes: PlaceDish[]; placeId: string; name: string }) {
  if (dishes.length === 0) return null;
  const sources = [...new Map(dishes.map((dish) => [sourceName(dish), dish])).values()];
  return (
    <section aria-labelledby="tambien-hace" className="mb-10">
      <SectionHeading id="tambien-hace" title="También hace" lede={`Platos que ${name} nombra y de los que no encontramos el precio. Consultalo con el local.`} />
      <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3" aria-label={`Platos sin precio de ${name}`}>
        {dishes.map((dish) => {
          const page = dishOfProduct(dish.name);
          return (
            <li key={dish.id} className="min-w-0 border-b border-border py-2">
              {page && hasPage(page) ? (
                <Link href={dishPath(page)} prefetch={false} className="inline-flex min-h-10 items-center font-medium break-words underline-offset-4 hover:underline">
                  {dish.name}
                </Link>
              ) : (
                <span className="inline-flex min-h-10 items-center font-medium break-words">{dish.name}</span>
              )}
              {dish.description ? <p className="line-clamp-2 text-sm text-muted-foreground">{dish.description}</p> : null}
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap gap-x-6">
        {sources.map((dish) => (
          <Source key={dish.id} dish={dish} placeId={placeId} />
        ))}
      </div>
    </section>
  );
}
