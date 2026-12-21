import { MapPinned, SlidersHorizontal } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, SectionHeading, Stat } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import type { GalleryPhoto } from '@/components/gallery/photo-gallery';
import type { PriceSummary, ProductHit } from '@/lib/catalog';
import type { DishOffers, Result } from '@/lib/data';
import { relatedDishes, type Dish } from '@/lib/dish';
import { count, price, seen } from '@/lib/format';
import type { OfferRow } from '@/lib/offer-table';
import { lowestPrice } from '@/lib/own-price';
import { absolute } from '@/lib/site';
import { drinksPath } from '@/lib/dish-path';
import { CATEGORIES, DRINK_TYPES } from '@/lib/taxonomy/schema';
import { DishBadges } from './dish-badges';
import { DishGrid } from './dish-card';
import { OfferTable } from './offer-table';
import { PhotoStrip } from './photo-strip';
import { AdSlot } from '@/components/ads/ad-slot';

interface Props {
  dish: Dish;
  /** Place in the heading ("Pocitos, Montevideo"); omitted on the dish's main page. */
  place?: string;
  /** Scope phrase: "en Montevideo", "a 2 km de Pocitos". */
  scope: string;
  path: string;
  crumbs: { name: string; href: string }[];
  offers: Result<DishOffers>;
  /** The table's rows (dishRows): every line of the dish in the place, own-menu prices and places off the app included. */
  rows: OfferRow[];
  /** Opens the same search on /buscar with filters. */
  searchHref: string;
  /** Places named in the page's structured data. */
  shown?: number;
  children?: ReactNode;
}

/** Photos for the gallery: live rows first (they carry place and price), then the index's photos. */
function galleryPhotos(dish: Dish, hits: ProductHit[]): GalleryPhoto[] {
  const photos: GalleryPhoto[] = hits
    .filter((hit) => hit.product.image)
    .map((hit) => ({
      src: hit.product.image!,
      alt: `${hit.product.name}, foto publicada por ${hit.vendor.name ?? 'el local'}`,
      title: hit.product.name,
      detail: [hit.vendor.name, price(hit.product.price), seen(hit.product.observedAt)].filter(Boolean).join(' · '),
    }));
  if (photos.length === 0) {
    dish.photos.forEach((src, index) => photos.push({ src, alt: `${dish.name}, foto de un local (${index + 1})`, title: dish.name }));
  }
  return photos.slice(0, 24);
}

