import { CalendarCheck, ExternalLink, MapPin, ShoppingBag, Store, UtensilsCrossed } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { TrackLink } from '@/components/analytics/track-link';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { CreatorVideos } from '@/components/creators/creator-videos';
import { PhotoStrip } from '@/components/dish/photo-strip';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import { MenuHistoryList } from '@/components/place/menu-history';
import { MenuResearchNote } from '@/components/place/menu-research-note';
import { MenuPreview } from '@/components/place/menu-preview';
import { PlaceDishes } from '@/components/place/unpriced-list';
import { MenuProfile } from '@/components/place/menu-profile';
import { PlaceBio } from '@/components/place/place-bio';
import { PlaceList } from '@/components/place/place-list';
import { SimilarPlaces } from '@/components/place/similar-places';
import { FollowButton } from '@/components/follow/follow-button';
import { FollowRow } from '@/components/follow/follow-row';
import { CardDiscounts, CardDiscountsLink } from '@/components/place/card-discounts';
import { HoursTable, PlaceHeader, PlaceRating, type PlaceFact } from '@/components/place/place-header';
import { Button } from '@/components/ui/button';
import { ClientReviews } from '@/components/vendor/client-reviews';
import { AddressLink } from '@/components/place/address-link';
import { HeadlinePhone } from '@/components/vendor/direct-order';
import { HOURS_ID, HowToOrder } from '@/components/vendor/how-to-order';
import { DietLinks } from '@/components/vendor/diet-links';
import { MenuBrowser } from '@/components/vendor/menu-browser';
import { summaryOf } from '@/lib/card-discounts';
import { cardDiscounts } from '@/lib/card-discounts-data';
import { placesAround, type PlaceDetail, type PlaceKind } from '@/lib/catalog';
import { chainOf, chainPath } from '@/lib/chains';
import { orderChannels, placeDirectOrder, placePhoneSearch } from '@/lib/contacts';
import { creatorVideos } from '@/lib/creators';
import { attempt, dietsOnMenu } from '@/lib/data';
import { deliveryArea, googleHandover, type Handover } from '@/lib/delivery';
import { placeId } from '@/lib/favorites';
import { count, seen } from '@/lib/format';
import { bySection, menuDiets, type MenuLine } from '@/lib/menu';
import { menuPhotos, ownPhotos } from '@/lib/menu-photos';
import { menuHistory, menuHistoryLede } from '@/lib/menu-history';
import { menuFromPictures, menuSearchLede, menuSourceText } from '@/lib/menu-research';
import { googleIntervals, openingSpec, weeklyHours } from '@/lib/opening';
import { pricedAlike } from '@/lib/listed-places';
import { renderAgainSoon } from '@/lib/render-again';
import { directoryHref, hoursRows, kindInfo, kindPath, menuHeading, placeCategory, placePath, ratingText } from '@/lib/places';
import { absolute } from '@/lib/site';
import { AdSlot } from '@/components/ads/ad-slot';
import { NoAds } from '@/components/ads/no-ads';
import { PlacingLinks } from '@/components/tops/placing-links';
import { dishOfSeller } from '@/lib/taxonomy';
import { placeSellers } from '@/lib/taxonomy/line-labels';
import { placings } from '@/lib/tops';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { hasNamesake, loadBranch, loadPlace, placeCity } from '@/lib/place-reads';
import { withoutPrice } from '@/lib/unpriced';

export const revalidate = 1800;

/** Places of its kind with prices, on the page of one whose menu we do not have. */
const SIMILAR_PLACES = 4;

export function generateStaticParams() {
  return [];
}

type Params = Promise<{ slug: string }>;

