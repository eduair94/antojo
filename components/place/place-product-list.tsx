import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { GalleryRoot, GalleryThumb, type GalleryPhoto } from '@/components/gallery/photo-gallery';
import type { Place, PlaceProduct, PlaceProductHit } from '@/lib/catalog';
import type { DiscountFinder } from '@/lib/card-discounts';
import type { CardSummary } from '@/lib/card-offers';
import type { KitchenOf } from '@/lib/diet-lines';
import { amount, cityName, distance, thumbnail } from '@/lib/format';
import { placePath } from '@/lib/places';
import { PriceWithCards } from '@/components/cards/price-with-cards';
import { CardBadge } from '@/components/dish/card-badge';
import { DietTags } from '@/components/dish/diet-tags';
import { lineDiets, type LineDiets } from '@/lib/taxonomy/diets';

interface Row {
  product: PlaceProduct;
  place: Place;
  branches: number;
  diets: LineDiets;
  cards?: CardSummary | null;
}

/** A card's discount is worked out on pesos only: its limit is in pesos. */
const inPesos = ({ price, currency }: PlaceProduct) => (currency === 'USD' ? undefined : { price });

/** Its price, with the visitor's cards when they have a discount there. */
function Cost({ row: { product, cards }, className }: { row: Row; className: string }) {
  const plain = <span className="tabular text-lg font-bold">{amount(product.price, product.currency)}</span>;
  const line = inPesos(product);
  return (
    <div className={className}>
      {cards && line ? (
        <PriceWithCards line={line} deals={cards.deals} lead>
          {plain}
        </PriceWithCards>
      ) : (
        plain
      )}
    </div>
  );
}

function where(place: Place, branches: number): string | null {
  const near = distance(place.distanceMeters);
  const city = place.cityName ?? cityName(place.city);
  const chain = branches > 1 ? `${branches} locales` : null;
  return [near, city, chain].filter(Boolean).join(' · ') || null;
}

/** "Lo de Vicente · Cafetería y Postres". */
function PlaceLine({ row }: { row: Row }) {
  return (
    <>
      <span className="font-medium text-foreground">{row.place.name}</span>
      {row.product.section ? ` · ${row.product.section}` : null}
    </>
  );
}

function Notes({ row }: { row: Row }) {
  return row.diets.diets || row.cards ? (
    <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
      {row.cards ? <CardBadge summary={row.cards} line={inPesos(row.product)} small /> : null}
      <DietTags line={row.diets} />
    </p>
  ) : null;
}

function Location({ row }: { row: Row }) {
  const location = where(row.place, row.branches);
  if (!location) return null;
  return (
    <p className="flex items-center gap-1 text-sm text-muted-foreground">
      <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{location}</span>
    </p>
  );
}

/** A dish as a card: its own photo from the restaurant's site (opens the gallery), or its initial. */
function ProductCard({ row, photo }: { row: Row; photo: number | undefined }) {
  const { product, place } = row;
  return (
    <li className="group/card relative flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-[box-shadow,translate] duration-200 focus-within:ring-3 focus-within:ring-ring/50 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0">
      {photo !== undefined && product.image ? (
        // Above the card's stretched link, so a tap on the photo opens the gallery.
        <GalleryThumb index={photo} label={`Ver foto de ${product.name} en ${place.name}`} className="relative z-10 aspect-[4/3] w-full rounded-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbnail(product.image, 320)} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />
        </GalleryThumb>
      ) : (
        <span className="flex aspect-[4/3] items-center justify-center bg-muted font-display text-3xl text-muted-foreground/60" aria-hidden="true">
          {product.name.slice(0, 1)}
        </span>
      )}
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 leading-snug font-bold break-words">
          <Link
            href={`${placePath(place)}#carta`}
            className="after:absolute after:inset-0 focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 focus-visible:outline-none"
          >
            {product.name}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">
          <PlaceLine row={row} />
        </p>
        <Location row={row} />
        <Notes row={row} />
        <Cost row={row} className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-1" />
      </div>
    </li>
  );
}

/** A dish as a list row, for answers without any photo (a grid of initials says nothing). */
function ProductRow({ row }: { row: Row }) {
  const { product, place } = row;
  return (
    <li>
      <Link
        href={`${placePath(place)}#carta`}
        className="flex items-start justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none sm:px-5"
      >
        <div className="min-w-0 space-y-1">
          <p className="leading-snug font-bold break-words">{product.name}</p>
          <p className="text-sm text-muted-foreground">
            <PlaceLine row={row} />
          </p>
          <Location row={row} />
          <Notes row={row} />
        </div>
        <Cost row={row} className="shrink-0 text-right" />
      </Link>
    </li>
  );
}

/**
 * Dishes read from restaurants' own menus (places not on PedidosYa), each
 * linking to the place's page. Prices are what the place charges to eat
 * there, so they sit apart from the delivery offers. When any dish has its
 * own photo the answer is a card grid and the photos open one gallery.
 * `kitchenOf`: on a gluten-free list, what each business warns. `discounts`: card discounts by place.
 */
export function PlaceProductList({ hits, caption, kitchenOf, discounts }: { hits: PlaceProductHit[]; caption: string; kitchenOf?: KitchenOf; discounts?: DiscountFinder }) {
  const rows = hits.flatMap((hit): Row[] => {
    const { product, place, branches } = hit;
    return place ? [{ product, place, branches, diets: { ...lineDiets(product), kitchen: kitchenOf?.(hit) }, cards: discounts?.summary(place) }] : [];
  });
  if (rows.length === 0) return null;

  const photos: GalleryPhoto[] = [];
  const photoIndex = new Map<string, number>();
  for (const { product, place } of rows) {
    if (!product.image) continue;
    photoIndex.set(product.id, photos.length);
    photos.push({
      src: product.image,
      alt: `${product.name}, foto publicada por ${place.name}`,
      title: product.name,
      detail: [place.name, amount(product.price, product.currency)].join(' · '),
      place: { href: `${placePath(place)}#carta`, label: 'Ver el local y su carta' },
    });
  }

  if (photos.length === 0) {
    return (
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label={caption}>
        {rows.map((row) => (
          <ProductRow key={row.product.id} row={row} />
        ))}
      </ul>
    );
  }
  return (
    <GalleryRoot photos={photos} label="Fotos de las cartas de los restaurantes" context="place-products">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label={caption}>
        {rows.map((row) => (
          <ProductCard key={row.product.id} row={row} photo={photoIndex.get(row.product.id)} />
        ))}
      </ul>
    </GalleryRoot>
  );
}