/** A dish in one place: what it is, its numbers, real photos, and the places ranked by price. */
export function DishView({ dish, place, scope, path, crumbs, offers, rows, searchHref, shown = 12, children }: Props) {
  const hits = offers.ok ? offers.value.hits.slice(0, shown) : [];
  const summary: PriceSummary | null = offers.ok ? offers.value.summary : null;
  const photos = galleryPhotos(dish, offers.ok ? offers.value.hits : []);
  // The header counts what the table lists: places off the app add to the app's count, and "Desde" is the lowest price shown.
  const offApp = new Set(rows.filter((row) => row.source === 'carta').map((row) => row.vendorId)).size;
  const places = (summary?.vendors ?? 0) + offApp;
  const from = rows.reduce<number | null>((lowest, row) => (lowest == null || lowestPrice(row) < lowest ? lowestPrice(row) : lowest), summary?.min ?? null);
  const related = relatedDishes(dish, 8);
  // Drinks come with a meal or on their own: "pedir" fits both.
  const verb = dish.drinkType ? 'pedir' : 'comer';
  const caption = `Dónde ${verb} ${dish.name.toLowerCase()} ${scope}, del más barato al más caro`;
  const hero = dish.illustration ?? photos[0]?.src ?? null;

  return (
    <>
      <Breadcrumbs items={crumbs} />
      {hits.length > 0 ? (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: caption,
            url: absolute(path),
            itemListElement: hits.map((hit, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              item: {
                '@type': 'Restaurant',
                name: hit.vendor.name ?? 'Local',
                url: absolute(`/local/${hit.vendor.id}`),
                ...(hit.vendor.address?.street ? { address: { '@type': 'PostalAddress', streetAddress: hit.vendor.address.street, addressCountry: 'UY' } } : {}),
              },
            })),
          }}
        />
      ) : null}

      <header className="mb-8 grid gap-6 md:grid-cols-[1fr_minmax(0,20rem)] md:items-start">
        <div className="space-y-4">
          <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">
            {dish.name}
            {place ? <span className="block text-xl font-bold text-muted-foreground sm:text-2xl">en {place}</span> : null}
          </h1>
          <DishBadges category={dish.category} cuisine={dish.cuisine} rarity={dish.rarity} diets={dish.diets} drinkType={dish.drinkType} />
          {dish.summary ? (
            <div className="max-w-2xl space-y-1">
              <p className="text-lg text-muted-foreground">{dish.summary}</p>
              {!dish.curated ? (
                <p className="text-xs text-muted-foreground">Descripción escrita con IA a partir de las cartas; puede no coincidir con la receta de cada local.</p>
              ) : null}
            </div>
          ) : null}
          {summary && places > 0 ? (
            <dl className="grid max-w-xl grid-cols-3 gap-2 sm:gap-3">
              <Stat label={places === 1 ? 'Lugar' : 'Lugares'} value={count(places)} />
              <Stat label="Desde" value={price(from)} accent />
              <Stat label="Mediana" value={price(summary.median)} />
            </dl>
          ) : null}
        </div>
        {hero ? (
          <figure className="overflow-hidden rounded-2xl border border-border bg-muted">
            {dish.illustration ? (
              <Image
                src={dish.illustration}
                alt={`${dish.name}, imagen ilustrativa`}
                width={800}
                height={620}
                sizes="(min-width: 768px) 20rem, 100vw"
                priority
                className="h-auto w-full"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hero} alt={photos[0]?.alt ?? dish.name} className="aspect-[4/3] w-full object-cover" />
            )}
            <figcaption className="px-3 py-2 text-xs text-muted-foreground">{dish.illustration ? 'Imagen ilustrativa' : 'Foto publicada por un local'}</figcaption>
          </figure>
        ) : null}
      </header>

      <section aria-labelledby="lugares" className="mb-10">
        <SectionHeading
          id="lugares"
          title={`Dónde ${verb} ${scope}`}
          lede={`${dish.byUnit ? 'Ordenado por precio por unidad' : 'Del más barato al más caro'}, por el precio más bajo de cada lugar: el de PedidosYa o el de su propia carta. Ordená y filtrá la lista a tu gusto; los precios pueden cambiar.`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild>
                <Link href={`/mapa?plato=${dish.slug}`}>
                  <MapPinned />
                  Ver en el mapa
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={searchHref}>
                  <SlidersHorizontal />
                  Ver en el buscador
                </Link>
              </Button>
            </div>
          }
        />
        {rows.length > 0 ? (
          <OfferTable rows={rows} caption={caption} fallbackSort={dish.byUnit ? 'unidad' : 'precio'} context={`dish:${dish.slug}`} />
        ) : (
          <Notice report={!offers.ok}>{offers.ok ? `Todavía no vimos ${dish.name.toLowerCase()} con precio ${scope}.` : offers.error}</Notice>
        )}
      </section>

      {photos.length > 1 ? (
        <section aria-labelledby="fotos" className="mb-10">
          <SectionHeading id="fotos" title="Fotos de los locales" lede="Las fotos que publica cada local en su carta. Tocá una para verlas una por una." />
          <PhotoStrip photos={photos} label={`Fotos de ${dish.name}`} context={`dish-strip:${dish.slug}`} />
        </section>
      ) : null}

      <AdSlot kind="display" />

      {children}

      {related.length > 0 ? (
        <section aria-labelledby="parecidos" className="mb-10">
          <SectionHeading
            id="parecidos"
            title={dish.drinkType ? 'Bebidas parecidas' : 'Platos parecidos'}
            action={
              <Link
                href={dish.drinkType ? drinksPath(dish.drinkType) : `/categoria/${dish.category}`}
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Todo {(dish.drinkType ? DRINK_TYPES[dish.drinkType] : CATEGORIES[dish.category]).toLowerCase()}
              </Link>
            }
          />
          <DishGrid dishes={related} />
        </section>
      ) : null}

      <AdSlot kind="multiplex" />
    </>
  );
}

/** /buscar link for a dish, optionally inside a zone. */
export function dishSearchHref(dish: Dish, zona?: string): string {
  const params = new URLSearchParams({ q: dish.query });
  if (zona) params.set('zona', zona);
  return `/buscar?${params.toString()}`;
}