/** schema.org type for each kind of place. */
const SCHEMA_TYPE: Record<PlaceKind, string> = {
  restaurant: 'Restaurant',
  parrilla: 'Restaurant',
  pizzeria: 'Restaurant',
  burger: 'FastFoodRestaurant',
  sushi: 'Restaurant',
  rotiseria: 'FoodEstablishment',
  takeaway: 'FoodEstablishment',
  fast_food: 'FastFoodRestaurant',
  cafe: 'CafeOrCoffeeShop',
  bar: 'BarOrPub',
  bakery: 'Bakery',
  ice_cream: 'IceCreamShop',
  liquor_store: 'LiquorStore',
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const detail = await loadPlace((await params).slug);
  if (!detail) return {};
  const city = placeCity(detail);
  const ownMenu = detail.menu?.items.length ?? 0;
  // A chain has many places of one name in a city: the street tells their results apart.
  const where = [(await hasNamesake(detail)) ? detail.street : null, city].filter(Boolean).join(', ');
  const who = where ? `${detail.name} (${where})` : detail.name;
  const rating = ratingText(detail.rating, detail.ratingCount);
  if (detail.partial) {
    return pageMetadata({
      title: fitTitle(detail.phone ? `${who}: teléfono y ubicación` : `${who}: ubicación`, who),
      description: describe(`${detail.name}: ${placeCategory(detail).toLowerCase()} en ${detail.address ?? city}.`, rating && `Puntaje ${rating} en Google Maps.`),
      path: placePath(detail),
    });
  }
  // Only what the page has: a title that promises a phone to a place without one loses the reader.
  const promises = ownMenu
    ? [...(detail.phone ? ['carta con precios, teléfono y horario', 'carta con precios y teléfono'] : ['carta con precios y horario']), 'carta con precios']
    : detail.phone
      ? ['teléfono, horario y cómo pedir', 'teléfono y horario', 'teléfono']
      : ['horario, ubicación y puntaje', 'horario y ubicación', 'horario'];
  return pageMetadata({
    title: fitTitle(...promises.map((promise) => `${who}: ${promise}`), who),
    description: describe(
      `${detail.name}: ${placeCategory(detail).toLowerCase()} en ${detail.street ? [detail.street, city].filter(Boolean).join(', ') : (detail.address ?? city)}.`,
      ownMenu > 0 && `Carta con ${count(ownMenu)} precios.`,
      !ownMenu && detail.vendorIds.length > 0 && 'Su carta con precios.',
      rating && `Puntaje ${rating} en Google Maps.`,
      detail.phone ? 'Teléfono para pedir, horario y ubicación.' : 'Horario, ubicación y cómo pedir.',
    ),
    path: placePath(detail),
    index: detail.closed !== 'permanent',
  });
}

function OutLink({
  href,
  placeId,
  target,
  icon,
  children,
}: {
  href: string;
  placeId: string;
  target: 'maps' | 'reservation' | 'order' | 'menu';
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <Button variant="outline" asChild>
      <TrackLink href={href} rel="nofollow noopener" target="_blank" event={{ name: 'outbound_place', params: { place_id: placeId, target } }}>
        {icon}
        {children}
        <span className="sr-only">(se abre en otra pestaña)</span>
      </TrackLink>
    </Button>
  );
}

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');

/** Google's services, with delivery granted when a delivery app or an ordering site sells it. */
function placeHandover(detail: PlaceDetail): Handover | null {
  const google = googleHandover(detail.services);
  const onApps = detail.vendorIds.length > 0 || detail.orderOnline.length > 0;
  if (!onApps) return google;
  return { delivery: true, pickup: google?.pickup ?? false };
}

