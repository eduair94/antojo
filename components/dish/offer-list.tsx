import { MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { GalleryRoot, GalleryThumb, type GalleryPhoto } from '@/components/gallery/photo-gallery';
import type { ProductHit } from '@/lib/catalog';
import { acceptsDirectOrders } from '@/lib/contacts';
import { distance, perUnit, price, seen, thumbnail } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Props {
  hits: ProductHit[];
  /** Accessible name of the list ("Dónde comer ramen en Montevideo…"). */
  caption: string;
  /** Rank of the first row (pagination). */
  startRank?: number;
  /** Mark the first row as the best price: only when it really is the best of the whole answer. */
  highlightFirst?: boolean;
  /** Gallery context reported to analytics. */
  context: string;
}

function where(hit: ProductHit): string | null {
  return distance(hit.vendor.distanceMeters) ?? hit.vendor.address?.street ?? null;
}

/**
 * Places for a dish, ranked as the query ranked them. Every product photo
 * opens the gallery, which then pages through all the photos of the list.
 * Places with a phone or WhatsApp to order from say "Pedido directo".
 */
export function OfferList({ hits, caption, startRank = 1, highlightFirst = true, context }: Props) {
  if (hits.length === 0) return null;
  const photos: GalleryPhoto[] = [];
  const photoIndex = new Map<string, number>();
  for (const hit of hits) {
    if (!hit.product.image) continue;
    photoIndex.set(`${hit.vendor.id}-${hit.product.id}`, photos.length);
    photos.push({
      src: thumbnail(hit.product.image, 600),
      alt: `${hit.product.name}, foto publicada por ${hit.vendor.name ?? 'el local'}`,
      title: hit.product.name,
      detail: [hit.vendor.name, price(hit.product.price), seen(hit.product.observedAt)].filter(Boolean).join(' · '),
    });
  }

  return (
    <GalleryRoot photos={photos} label="Fotos de los locales" context={context}>
      <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label={caption}>
        {hits.map((hit, index) => {
          const rank = startRank + index;
          const best = highlightFirst && index === 0 && startRank === 1;
          const key = `${hit.vendor.id}-${hit.product.id}`;
          const photo = photoIndex.get(key);
          const place = where(hit);
          const direct = acceptsDirectOrders(hit.vendor);
          const unit = perUnit(hit.product);
          const discounted = hit.product.originalPrice != null && hit.product.originalPrice > (hit.product.price ?? 0);
          return (
            <li key={key} className={cn('flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4', best && 'bg-gilt/15')}>
              <span
                className={cn(
                  'tabular flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                  best ? 'bg-ember text-ember-foreground' : 'bg-muted text-muted-foreground',
                )}
                aria-label={best ? `Puesto ${rank}, el más barato` : `Puesto ${rank}`}
              >
                {rank}
              </span>
              {photo != null ? (
                <GalleryThumb index={photo} label={`Ver foto de ${hit.product.name} en ${hit.vendor.name ?? 'el local'}`} className="size-14 shrink-0 sm:size-16">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbnail(hit.product.image!, 64)} alt="" width={64} height={64} loading="lazy" className="size-full object-cover" />
                </GalleryThumb>
              ) : (
                <span className="size-14 shrink-0 rounded-lg bg-muted sm:size-16" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/local/${hit.vendor.id}`} className="block truncate font-semibold text-foreground underline-offset-4 hover:underline">
                  {hit.vendor.name ?? 'Local sin nombre'}
                </Link>
                <p className="line-clamp-2 text-sm text-muted-foreground sm:line-clamp-1">
                  {hit.product.name}
                  <span className="text-muted-foreground"> · {seen(hit.product.observedAt)}</span>
                </p>
                {place || direct ? (
                  <p className="mt-0.5 flex items-center gap-3 truncate text-xs text-muted-foreground">
                    {place ? (
                      <span className="flex min-w-0 items-center gap-1">
                        <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{place}</span>
                      </span>
                    ) : null}
                    {direct ? (
                      <span className="flex shrink-0 items-center gap-1 font-medium text-primary">
                        <Phone className="size-3.5" aria-hidden="true" />
                        Pedido directo
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>
              <div className="shrink-0 text-right">
                {discounted ? <s className="tabular block text-xs text-muted-foreground">{price(hit.product.originalPrice)}</s> : null}
                <span className={cn('tabular text-lg font-bold sm:text-xl', best ? 'text-ember' : 'text-foreground')}>{price(hit.product.price)}</span>
                {unit ? <span className="tabular block text-xs text-muted-foreground">{unit}</span> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </GalleryRoot>
  );
}
