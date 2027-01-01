import type { Metadata } from 'next';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TrackLink } from '@/components/analytics/track-link';
import { FavoriteButton } from '@/components/favorites/favorite-button';
import { CreatorVideos } from '@/components/creators/creator-videos';
import { FollowButton } from '@/components/follow/follow-button';
import { FollowRow } from '@/components/follow/follow-row';
import { ChangeList } from '@/components/dish/change-list';
import { PhotoStrip } from '@/components/dish/photo-strip';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import { MenuProfile } from '@/components/place/menu-profile';
import { CardDiscounts, CardDiscountsLink } from '@/components/place/card-discounts';
import { HoursTable, PlaceHeader, PlaceRating, type PlaceFact } from '@/components/place/place-header';
import { Button } from '@/components/ui/button';
import { ClientReviews } from '@/components/vendor/client-reviews';
import { AddressLink } from '@/components/place/address-link';
import { HeadlinePhone } from '@/components/vendor/direct-order';
import { HOURS_ID, HowToOrder } from '@/components/vendor/how-to-order';
import { DietLinks } from '@/components/vendor/diet-links';
import { MenuBrowser } from '@/components/vendor/menu-browser';
import { branchReads, loadVendor } from '@/lib/branch-reads';
import { summaryOf } from '@/lib/card-discounts';
import { cardDiscounts } from '@/lib/card-discounts-data';
import type { VendorDetail } from '@/lib/catalog';
import { chainOf, chainPath } from '@/lib/chains';
import { directOrder, orderChannels, phoneSearch } from '@/lib/contacts';
import { creatorVideos } from '@/lib/creators';
import { comparableChanges, dietsOnMenu } from '@/lib/data';
import { appHandover, deliveryArea, directionsUrl, googleHandover } from '@/lib/delivery';
import { placeId } from '@/lib/favorites';
import { cityName, count, seen, weekdays } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { bySection, menuDiets } from '@/lib/menu';
import { menuPhotos } from '@/lib/menu-photos';
import { ownMenuOf } from '@/lib/own-menus';
import { menuSavings, ownPriceOf } from '@/lib/own-price';
import { openingSpec, weeklyHours } from '@/lib/opening';
import { hoursRows, menuHeading, placePath, ratingText } from '@/lib/places';
import { absolute } from '@/lib/site';
import { AdSlot } from '@/components/ads/ad-slot';
import { PlacingLinks } from '@/components/tops/placing-links';
import { dishOfSeller } from '@/lib/taxonomy';
import { placings } from '@/lib/tops';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

type Params = Promise<{ id: string }>;

function place(detail: VendorDetail): string {
  const parts = [detail.address?.street, detail.address?.locality, cityName(detail.city)].filter((part): part is string => Boolean(part));
  return [...new Set(parts)].join(', ');
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const detail = await loadVendor((await params).id);
  if (!detail) return {};
  const name = detail.name ?? 'Local';
  const city = cityName(detail.city);
  const rating = ratingText(detail.googlePlace?.rating ?? null, detail.googlePlace?.ratingCount ?? null);
  return pageMetadata({
    title: fitTitle(...(city ? [`${name} (${city}): carta con precios`] : []), `${name}: carta con precios`, `${name}: carta`, name),
    description: describe(
      `Carta de ${name}${city ? `, ${[detail.address?.street, city].filter(Boolean).join(', ')}` : ''}: ${count(detail.menuProducts)} productos con precio.`,
      rating && `Puntaje ${rating} en Google Maps.`,
      'Teléfono, horario y cambios de precio.',
    ),
    path: `/local/${detail.id}`,
    index: detail.menuProducts > 0,
  });
}

