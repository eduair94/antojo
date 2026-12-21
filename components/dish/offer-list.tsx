import { MapPin, Phone, UtensilsCrossed } from 'lucide-react';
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
  /**
   * `cards`: from 768 px the same rows become a grid of cards (photo on top,
   * dish as the title, like the dish cards), for long lists where the photo
   * sells the line; phones keep the compact list. `list` (default): rows at
   * every width.
   */
  layout?: 'list' | 'cards';
  /** Show each row's position: only when the order means something (cheapest, nearest), not for the newest lines. */
  ranked?: boolean;
}

function where(hit: ProductHit): string | null {
  return distance(hit.vendor.distanceMeters) ?? hit.vendor.address?.street ?? null;
}

/**
 * Places for a dish, ranked as the query ranked them. Every product photo
 * opens the gallery, which then pages through all the photos of the list.
 * Places with a phone or WhatsApp to order from say "Pedido directo".
 * One markup serves both layouts: the card grid only restyles it from `md`.
 */
export function OfferList({ hits, caption, startRank = 1, highlightFirst = true, context, layout = 'list', ranked = true }: Props) {
  if (hits.length === 0) return null;
  const cards = layout === 'cards';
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
      <ol
        className={cn(
          'divide-y divide-border overflow-hidden rounded-xl border border-border bg-card',
          // The list's frame and dividers give way to a grid of separate cards.
          cards && 'md:grid md:grid-cols-3 md:gap-4 md:divide-y-0 md:overflow-visible md:rounded-none md:border-0 md:bg-transparent xl:grid-cols-4',
        )}
        aria-label={caption}
      >
        {hits.map((hit, index) => {
          const rank = startRank + index;
          const best = highlightFirst && index === 0 && startRank === 1;
          const key = `${hit.vendor.id}-${hit.product.id}`;
          const photo = photoIndex.get(key);
          const place = where(hit);
          const direct = acceptsDirectOrders(hit.vendor);
          const unit = perUnit(hit.product);
          const discounted = hit.product.originalPrice != null && hit.product.originalPrice > (hit.product.price ?? 0);
          const image = hit.product.image;
          return (
            <li
              key={key}
              className={cn(
                'flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4',
                best && 'bg-gilt/15',
                cards &&
                  'md:relative md:flex-col md:items-stretch md:gap-0 md:overflow-hidden md:rounded-xl md:border md:border-border md:bg-card md:p-0 md:transition-[box-shadow,translate] md:duration-200 md:focus-within:ring-3 md:focus-within:ring-ring/50 md:hover:-translate-y-0.5 md:hover:shadow-md md:active:translate-y-0',
                cards && best && 'md:border-gilt md:bg-gilt/15',
              )}
            >
              {ranked ? (
                <span
                  className={cn(
                    'tabular flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                    best ? 'bg-ember text-ember-foreground' : 'bg-muted text-muted-foreground',
                    // On a card the rank sits on the photo's corner; taps go through to the photo.
                    cards && 'md:pointer-events-none md:absolute md:top-2 md:left-2 md:z-20 md:shadow-sm',
                    cards && !best && 'md:bg-card md:text-foreground',
                  )}
                  aria-label={best ? `Puesto ${rank}, el más barato` : `Puesto ${rank}`}
                >
                  {rank}
                </span>
              ) : null}
              {photo != null && image ? (
                <GalleryThumb
                  index={photo}
                  label={`Ver foto de ${hit.product.name} en ${hit.vendor.name ?? 'el local'}`}
                  // Above the card's stretched link, so a tap on the photo opens the gallery.
                  className={cn('size-14 shrink-0 sm:size-16', cards && 'md:z-10 md:aspect-[4/3] md:size-auto md:w-full md:rounded-none')}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={thumbnail(image, 64)}
                    // A card shows the photo big: offer the larger file and let the browser pick.
                    srcSet={cards ? `${thumbnail(image, 64)} 64w, ${thumbnail(image, 320)} 320w` : undefined}
                    sizes={cards ? '(min-width: 768px) 320px, 64px' : undefined}
                    alt=""
                    width={64}
                    height={64}
                    loading="lazy"
                    className="size-full object-cover"
                  />
                </GalleryThumb>
              ) : (
                <span
                  className={cn(
                    'flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground/50 sm:size-16',
                    cards && 'md:aspect-[4/3] md:size-auto md:w-full md:rounded-none',
                  )}
                  aria-hidden="true"
                >
                  <UtensilsCrossed className={cn('size-6', cards && 'md:size-10')} />
                </span>
              )}
              <div className={cn('min-w-0 flex-1', cards && 'md:flex md:flex-col md:gap-1 md:px-3 md:pt-3')}>
                <Link
                  href={`/local/${hit.vendor.id}`}
                  className={cn(
                    'block truncate font-semibold text-foreground underline-offset-4 hover:underline',
                    // The whole card leads to the place, as the dish cards do.
                    cards && 'md:text-sm md:font-medium md:after:absolute md:after:inset-0 md:focus-visible:outline-none',
                  )}
                >
                  {hit.vendor.name ?? 'Local sin nombre'}
                </Link>
                <p
                  className={cn(
                    'line-clamp-2 text-sm text-muted-foreground sm:line-clamp-1',
                    // On a card the dish is the title, above the place.
                    cards && 'md:order-first md:line-clamp-2 md:text-base md:leading-snug md:font-bold md:text-foreground',
                  )}
                >
                  {hit.product.name}
                  <span className={cn('text-muted-foreground', cards && 'md:hidden')}> · {seen(hit.product.observedAt)}</span>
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
              <div className={cn('shrink-0 text-right', cards && 'md:flex md:flex-wrap md:items-baseline md:gap-x-2 md:px-3 md:pt-2 md:pb-3 md:text-left')}>
                {discounted ? <s className={cn('tabular block text-xs text-muted-foreground', cards && 'md:order-1')}>{price(hit.product.originalPrice)}</s> : null}
                <span className={cn('tabular text-lg font-bold sm:text-xl', best ? 'text-ember' : 'text-foreground')}>{price(hit.product.price)}</span>
                {unit ? <span className={cn('tabular block text-xs text-muted-foreground', cards && 'md:order-2')}>{unit}</span> : null}
                {cards ? <span className="hidden text-xs text-muted-foreground md:order-3 md:ml-auto md:inline">{seen(hit.product.observedAt)}</span> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </GalleryRoot>
  );
}
