import { MapPin, Phone, PhoneOff, UtensilsCrossed } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { PriceWithCards } from '@/components/cards/price-with-cards';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { GalleryRoot, GalleryThumb, type GalleryPhoto } from '@/components/gallery/photo-gallery';
import type { DiscountFinder } from '@/lib/card-discounts';
import type { ProductHit } from '@/lib/catalog';
import { acceptsDirectOrders, directOrder, orderChannels, phoneSearch } from '@/lib/contacts';
import { lineId } from '@/lib/favorites';
import { distance, perUnit, price, seen, thumbnail } from '@/lib/format';
import { lowestPrice, saving } from '@/lib/own-price';
import { isPlainLine } from '@/lib/plain-line';
import { withDoubts } from '@/lib/diet-fit';
import type { KitchenOf } from '@/lib/diet-lines';
import { dietsOfLine } from '@/lib/taxonomy';
import type { DietSlug } from '@/lib/taxonomy/schema';
import { NO_PHONE_LABEL } from '@/lib/phone-search';
import { cn } from '@/lib/utils';
import { CardBadge } from './card-badge';
import { DietTags } from './diet-tags';

/** What the place's own menu charges for a row, and where that menu is on this site; by row key ("<vendor id>-<product id>"). */
export type OwnPriceByRow = Record<string, { price: number; href: string }>;

interface Props {
  hits: ProductHit[];
  /** The diets the list was asked for: its rows say which ones their menu does not state. */
  asked?: readonly DietSlug[];
  /** On a gluten-free list, what each business warns people with coeliac disease. */
  kitchenOf?: KitchenOf;
  /** Card discounts by place: the rows of those places say the best one. */
  discounts?: DiscountFinder;
  /** The hits are ordered with the visitor's cards (/buscar): their price is the big number. Elsewhere it is a line under it. */
  withCards?: boolean;
  /** Own-menu prices of the rows that have one: those rows show both prices and what ordering from the place saves. */
  own?: OwnPriceByRow;
  /** Accessible name of the list ("Dónde comer ramen en Montevideo…"). */
  caption: string;
  /** Rank of the first row (pagination). */
  startRank?: number;
  /** Mark the first row as the best price: only when it really is the best of the whole answer. */
  highlightFirst?: boolean;
  /** Gallery context reported to analytics. */
  context: string;
  /** Show each row's position: only when the order means something (cheapest, nearest), not for the newest lines. */
  ranked?: boolean;
  /** The one dish of the list: a card without a photo shows its painted picture, labelled, when the line is plainly that dish. */
  dish?: { name: string; illustration: string | null };
}

function where(hit: ProductHit): string | null {
  return distance(hit.vendor.distanceMeters) ?? hit.vendor.address?.street ?? null;
}

/**
 * Places for a dish, ranked as the query ranked them. Every product photo
 * opens the gallery, which then pages through all the photos of the list.
 * Places with a phone or WhatsApp to order from say "Pedido directo"; the ones Google Maps was searched for without
 * finding a phone say so.
 *
 * One markup, two views, picked by the site-wide switch (`ViewToggle`,
 * `lib/view-mode.ts`): `view-cards:` (the default) is a grid of cards with
 * the photo on top and the dish as the title, the whole card leading to the
 * place; `view-list:` is compact rows. Put a `ViewToggle` above the list.
 * Each class says which view it belongs to, so the two never fight over a
 * property.
 */
