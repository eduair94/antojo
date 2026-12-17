import { MapPin } from 'lucide-react';
import Link from 'next/link';
import type { Place, PlaceProductHit } from '@/lib/catalog';
import { amount, cityName, distance } from '@/lib/format';
import { placePath } from '@/lib/places';

function where(place: Place, branches: number): string | null {
  const near = distance(place.distanceMeters);
  const city = place.cityName ?? cityName(place.city);
  const chain = branches > 1 ? `${branches} locales` : null;
  return [near, city, chain].filter(Boolean).join(' · ') || null;
}

/**
 * Dishes read from restaurants' own menus (places not on PedidosYa), each
 * linking to the place's page. Prices are what the place charges to eat
 * there, so they sit apart from the delivery offers.
 */
export function PlaceProductList({ hits, caption }: { hits: PlaceProductHit[]; caption: string }) {
  const rows = hits.flatMap(({ product, place, branches }) => (place ? [{ product, place, branches }] : []));
  if (rows.length === 0) return null;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label={caption}>
      {rows.map(({ product, place, branches }) => {
        const location = where(place, branches);
        return (
          <li key={product.id}>
            <Link
              href={`${placePath(place)}#carta`}
              className="flex items-start justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none sm:px-5"
            >
              <div className="min-w-0 space-y-1">
                <p className="leading-snug font-bold break-words">{product.name}</p>
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{place.name}</span>
                  {product.section ? ` · ${product.section}` : null}
                </p>
                {location ? (
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{location}</span>
                  </p>
                ) : null}
              </div>
              <span className="tabular shrink-0 font-bold">{amount(product.price, product.currency)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