export default async function VendorPage({ params }: { params: Params }) {
  const found = await branchReads((await params).id);
  if (!found) notFound();
  const { detail, menu, changes } = found;

  const google = detail.googlePlace ?? null;
  // The same place's own menu (its website), when it publishes one: one read, only for those branches.
  const own = google?.menuItems ? await ownMenuOf(google) : null;
  keepLastGood(menu);
  const priced = menu.ok ? menu.value.items.filter((item) => item.price != null) : [];
  const sections = bySection(priced, {
    ownPrice: own ? (item) => ownPriceOf(own.prices, item) : undefined,
    dishOf: dishOfSeller([detail.id]),
    dietsOf: await dietsOnMenu(priced, [{ vendor: detail }]),
  });
  const diets = menuDiets(sections.flatMap(([, items]) => items));
  const savings = own ? menuSavings(priced.map((item) => ({ price: item.price!, ownPrice: ownPriceOf(own.prices, item) }))) : null;
  const photos = menuPhotos(priced);
  const priceMoves = changes.ok ? comparableChanges(changes.value.items).slice(0, 12) : [];
  const name = detail.name ?? 'Local sin nombre';
  const hours = detail.openingHours.filter((slot) => slot.opens && slot.closes);
  const address = place(detail);
  const path = `/local/${detail.id}`;
  const order = directOrder(detail);
  // Google's hours only when the delivery app publishes none.
  const googleHours = hours.length ? [] : hoursRows(google?.openingHours);
  const telephone = order?.kind === 'direct' ? order.contact.phone : undefined;
  const channels = orderChannels(order, detail.url);
  const galleryOrder = { channels, vendorId: detail.id, name };
  const chain = chainOf(detail.name);
  const point = detail.lat != null && detail.lng != null ? { lat: detail.lat, lng: detail.lng } : null;
  const handover = appHandover(detail.deliveryMethods) ?? (google ? googleHandover(google.services) : null);

  const discounts = await cardDiscounts();
  // The same place may have another name on Google Maps.
  const discount = discounts.at(detail, ...(google ? [google] : []));
  const cards = discount && summaryOf(discount);

  const facts: PlaceFact[] = [
    ...(diets.some((diet) => diet.count > 0) ? [{ label: 'Dietas', value: <DietLinks diets={diets} menuPath={path} /> }] : []),
    ...(cards ? [{ label: 'Tarjetas', value: <CardDiscountsLink summary={cards} /> }] : []),
    ...(detail.cuisines.length ? [{ label: 'Cocina', value: detail.cuisines.join(', ') }] : []),
    {
      label: 'Carta',
      value: (
        <span className="tabular">
          {count(detail.menuProducts)} productos · {seen(detail.menuObservedAt)}
        </span>
      ),
    },
    ...(hours.length
      ? [{ label: 'Horario', id: HOURS_ID, value: <HoursTable rows={hours.map((slot) => ({ days: weekdays(slot.days), times: `${slot.opens} a ${slot.closes}` }))} /> }]
      : []),
    ...(googleHours.length ? [{ label: 'Horario', source: 'Google Maps', id: HOURS_ID, value: <HoursTable rows={googleHours} /> }] : []),
  ];

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          // The chain's page has its other branches and what each one charges.
          ...(chain ? [{ name: chain.name, href: chainPath(chain) }] : detail.city ? [{ name: cityName(detail.city), href: `/ciudad/${detail.city}` }] : []),
          { name, href: path },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Restaurant',
          name,
          url: absolute(path),
          ...(detail.logo ? { logo: detail.logo } : {}),
          ...(photos.length || detail.logo ? { image: photos.length ? photos.slice(0, 3).map((photo) => photo.src) : detail.logo } : {}),
          ...(telephone ? { telephone } : {}),
          ...(detail.cuisines.length ? { servesCuisine: detail.cuisines } : {}),
          ...(address
            ? { address: { '@type': 'PostalAddress', streetAddress: detail.address?.street ?? undefined, addressLocality: cityName(detail.city), addressCountry: 'UY' } }
            : {}),
          ...(detail.lat != null && detail.lng != null ? { geo: { '@type': 'GeoCoordinates', latitude: detail.lat, longitude: detail.lng } } : {}),
          ...openingSpec(weeklyHours(detail.openingHours, google?.openingHours)?.intervals ?? []),
          hasMenu: absolute(path),
        }}
      />

      <PlaceHeader
        name={name}
        logo={detail.logo}
        address={address ? <AddressLink address={address} mapUrl={google?.mapsUrl ?? (point ? directionsUrl(point) : null)} placeId={detail.id} /> : null}
        ratings={
          <>
            {detail.rating ? <PlaceRating value={detail.rating} ratings={detail.ratingCount} source="en la app de delivery" /> : null}
            {google?.rating ? (
              <PlaceRating
                value={google.rating}
                ratings={google.ratingCount}
                source={
                  <Link href={placePath(google)} className="underline underline-offset-2">
                    en Google Maps
                  </Link>
                }
              />
            ) : null}
          </>
        }
        contact={
          <>
            <HeadlinePhone vendorId={detail.id} order={order} />
            <FavoriteButton
              variant="label"
              favorite={{
                id: placeId(`app:${detail.id}`),
                kind: 'lugar',
                name,
                ...(address ? { detail: address } : {}),
                href: path,
                ...(detail.logo ? { image: detail.logo } : {}),
                order: channels,
              }}
            />
            <PlacingLinks placings={placings({ placeId: google?.id, vendorIds: [detail.id] })} />
          </>
        }
        facts={facts}
      >
        <FollowRow id={placeId(`app:${detail.id}`)} source="page" className="mt-3" />
      </PlaceHeader>

      {photos.length > 1 ? (
        <section aria-labelledby="fotos" className="mb-10">
          <SectionHeading id="fotos" title="Fotos" lede="Las que el local publica en su carta. Tocá una para verlas una por una." />
          <PhotoStrip photos={photos} label={`Fotos de ${name}`} context={`vendor-strip:${detail.id}`} order={galleryOrder} />
        </section>
      ) : null}

      <HowToOrder
        contactId={detail.id}
        name={name}
        point={point}
        hours={weeklyHours(detail.openingHours, google?.openingHours)}
        hoursHref={hours.length || googleHours.length ? `#${HOURS_ID}` : undefined}
        handover={handover}
        area={point ? deliveryArea(point) : null}
        order={order}
        phoneSearch={phoneSearch(detail)}
        actions={
          detail.url ? (
            <Button variant="ember" size="lg" className="w-full sm:w-auto" asChild>
              <TrackLink href={detail.url} rel="nofollow noopener" target="_blank" event={{ name: 'outbound_menu', params: { vendor_id: detail.id } }}>
                Pedir en la app de delivery
                <ExternalLink aria-hidden="true" />
                <span className="sr-only">(se abre en otra pestaña)</span>
              </TrackLink>
            </Button>
          ) : null
        }
      />

      <CardDiscounts place={discount} readAt={discounts.readAt} name={name} from="local" />

      <CreatorVideos videos={creatorVideos({ placeId: google?.id, vendorIds: [detail.id] })} placeName={name} contextId={detail.id} />

      <MenuProfile lines={priced} name={name} menuHref="#carta" sellers={[detail.id]} />

      <section aria-labelledby="carta" className="mb-10">
        <SectionHeading
          id="carta"
          title={sections.length > 0 ? menuHeading(name) : 'Carta y precios'}
          lede={menu.ok && sections.length > 0 ? `Carta ${seen(menu.value.observedAt).replace('visto', 'leída')}. Los precios pueden haber cambiado desde entonces.` : undefined}
        />
        {!menu.ok ? (
          <Notice report>{menu.error}</Notice>
        ) : sections.length === 0 ? (
          <Notice>Todavía no leímos la carta de este lugar.</Notice>
        ) : (
          <>
            {own && savings && savings.compared > 0 ? (
              <p className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-sm">
                {savings.cheaper > 0 ? (
                  <strong className="text-primary">
                    Pidiendo directo, {count(savings.cheaper)} {savings.cheaper === 1 ? 'plato sale más barato' : 'platos salen más baratos'}
                    {savings.medianPct ? ` (${savings.medianPct}\u00a0% menos en la mediana)` : ''}.{' '}
                  </strong>
                ) : (
                  'Los platos que también están en su carta cuestan lo mismo o más ahí. '
                )}
                Comparamos {count(savings.compared)} {savings.compared === 1 ? 'plato' : 'platos'} de esta carta de PedidosYa con la que {name} publica en su sitio: el precio de su
                carta aparece junto a cada uno.{' '}
                <Link href={own.href} className="font-medium underline underline-offset-2">
                  Ver su carta
                </Link>
              </p>
            ) : null}
            <MenuBrowser vendorId={detail.id} seller={detail.id} path={path} vendorName={name} sections={sections} order={galleryOrder} />
          </>
        )}
      </section>

      <ClientReviews reviews={detail.reviews} />

      {priceMoves.length > 0 ? (
        <section aria-labelledby="cambios" className="mb-10">
          <SectionHeading
            id="cambios"
            title="Cambios de precio"
            lede="Precio de hoy contra la lectura anterior de esta carta, con la fecha de cada una."
            action={<FollowButton id={placeId(`app:${detail.id}`)} source="changes" label="Avisarme si cambia" />}
          />
          <ChangeList items={priceMoves} label="Cambios de precio de este local" showVendor={false} />
        </section>
      ) : null}

      <AdSlot kind="multiplex" />
    </>
  );
}