export function OfferList({ hits, asked = [], kitchenOf, discounts, withCards = false, own, caption, startRank = 1, highlightFirst = true, context, ranked = true, dish }: Props) {
  if (hits.length === 0) return null;
  const photos: GalleryPhoto[] = [];
  const photoIndex = new Map<string, number>();
  for (const hit of hits) {
    if (!hit.product.image) continue;
    photoIndex.set(`${hit.vendor.id}-${hit.product.id}`, photos.length);
    photos.push({
      src: hit.product.image,
      alt: `${hit.product.name}, foto publicada por ${hit.vendor.name ?? 'el local'}`,
      title: hit.product.name,
      detail: [hit.vendor.name, price(hit.product.price), seen(hit.product.observedAt)].filter(Boolean).join(' · '),
      place: { href: `/local/${hit.vendor.id}`, label: 'Ver el local y su carta' },
    });
  }

  return (
    <GalleryRoot photos={photos} label="Fotos de los locales" context={context}>
      <ol
        className={cn(
          'view-list:divide-y view-list:divide-border view-list:overflow-hidden view-list:rounded-xl view-list:border view-list:border-border view-list:bg-card',
          'view-cards:grid view-cards:grid-cols-1 view-cards:gap-4 view-cards:sm:grid-cols-2 view-cards:md:grid-cols-3',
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
          const noPhone = !direct && Boolean(phoneSearch(hit.vendor));
          const discounted = hit.product.originalPrice != null && hit.product.originalPrice > (hit.product.price ?? 0);
          const twoPrices = { price: hit.product.price ?? 0, ownPrice: own?.[key]?.price ?? null };
          const saved = saving(twoPrices);
          const unit = perUnit(saved ? { units: hit.product.units, price: twoPrices.ownPrice } : hit.product);
          const image = hit.product.image;
          const picture = !image && dish?.illustration && isPlainLine(hit.product.name, dish.name) ? dish.illustration : null;
          const diets = withDoubts({ ...dietsOfLine(hit.product), kitchen: kitchenOf?.(hit) }, asked);
          const cards = discounts?.summary(hit.vendor);
          const line = { ...twoPrices, originalPrice: hit.product.originalPrice };
          const cost = (
            <>
              {discounted ? <s className="tabular block text-xs text-muted-foreground view-cards:order-1">{price(hit.product.originalPrice)}</s> : null}
              <span className={cn('tabular text-lg font-bold sm:text-xl', best ? 'text-ember' : 'text-foreground')}>{price(lowestPrice(twoPrices))}</span>
              {saved ? <span className="block text-xs text-muted-foreground view-cards:order-2">en su carta</span> : null}
              {unit ? <span className="tabular block text-xs text-muted-foreground view-cards:order-2">{unit}</span> : null}
            </>
          );
          return (
            <li
              key={key}
              className={cn(
                'flex',
                'view-list:items-center view-list:gap-3 view-list:px-3 view-list:py-3 view-list:sm:gap-4 view-list:sm:px-4',
                best && 'view-list:bg-gilt/15',
                'view-cards:relative view-cards:flex-col view-cards:items-stretch view-cards:overflow-hidden view-cards:rounded-xl view-cards:border view-cards:transition-[box-shadow,translate] view-cards:duration-200 view-cards:focus-within:ring-3 view-cards:focus-within:ring-ring/50 view-cards:hover:-translate-y-0.5 view-cards:hover:shadow-md view-cards:active:translate-y-0',
                best ? 'view-cards:border-gilt view-cards:bg-gilt/15' : 'view-cards:border-border view-cards:bg-card',
              )}
            >
              {ranked ? (
                <span
                  className={cn(
                    'tabular flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                    best ? 'bg-ember text-ember-foreground' : 'view-list:bg-muted view-list:text-muted-foreground view-cards:bg-card view-cards:text-foreground',
                    // On a card the rank sits on the photo's corner; taps go through to the photo.
                    'view-cards:pointer-events-none view-cards:absolute view-cards:top-2 view-cards:left-2 view-cards:z-20 view-cards:shadow-sm',
                  )}
                  aria-label={best ? `Puesto ${rank}, el más barato` : `Puesto ${rank}`}
                >
                  {rank}
                </span>
              ) : null}
              <FavoriteButton
                variant="photo"
                // A phone's row has no room for it; the card does.
                className="view-cards:absolute view-cards:top-2 view-cards:right-2 view-cards:z-20 view-list:order-last view-list:max-sm:hidden"
                favorite={{
                  id: lineId(`app:${hit.vendor.id}`, hit.product.id),
                  kind: 'linea',
                  name: hit.product.name,
                  ...(hit.vendor.name ? { detail: hit.vendor.name } : {}),
                  href: `/local/${hit.vendor.id}`,
                  ...(image ? { image } : {}),
                  price: lowestPrice(twoPrices),
                  seenAt: hit.product.observedAt,
                  order: orderChannels(directOrder(hit.vendor), hit.vendor.url),
                }}
              />
              {photo != null && image ? (
                <GalleryThumb
                  index={photo}
                  label={`Ver foto de ${hit.product.name} en ${hit.vendor.name ?? 'el local'}`}
                  // Above the card's stretched link, so a tap on the photo opens the gallery.
                  className="shrink-0 view-list:size-14 view-list:sm:size-16 view-cards:z-10 view-cards:aspect-[16/10] view-cards:w-full view-cards:rounded-none view-cards:sm:aspect-[4/3]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={thumbnail(image, 64)}
                    // A card shows the photo across its width (the whole screen on a phone): offer larger files and let the browser pick.
                    srcSet={`${thumbnail(image, 64)} 64w, ${thumbnail(image, 320)} 320w, ${thumbnail(image, 640)} 640w`}
                    sizes="(min-width: 768px) 320px, (min-width: 640px) 50vw, 100vw"
                    alt=""
                    width={64}
                    height={64}
                    loading="lazy"
                    className="size-full object-cover"
                  />
                </GalleryThumb>
              ) : (
                <span className="relative flex shrink-0 items-center justify-center bg-muted text-muted-foreground/50 view-list:size-14 view-list:rounded-lg view-list:sm:size-16 view-cards:aspect-[16/7] view-cards:w-full view-cards:sm:aspect-[4/3]">
                  <UtensilsCrossed className={cn('view-list:size-6', picture ? 'view-cards:hidden' : 'view-cards:size-10')} aria-hidden="true" />
                  {picture ? (
                    <>
                      <Image src={picture} alt="" width={320} height={248} sizes="(min-width: 640px) 320px, 60vw" className="h-full w-auto object-contain p-3 view-list:hidden" />
                      <span className="absolute bottom-2 left-2 rounded-full bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-sm view-list:hidden">
                        Imagen ilustrativa
                      </span>
                    </>
                  ) : null}
                </span>
              )}
              <div className="min-w-0 flex-1 view-cards:flex view-cards:flex-col view-cards:gap-1 view-cards:px-3 view-cards:pt-3">
                <Link
                  href={`/local/${hit.vendor.id}`}
                  className={cn(
                    'block truncate text-foreground underline-offset-4 hover:underline view-list:font-semibold',
                    // The whole card leads to the place, as the dish cards do.
                    'view-cards:text-sm view-cards:font-medium view-cards:after:absolute view-cards:after:inset-0 view-cards:focus-visible:outline-none',
                  )}
                >
                  {hit.vendor.name ?? 'Local sin nombre'}
                </Link>
                <p
                  className={cn(
                    'line-clamp-2 view-list:text-sm view-list:text-muted-foreground view-list:sm:line-clamp-1',
                    // On a card the dish is the title, above the place.
                    'view-cards:order-first view-cards:text-base view-cards:leading-snug view-cards:font-bold view-cards:text-foreground',
                  )}
                >
                  {hit.product.name}
                  <span className="text-muted-foreground view-cards:hidden"> · {seen(hit.product.observedAt)}</span>
                </p>
                {place || direct || noPhone || cards || diets.diets || diets.ask ? (
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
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
                    ) : noPhone ? (
                      <span className="flex shrink-0 items-center gap-1">
                        <PhoneOff className="size-3.5" aria-hidden="true" />
                        {NO_PHONE_LABEL}
                      </span>
                    ) : null}
                    {cards ? <CardBadge summary={cards} line={line} small /> : null}
                    <DietTags line={diets} />
                  </p>
                ) : null}
                {twoPrices.ownPrice != null ? (
                  <p className={cn('tabular mt-1 text-xs', saved ? 'font-medium text-primary' : 'text-muted-foreground')}>
                    {saved
                      ? `Pidiendo directo ahorrás ${price(saved.amount)} (${saved.pct}\u00a0%) · en PedidosYa ${price(twoPrices.price)}`
                      : twoPrices.ownPrice === twoPrices.price
                        ? 'Mismo precio en su carta'
                        : `En su carta ${price(twoPrices.ownPrice)}`}
                  </p>
                ) : null}
              </div>
              <div className="shrink-0 view-list:text-right view-cards:flex view-cards:flex-wrap view-cards:items-baseline view-cards:gap-x-2 view-cards:px-3 view-cards:pt-2 view-cards:pb-3">
                {cards ? (
                  <PriceWithCards line={line} deals={cards.deals} units={hit.product.units} lead={withCards} best={best}>
                    {cost}
                  </PriceWithCards>
                ) : (
                  cost
                )}
                <span className="hidden text-xs text-muted-foreground view-cards:order-3 view-cards:ml-auto view-cards:inline">{seen(hit.product.observedAt)}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </GalleryRoot>
  );
}
