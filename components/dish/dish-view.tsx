import { MapPinned, SlidersHorizontal } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { FollowRow } from '@/components/follow/follow-row';
import { TriedButton } from '@/components/my-tops/tried-button';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import type { GalleryPhoto } from '@/components/gallery/photo-gallery';
import type { ProductHit } from '@/lib/catalog';
import type { DishOffers, Result } from '@/lib/data';
import { UnpricedPlaces } from '@/components/place/unpriced-list';
import { relatedDishes, type Dish } from '@/lib/dish';
import { dishNumbers, indexNumbers, listGap } from '@/lib/dish-places';
import { count, price, seen, thumbnail } from '@/lib/format';
import { placePrices, type OfferRow } from '@/lib/offer-table';
import { priceSpread } from '@/lib/price-spread';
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
import { OfferFiltersProvider } from './offer-filters';
import { OfferTable } from './offer-table';
import { PhotoStrip } from './photo-strip';
import { PriceChart } from './price-chart';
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

/** CSS width of the main photo from md; a phone shows it at half. */
const HERO_WIDTH = 208;

/** Words that go to the list when there is one. The link is 40 px tall around its line, which takes the extra height back. */
function FactsLink({ to, children }: { to?: string; children: ReactNode }) {
  if (!to) return children;
  return (
    <a href={to} className="-my-2 inline-block rounded py-2 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
      {children}
      <span className="sr-only">. Ver los lugares</span>
    </a>
  );
}

/** One line of the numbers' card, for a dish too rare for price bars. The whole line answers the tap. */
function Fact({ label, to, accent = false, children }: { label: string; to?: string; accent?: boolean; children: ReactNode }) {
  return (
    <div className={cn('relative flex min-h-11 flex-1 items-center justify-between gap-4 py-2', to && 'rounded focus-within:ring-3 focus-within:ring-ring/50')}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('tabular text-2xl font-bold', accent && 'text-ember')}>
        {to ? (
          <a href={to} className="outline-none after:absolute after:inset-0">
            {children}
            <span className="sr-only">. Ver los lugares</span>
          </a>
        ) : (
          children
        )}
      </dd>
    </div>
  );
}

