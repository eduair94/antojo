import { ArrowDown, SlidersHorizontal } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { FollowRow } from '@/components/follow/follow-row';
import { TriedButton } from '@/components/my-tops/tried-button';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, SectionHeading, Stat } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import type { GalleryPhoto } from '@/components/gallery/photo-gallery';
import type { ProductHit } from '@/lib/catalog';
import type { DishOffers, Result } from '@/lib/data';
import { UnpricedPlaces } from '@/components/place/unpriced-list';
import { relatedDishes, type Dish } from '@/lib/dish';
import { dishNumbers, indexNumbers, listGap } from '@/lib/dish-places';
import { count, price, seen, thumbnail } from '@/lib/format';
import { mapHref } from '@/lib/map';
import type { OfferRow } from '@/lib/offer-table';
import { absolute } from '@/lib/site';
import { dishPath, drinksPath } from '@/lib/dish-path';
import { dishId } from '@/lib/favorites';
import { dishSubject } from '@/lib/follow/ids';
import { showsFood } from '@/lib/photo-insight';
import { photoInsight } from '@/lib/taxonomy';
import { CATEGORIES, DRINK_TYPES } from '@/lib/taxonomy/schema';
import { DishBadges } from './dish-badges';
import { DishGrid } from './dish-card';
import { DishVariants } from './dish-variants';
import { OfferFiltersProvider, OfferMapLink, OfferTable } from './offer-table';
import { PhotoStrip } from './photo-strip';
import { ReportButton } from '@/components/report/report-button';
import { AdSlot } from '@/components/ads/ad-slot';
import { TopTeaser } from '@/components/tops/top-teaser';
import { topOfDish } from '@/lib/tops';
import { triedDishId } from '@/lib/tried';
import type { UnpricedRow } from '@/lib/unpriced';
import { cn } from '@/lib/utils';

interface Props {
  dish: Dish;
  /** Place in the heading ("Pocitos, Montevideo"); omitted on the dish's main page. */
  place?: string;
  /** Scope phrase: "en Montevideo", "a 2 km de Pocitos". */
  scope: string;
  /** The city or barrio of the page, as "Seguir" stores it; none = the whole country. */
  zona?: string;
  path: string;
  crumbs: { name: string; href: string }[];
  offers: Result<DishOffers>;
  /** The table's rows (dishRows): every line of the dish in the place, own-menu prices and own-menu lines the app lacks included. */
  rows: OfferRow[];
  /** Places that make it and do not publish its price (unpricedPlaces). */
  unpriced?: UnpricedRow[];
  /** Opens the same search on /buscar with filters. */
  searchHref: string;
  /** On an area page, open the map there as well. */
  mapLink?: string;
  /** Places named in the page's structured data. */
  shown?: number;
  /** The list is the whole country's: when it is too long to read whole, the header takes the index's numbers. */
  inCountry?: boolean;
  children?: ReactNode;
}

/** Photos for the gallery: live lines first (they carry place and price), the app's and then own menus'; else the index's photos. */
function galleryPhotos(dish: Dish, hits: ProductHit[], rows: OfferRow[]): GalleryPhoto[] {
  const photos: GalleryPhoto[] = hits
    .filter((hit) => hit.product.image && showsFood(photoInsight(hit.product.image)))
    .map((hit) => ({
      src: hit.product.image!,
      alt: `${hit.product.name}, foto publicada por ${hit.vendor.name ?? 'el local'}`,
      title: hit.product.name,
      detail: [hit.vendor.name, price(hit.product.price), seen(hit.product.observedAt)].filter(Boolean).join(' · '),
      place: { href: `/local/${hit.vendor.id}`, label: 'Ver el local y su carta' },
    }));
  for (const row of rows) {
    if (row.source !== 'carta' || !row.image) continue;
    photos.push({
      src: row.image,
      alt: `${row.product}, foto publicada por ${row.vendor ?? 'el local'}`,
      title: row.product,
      detail: [row.vendor, price(row.price), seen(row.observedAt)].filter(Boolean).join(' · '),
      place: { href: row.href, label: 'Ver el local y su carta' },
    });
  }
  if (photos.length === 0) {
    dish.photos.forEach((src, index) => photos.push({ src, alt: `${dish.name}, foto de un local (${index + 1})`, title: dish.name }));
  }
  return photos.slice(0, 24);
}