export default async function PlacePage({ params }: { params: Params }) {
  const { slug } = await params;
  const detail = await loadPlace(slug);
  if (!detail) notFound();
  const path = placePath(detail);
  // The name in the URL follows the place's current name; a stored listing may still have the old one.
  if (!detail.partial && `/restaurante/${slug}` !== path) permanentRedirect(path);
  if (detail.partial) await renderAgainSoon();

  // A `partial` place may well have a menu: it was not read.
  const noMenu = !detail.partial && detail.vendorIds.length === 0 && !detail.menu?.items.length;
  const chain = chainOf(detail.name);
  const [nearby, branch, alike] = await Promise.all([
    // The catalog just failed to answer for the place itself: do not wait for it again.
    detail.partial ? null : attempt(() => placesAround(detail, 9)),
    loadBranch(detail),
    // A branch of a chain has the prices of its chain, one tap away.
    noMenu && !chain ? pricedAlike(detail, SIMILAR_PLACES) : [],
  ]);
  const shown = new Set([detail.id, ...alike.map((item) => item.id)]);
  const neighbours = nearby?.ok ? nearby.value.items.filter((item) => !shown.has(item.id)).slice(0, 8) : [];
  const city = placeCity(detail);
  const hours = hoursRows(detail.openingHours);
  const order = placeDirectOrder(detail);
  const channels = orderChannels(order, branch?.detail?.url);
  const callable = Boolean(channels.phone || channels.whatsapp);
  const similar = <SimilarPlaces of={detail} places={alike} />;
  const galleryOrder = detail.closed ? undefined : { channels, vendorId: `g${detail.id}`, name: detail.name };
  const kind = kindInfo(detail.kind);
  const menu = detail.menu ?? null;
  const history = menuHistory(menu?.changes);
  const media = detail.media ?? null;
  const logo = media?.logo ?? branch?.detail?.logo ?? null;
  // Its own menu says what it charges at the place; the app's stands in when it publishes none.
  const lines: MenuLine[] = menu?.items.length ? menu.items : (branch?.lines ?? []);
  const sellers = placeSellers(detail);
  const dishOf = dishOfSeller(sellers);
  const dietsOf = await dietsOnMenu(lines, [{ place: detail }, ...(branch?.detail ? [{ vendor: branch.detail }] : [])]);
  const sections = menu ? bySection(menu.items, { dishOf, dietsOf }) : [];
  // The page that has that menu.
  const menuPath = menu?.items.length ? path : `/local/${detail.vendorIds[0]}`;
  const diets = menuDiets(lines.map(dietsOf));
  // Only the first branch's app menu is read here: when that failed, or there are more ("Bar Carlitos - Pizzas"), nobody knows which of them have a price.
  const unpriced = detail.vendorIds.length > 1 || (branch && !branch.menuRead) ? [] : withoutPrice(detail.dishes ?? [], [...(menu?.items ?? []), ...(branch?.lines ?? [])], dishOf);
  const photos = [...ownPhotos(media), ...menuPhotos([...(menu?.items ?? []), ...(branch?.lines ?? [])])];

  const discounts = await cardDiscounts();
  const discount = detail.closed === 'permanent' ? null : discounts.at(detail);
  const cards = discount && summaryOf(discount);

  const facts: PlaceFact[] = [
    ...(diets.some((diet) => diet.count > 0) ? [{ label: 'Dietas', value: <DietLinks diets={diets} menuPath={menuPath} /> }] : []),
    ...(hours.length ? [{ label: 'Horario', id: HOURS_ID, value: <HoursTable rows={hours} /> }] : []),
    ...(cards ? [{ label: 'Tarjetas', value: <CardDiscountsLink summary={cards} /> }] : []),
    ...(detail.services.length ? [{ label: 'Servicios', value: detail.services.join(', ') }] : []),
    ...(detail.priceRange ? [{ label: 'Precios', value: detail.priceRange }] : []),
    ...(detail.description ? [{ label: 'Según Google', value: detail.description }] : []),
  ];

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Restaurantes', href: '/restaurantes' },
          // The pages of a city are made of its places to eat: a town with only shops has none.
          ...(detail.city && city && !kind.shop ? [{ name: city, href: `/restaurantes/${detail.city}` }] : []),
          // A closed place is not counted in its city, so that page may not exist.
          ...(detail.city && detail.kind !== 'restaurant' && !detail.closed
            ? [{ name: kind.label, href: kind.shop ? directoryHref({ city: detail.city, kind }) : kindPath(detail.city, detail.kind) }]
            : []),
          { name: detail.name, href: path },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': SCHEMA_TYPE[detail.kind],
          name: detail.name,
          url: absolute(path),
          ...(logo ? { logo } : {}),
          ...(photos.length ? { image: photos.slice(0, 3).map((photo) => photo.src) } : {}),
          ...(detail.phone ? { telephone: detail.phone } : {}),
          address: {
            '@type': 'PostalAddress',
            streetAddress: detail.street ?? detail.address ?? undefined,
            addressLocality: city || undefined,
            postalCode: detail.postalCode ?? undefined,
            addressRegion: detail.department ?? undefined,
            addressCountry: 'UY',
          },
          geo: { '@type': 'GeoCoordinates', latitude: detail.lat, longitude: detail.lng },
          hasMap: detail.mapsUrl,
          ...(detail.priceRange ? { priceRange: detail.priceRange } : {}),
          ...openingSpec(googleIntervals(detail.openingHours)),
          ...(menu?.items.length && !kind.shop ? { hasMenu: absolute(`${path}#carta`) } : {}),
          sameAs: [detail.website, detail.instagram ? `https://www.instagram.com/${detail.instagram}/` : null, detail.facebook].filter(Boolean),
        }}
      />

      <PlaceHeader
        name={detail.name}
        logo={logo}
        category={placeCategory(detail)}
        address={detail.address ? <AddressLink address={detail.address} mapUrl={detail.mapsUrl} placeId={detail.id} /> : null}
        ratings={detail.rating ? <PlaceRating value={detail.rating} ratings={detail.ratingCount} source="en Google Maps" /> : null}
        contact={
          detail.closed === 'permanent' ? null : (
            <>
              <HeadlinePhone vendorId={`g${detail.id}`} order={order} />
              <FavoriteButton
                variant="label"
                favorite={{
                  id: placeId(`carta:${detail.id}`),
                  kind: 'lugar',
                  name: detail.name,
                  ...(detail.address ? { detail: detail.address } : {}),
                  href: path,
                  ...(logo ? { image: logo } : {}),
                  order: channels,
                }}
              />
              <PlacingLinks placings={placings({ placeId: detail.id, vendorIds: detail.vendorIds })} />
            </>
          )
        }
        facts={facts}
      >
        {detail.closed === 'permanent' ? null : <FollowRow id={placeId(`carta:${detail.id}`)} source="page" className="mt-3" />}
        {detail.closed ? (
          <div className="mt-4">
            <Notice>{detail.closed === 'permanent' ? 'Google Maps lo marca como cerrado definitivamente.' : 'Google Maps lo marca como cerrado temporalmente.'}</Notice>
          </div>
        ) : null}

        {detail.partial ? (
          <div className="mt-4">
            <Notice>Ahora no pudimos leer el horario ni la carta de este lugar. Probá de nuevo en un rato.</Notice>
          </div>
        ) : null}

        {detail.vendorIds.length ? (
          <div className="mt-5 rounded-xl border border-primary/25 bg-primary/5 p-4 sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <p className="font-heading text-lg font-bold">También está en una app de delivery</p>
              <p className="mt-1 text-sm text-muted-foreground">Mirá su carta con precios, fotos y cambios de precio.</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 sm:mt-0 sm:justify-end">
              {detail.vendorIds.map((id, index) => (
                <Button key={id} asChild>
                  <Link href={`/local/${id}`}>
                    <UtensilsCrossed aria-hidden="true" />
                    {detail.vendorIds.length > 1 ? `Carta y precios (${index + 1})` : 'Carta y precios'}
                  </Link>
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-2">
          <OutLink href={detail.mapsUrl} placeId={detail.id} target="maps" icon={<MapPin aria-hidden="true" />}>
            Ver en Google Maps
          </OutLink>
          {detail.menuUrl ? (
            <OutLink href={detail.menuUrl} placeId={detail.id} target="menu" icon={<UtensilsCrossed aria-hidden="true" />}>
              Ver su carta
            </OutLink>
          ) : null}
          {/* Most branches of a chain publish no menu of their own: its page says what the others charge. */}
          {chain ? (
            <Button variant="outline" asChild>
              <Link href={chainPath(chain)}>
                <Store aria-hidden="true" />
                Precios de {chain.name}
              </Link>
            </Button>
          ) : null}
          {detail.reservations.map((link) => (
            <OutLink key={link.url} href={link.url} placeId={detail.id} target="reservation" icon={<CalendarCheck aria-hidden="true" />}>
              Reservar{/google\./.test(host(link.url)) ? ' por Google' : ` en ${link.source}`}
            </OutLink>
          ))}
        </div>
        <p className="mt-4 flex items-center gap-1 text-xs text-muted-foreground">
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Datos de Google Maps{detail.partial ? '' : `, ${seen(detail.lastSeenAt)}`}. Confirmá horario y envío con el local.
        </p>
      </PlaceHeader>

      <PlaceBio media={media} placeId={detail.id} />

      {photos.length > 0 ? (
        <section aria-labelledby="fotos" className="mb-10">
          <SectionHeading id="fotos" title="Fotos" lede={`Las que el local publica en su ${media?.photos.length ? 'Instagram' : 'carta'}. Tocá una para verlas una por una.`} />
          <PhotoStrip photos={photos} label={`Fotos de ${detail.name}`} context={`place-strip:${detail.id}`} order={galleryOrder} />
          {media?.photos.length ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Las fotos son del local. ¿Es el tuyo y querés cambiarlas o sacarlas? Escribinos desde «Enviar una sugerencia», al pie de la página.
            </p>
          ) : null}
        </section>
      ) : null}

      {/* With nobody to call, the way on comes before how to order from it. */}
      {callable && !detail.closed ? null : similar}

      {detail.closed === 'permanent' ? null : (
        <HowToOrder
          contactId={`g${detail.id}`}
          name={detail.name}
          point={{ lat: detail.lat, lng: detail.lng }}
          hours={detail.closed ? null : weeklyHours(null, detail.openingHours)}
          hoursHref={hours.length ? `#${HOURS_ID}` : undefined}
          handover={placeHandover(detail)}
          area={deliveryArea(detail)}
          order={order}
          phoneSearch={placePhoneSearch(detail)}
          actions={
            detail.orderOnline.length
              ? detail.orderOnline.map((link) => (
                  <OutLink key={link.url} href={link.url} placeId={detail.id} target="order" icon={<ShoppingBag aria-hidden="true" />}>
                    Pedir en {link.source}
                  </OutLink>
                ))
              : null
          }
        />
      )}

      <CardDiscounts place={discount} readAt={discounts.readAt} name={detail.name} from="restaurante" />

      {callable && !detail.closed ? similar : null}

      <CreatorVideos videos={creatorVideos({ placeId: detail.id, vendorIds: detail.vendorIds })} placeName={detail.name} contextId={`g${detail.id}`} />

      {branch && !menu?.items.length ? <MenuPreview lines={branch.lines} href={`/local/${detail.vendorIds[0]}#carta`} name={detail.name} /> : null}

      <MenuProfile lines={lines} sellers={sellers} name={detail.name} menuHref={menu?.items.length ? '#carta' : `/local/${detail.vendorIds[0]}#carta`} />

      {menu && sections.length > 0 ? (
        <section aria-labelledby="carta" className="mb-10">
          <SectionHeading
            id="carta"
            title={menuHeading(detail.name)}
            lede={`${menuSourceText(menu)}, ${seen(menu.checkedAt).replace('visto', 'leída')}. Son los precios que el local publica (en el salón suelen ser menores que en las apps); pueden haber cambiado.`}
          />
          {menuFromPictures(menu) ? (
            <p className="mb-3 rounded-lg bg-muted/60 px-3 py-2 text-sm">
              Estos precios salen de fotos de la carta, leídas con IA: pueden tener errores. Confirmalos con el local antes de pedir.
            </p>
          ) : null}
          <MenuBrowser vendorId={`g${detail.id}`} seller={`carta:${detail.id}`} path={path} vendorName={detail.name} sections={sections} order={galleryOrder} />
          {menu.url ? (
            <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <TrackLink
                href={menu.url}
                rel="nofollow noopener"
                target="_blank"
                className="underline underline-offset-2"
                event={{ name: 'outbound_place', params: { place_id: detail.id, target: 'menu' } }}
              >
                Carta original en {host(menu.url)}
                <span className="sr-only"> (se abre en otra pestaña)</span>
              </TrackLink>
            </p>
          ) : null}
          {detail.menuResearch && detail.menuResearch.sources.length > 1 ? (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted-foreground">Dónde buscamos esta carta</summary>
              <MenuResearchNote research={detail.menuResearch} placeId={detail.id} className="mt-2 space-y-2" />
            </details>
          ) : null}
        </section>
      ) : !detail.vendorIds.length && detail.menuResearch ? (
        <section aria-labelledby="carta" className="mb-10">
          <SectionHeading id="carta" title="Carta" lede={menuSearchLede(detail.menuResearch, seen(detail.menuResearch.checkedAt).replace('visto ', ''))} />
          <MenuResearchNote research={detail.menuResearch} placeId={detail.id} />
          <p className="mt-3 text-sm text-muted-foreground">{callable ? 'Mientras tanto, pedile la carta por teléfono o WhatsApp. ' : ''}La volvemos a buscar cada tanto.</p>
        </section>
      ) : null}

      <PlaceDishes dishes={unpriced} placeId={detail.id} name={detail.name} />

      {history ? (
        <section aria-labelledby="cambios" className="mb-10">
          <SectionHeading
            id="cambios"
            title="Cambios de la carta"
            lede={`${menuHistoryLede(history)} Volvemos a leer la carta cada tanto y guardamos cada cambio.`}
            action={detail.closed === 'permanent' ? null : <FollowButton id={placeId(`carta:${detail.id}`)} source="changes" label="Avisarme si cambia" />}
          />
          <MenuHistoryList history={history} />
        </section>
      ) : null}

      <ClientReviews reviews={branch?.detail?.reviews ?? []} />

      {neighbours.length > 0 ? (
        <section aria-labelledby="cerca" className="mb-10">
          <SectionHeading id="cerca" title="Otros lugares cerca" lede="A menos de 1 km, del más cercano al más lejano." />
          <PlaceList places={neighbours} caption={`Lugares cerca de ${detail.name}`} />
        </section>
      ) : null}

      {/* Without prices the page says too little to carry ads (lib/places.ts, hasPrices). */}
      {noMenu ? <NoAds /> : <AdSlot kind="multiplex" />}
    </>
  );
}