/** A dish in one place: what it is, its numbers, real photos, and the places ranked by price. */
export function DishView({ dish, place, scope, zona, path, crumbs, offers, rows, unpriced = [], searchHref, shown = 12, inCountry = false, children }: Props) {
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
  const toPlaces = rows.length > 0 ? '#lugares' : undefined;
  const hasFacts = places > 0;
  // Bars of the cheap end only, or of a part of the places, would show a market that does not exist.
  const spread = atLeast || gap ? null : priceSpread(placePrices(rows));
  // Outside the list, its filters are read by the price bars. A page without a list has neither.
  const Filters = rows.length > 0 ? OfferFiltersProvider : Fragment;
  const caption = `Dónde ${verb} ${dish.name.toLowerCase()} ${scope}, del más barato al más caro`;
  const top = dish.drinkType ? undefined : topOfDish(dish);
  const hero = dish.illustration ?? photos[0]?.src ?? null;
  const tried = { id: triedDishId(dishPath(dish)), name: dish.name, href: dishPath(dish), ...(hero ? { image: hero } : {}) };

  return (
    <Filters>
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

      {/* Two halves from md: the dish on the left, its prices and its ranking on the right. On phones everything is short, so the places start on the first screen. */}
      <header className={cn('mb-5 grid gap-3 md:mb-8 md:gap-6', (hasFacts || top) && 'md:grid-cols-2')}>
        <div className={cn('grid content-start gap-x-3.5 gap-y-3 md:gap-x-5', hero && 'grid-cols-[auto_minmax(0,1fr)] lg:grid-rows-[auto_1fr]')}>
          {hero ? (
            <figure className="overflow-hidden relative size-26 rounded-2xl border border-border bg-muted lg:row-span-2 lg:h-auto lg:min-h-52 lg:w-52">
              {dish.illustration ? (
                <Image
                  src={dish.illustration}
                  alt={`${dish.name}, imagen ilustrativa`}
                  width={800}
                  height={620}
                  sizes="(min-width: 1024px) 17rem, 9rem"
                  priority
                  className="absolute inset-0 size-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumbnail(hero, HERO_WIDTH)}
                  alt={photos[0]?.alt ?? dish.name}
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 size-full object-cover"
                />
              )}
              <figcaption className="absolute bottom-1.5 left-1.5 rounded-full bg-background/90 px-2 py-0.5 text-xs text-foreground">
                {dish.illustration ? 'Ilustrativa' : 'Foto de un local'}
              </figcaption>
            </figure>
          ) : null}
          <div className="min-w-0 space-y-1.5 md:space-y-2">
            <div className="flex items-start justify-between gap-2">
              <h1 className="min-w-0 text-3xl leading-[1.1] font-extrabold tracking-tight break-words lg:text-4xl lg:leading-[1.1]">
                {dish.name}
                {place ? <span className="mt-1 block text-lg leading-tight font-bold text-muted-foreground sm:text-xl">en {place}</span> : null}
              </h1>
              <FavoriteButton favorite={{ id: dishId(dishPath(dish)), kind: 'plato', name: dish.name, href: path, ...(hero ? { image: hero } : {}), order: {} }} />
            </div>
            {dish.summary ? <p className="leading-snug text-muted-foreground">{dish.summary}</p> : null}
            {places > 0 ? (
              // Tapped like a button (Clarity, 2027-01-01): it goes to the places it counts.
              <p className={cn('tabular', !spread && 'md:hidden')}>
                <FactsLink to={toPlaces}>
                  {atLeast ? 'Al menos ' : null}
                  <b>{count(places)}</b> {places === 1 ? 'lugar' : 'lugares'} · desde <b className="text-ember">{price(from)}</b>
                </FactsLink>
              </p>
            ) : null}
          </div>
          <div className={cn('space-y-3', hero && 'col-span-2 lg:col-span-1 lg:col-start-2')}>
            <DishBadges category={dish.category} cuisine={dish.cuisine} rarity={dish.rarity} diets={dish.diets} drinkType={dish.drinkType} />
            <div className="flex flex-wrap items-center gap-2">
              <TriedButton item={tried} />
              <FollowRow compact id={dishSubject(dishPath(dish), zona)} source="page" />
              <ReportButton iconOnly target={{ kind: 'dish', dish: dish.slug, name: dish.name }} />
            </div>
          </div>
        </div>
        {hasFacts || top ? (
          <div className="flex min-w-0 flex-col gap-3">
            {spread ? (
              <PriceChart spread={spread} className="hidden flex-1 rounded-2xl border border-border bg-card px-5 py-4 md:flex" />
            ) : hasFacts ? (
              <dl className="hidden flex-1 flex-col divide-y divide-border rounded-2xl border border-border bg-card px-5 py-1 md:flex">
                <Fact label={atLeast ? 'Lugares, al menos' : places === 1 ? 'Lugar' : 'Lugares'} to={toPlaces}>
                  {count(places)}
                </Fact>
                <Fact label="Desde" to={toPlaces} accent>
                  {price(from)}
                </Fact>
                {median == null ? null : (
                  <Fact label="Mediana" to={toPlaces}>
                    {price(median)}
                  </Fact>
                )}
              </dl>
            ) : null}
            {top ? <TopTeaser top={top} /> : null}
          </div>
        ) : null}
        {dish.summary && !dish.curated ? (
          <p className={cn('text-xs text-muted-foreground', (hasFacts || top) && 'md:col-span-2')}>
            Descripción escrita con IA a partir de las cartas; puede no coincidir con la receta de cada local.
          </p>
        ) : null}
      </header>

      {/* A base dish is a choice first ("Empanadas": of what?); on a variant's page the others come after its places. */}
      {!place && !dish.family ? <DishVariants dish={dish} /> : null}

      <section aria-labelledby="lugares" className="mb-10">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 id="lugares" className="scroll-mt-[calc(var(--header-h)+1rem)] text-xl leading-tight font-bold tracking-tight md:text-2xl">
              {`Dónde ${verb} ${scope}`}
            </h2>
            {/* On phones each card says whose price it is and when it was seen. */}
            <p className="hidden text-muted-foreground md:block">
              {`${dish.byUnit ? 'Ordenado por precio por unidad. ' : ''}El precio más bajo de cada lugar: el de PedidosYa o el de su propia carta. Puede cambiar.`}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" asChild>
              <Link href={`/mapa?plato=${dish.slug}`}>
                <MapPinned />
                <span>
                  <span className="max-md:sr-only">Ver en el </span>
                  <span className="max-md:capitalize">mapa</span>
                </span>
              </Link>
            </Button>
            <Button variant="outline" className="max-md:hidden" asChild>
              <Link href={searchHref}>
                <SlidersHorizontal />
                Ver en el buscador
              </Link>
            </Button>
          </div>
        </div>
        {gap ? (
          <p className="mb-3 text-sm text-muted-foreground">
            {gap}{' '}
            <Link href={searchHref} className="font-medium text-foreground underline underline-offset-4 md:hidden">
              Ver en el buscador
            </Link>
          </p>
        ) : null}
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
            bars={spread != null}
          />
        ) : (
          <Notice report={!offers.ok}>{offers.ok ? `Todavía no vimos ${dish.name.toLowerCase()} con precio ${scope}.` : offers.error}</Notice>
        )}
      </section>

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
    </Filters>
  );
}

/** /buscar link for a dish, optionally inside a zone. */
export function dishSearchHref(dish: Dish, zona?: string): string {
  const params = new URLSearchParams({ q: dish.query });
  if (zona) params.set('zona', zona);
  return `/buscar?${params.toString()}`;
}