/** Places without a price shown under the table. */
const UNPRICED_SHOWN = 12;

interface ListedPlace {
  name: string;
  /** Its page on this site. */
  path: string;
  street: string | null;
}

/** The first places of the list, for the page's structured data: the app's, or the own menus' when the app has none. */
function listedPlaces(hits: ProductHit[], rows: OfferRow[], limit: number): ListedPlace[] {
  if (hits.length > 0) return hits.slice(0, limit).map(({ vendor }) => ({ name: vendor.name ?? 'Local', path: `/local/${vendor.id}`, street: vendor.address?.street ?? null }));
  const places = new Map(rows.map((row) => [row.vendorId, { name: row.vendor ?? 'Local', path: row.href.split('#')[0], street: row.street }]));
  return [...places.values()].slice(0, limit);
}

/** A dish in one place: what it is, its numbers, real photos, and the places ranked by price. */
export function DishView({ dish, place, scope, zona, path, crumbs, offers, rows, unpriced = [], searchHref, mapLink, shown = 12, inCountry = false, children }: Props) {
  const hits = offers.ok ? offers.value.hits : [];
  const photos = galleryPhotos(dish, hits, rows);
  const listed = listedPlaces(hits, rows, shown);
  // The header counts what the table lists, the app's places and the own menus'.
  const numbers = dishNumbers(offers.ok ? offers.value : null, rows, indexNumbers(dish, inCountry && offers.ok ? offers.value : null));
  const { places, from, median, atLeast } = numbers;
  const gap = listGap(numbers, rows, { cut: offers.ok && !offers.value.complete, variants: inCountry && dish.variants > 0, sameSearch: dish.queries.length === 1 });
  const related = relatedDishes(dish, 8);
  // Drinks come with a meal or on their own: "pedir" fits both.
  const verb = dish.drinkType ? 'pedir' : 'comer';
  // The numbers are tapped like buttons (Clarity, 2027-01-01: three dead clicks on "Desde" in one visit): they go to the places they count.
  const toPlaces = rows.length > 0 ? { href: '#lugares', label: 'Ver los lugares' } : undefined;
  const Filters = rows.length > 0 ? OfferFiltersProvider : Fragment;
  const caption = `Dónde ${verb} ${dish.name.toLowerCase()} ${scope}, del más barato al más caro`;
  const top = dish.drinkType ? undefined : topOfDish(dish);
  const hero = dish.illustration ?? photos[0]?.src ?? null;
  const tried = { id: triedDishId(dishPath(dish)), name: dish.name, href: dishPath(dish), ...(hero ? { image: hero } : {}) };

  return (
    <>
      <Breadcrumbs items={crumbs} />
      {listed.length > 0 ? (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: caption,
            url: absolute(path),
            itemListElement: listed.map((found, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              item: {
                '@type': 'Restaurant',
                name: found.name,
                url: absolute(found.path),
                ...(found.street ? { address: { '@type': 'PostalAddress', streetAddress: found.street, addressCountry: 'UY' } } : {}),
              },
            })),
          }}
        />
      ) : null}

      {/* Stacked on phones, the photo keeps the 1rem rhythm of the blocks above it. */}
      <header className="mb-8 grid gap-4 md:gap-6 md:grid-cols-[1fr_minmax(0,20rem)] md:items-start">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h1 className="min-w-0 text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">
              {dish.name}
              {place ? <span className="block text-xl font-bold text-muted-foreground sm:text-2xl">en {place}</span> : null}
            </h1>
            <FavoriteButton favorite={{ id: dishId(dishPath(dish)), kind: 'plato', name: dish.name, href: path, ...(hero ? { image: hero } : {}), order: {} }} />
          </div>
          <DishBadges category={dish.category} cuisine={dish.cuisine} rarity={dish.rarity} diets={dish.diets} drinkType={dish.drinkType} />
          <TriedButton item={tried} />
          {dish.summary ? (
            <div className="max-w-2xl space-y-1">
              <p className="text-lg text-muted-foreground">{dish.summary}</p>
              {!dish.curated ? (
                <p className="text-xs text-muted-foreground">Descripción escrita con IA a partir de las cartas; puede no coincidir con la receta de cada local.</p>
              ) : null}
            </div>
          ) : null}
          <FollowRow
            id={dishSubject(dishPath(dish), zona)}
            source="page"
            gives={
              // A dish hundreds sell is read from its cheap end only: nobody can say who is new, and nobody would ask.
              offers.ok && !offers.value.complete ? `Te avisamos si aparece un precio más bajo ${scope}.` : `Te avisamos si baja el precio o lo suma otro lugar ${scope}.`
            }
          />
          {places > 0 ? (
            <dl className={cn('grid max-w-xl gap-2 sm:gap-3', median == null ? 'grid-cols-2' : 'grid-cols-3')}>
              <Stat label={atLeast ? 'Lugares, al menos' : places === 1 ? 'Lugar' : 'Lugares'} value={count(places)} link={toPlaces} />
              <Stat label="Desde" value={price(from)} accent link={toPlaces} />
              {median == null ? null : <Stat label="Mediana" value={price(median)} link={toPlaces} />}
            </dl>
          ) : null}
          {/* On a phone the places start under the photo, a screen and a half down. */}
          {rows.length > 0 ? (
            <Button asChild variant="ember" size="lg" className="w-full md:hidden">
              <a href="#lugares">
                Ver dónde pedir
                <ArrowDown aria-hidden="true" />
              </a>
            </Button>
          ) : null}
          {top ? <TopTeaser top={top} /> : null}
          <ReportButton target={{ kind: 'dish', dish: dish.slug, name: dish.name }} />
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
              <img src={thumbnail(hero, 400)} alt={photos[0]?.alt ?? dish.name} fetchPriority="high" referrerPolicy="no-referrer" className="aspect-[4/3] w-full object-cover" />
            )}
            <figcaption className="px-3 py-2 text-xs text-muted-foreground">{dish.illustration ? 'Imagen ilustrativa' : 'Foto publicada por un local'}</figcaption>
          </figure>
        ) : null}
      </header>

      {/* A base dish is a choice first ("Empanadas": of what?); on a variant's page the others come after its places. */}
      {!place && !dish.family ? <DishVariants dish={dish} /> : null}

      <Filters>
        <section aria-labelledby="lugares" className="mb-10">
          <SectionHeading
            id="lugares"
            title={`Dónde ${verb} ${scope}`}
            lede={`${dish.byUnit ? 'Ordenado por precio por unidad' : 'Del más barato al más caro'}, por el precio más bajo de cada lugar: el de PedidosYa o el de su propia carta. Ordená y filtrá la lista a tu gusto; los precios pueden cambiar.${gap ? ` ${gap}` : ''}`}
            action={
              <div className="flex flex-wrap gap-2">
                <OfferMapLink href={mapLink ?? mapHref({ plato: dish.slug })} />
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
            <OfferTable
              rows={rows}
              slug={dish.slug}
              name={dish.name.toLowerCase()}
              nearFirst={!place}
              caption={caption}
              fallbackSort={dish.byUnit ? 'unidad' : 'precio'}
              context={`dish:${dish.slug}`}
              tried={tried}
            />
          ) : (
            <Notice report={!offers.ok}>{offers.ok ? `Todavía no vimos ${dish.name.toLowerCase()} con precio ${scope}.` : offers.error}</Notice>
          )}
        </section>
      </Filters>
      <UnpricedPlaces
        rows={unpriced.slice(0, UNPRICED_SHOWN)}
        title="También lo hacen, sin precio publicado"
        lede={`${unpriced.length > UNPRICED_SHOWN ? `${UNPRICED_SHOWN} de los ${count(unpriced.length)} lugares` : 'Lugares'} que lo nombran en su web o su Instagram y no dicen cuánto cuesta. Preguntales antes de ir.`}
      />

      {photos.length > 1 ? (
        <section aria-labelledby="fotos" className="mb-10">
          <SectionHeading id="fotos" title="Fotos de los locales" lede="Las fotos que publica cada local en su carta. Tocá una para verlas una por una." />
          <PhotoStrip photos={photos} label={`Fotos de ${dish.name}`} context={`dish-strip:${dish.slug}`} />
        </section>
      ) : null}

      {!place && dish.family ? <DishVariants dish={dish} /> : null}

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
                className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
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
