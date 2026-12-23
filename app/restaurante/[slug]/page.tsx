import { CalendarCheck, ExternalLink, MapPin, ShoppingBag, Star, UtensilsCrossed } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache, type ReactNode } from 'react';
import { TrackLink } from '@/components/analytics/track-link';
import { PhotoStrip } from '@/components/dish/photo-strip';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import { MenuHistoryList } from '@/components/place/menu-history';
import { MenuResearchNote } from '@/components/place/menu-research-note';
import { MenuPreview } from '@/components/place/menu-preview';
import { MenuProfile } from '@/components/place/menu-profile';
import { PlaceBio } from '@/components/place/place-bio';
import { PlaceList } from '@/components/place/place-list';
import { PlaceLogo } from '@/components/place/place-logo';
import { Button } from '@/components/ui/button';
import { ClientReviews } from '@/components/vendor/client-reviews';
import { HeadlinePhone } from '@/components/vendor/direct-order';
import { HOURS_ID, HowToOrder } from '@/components/vendor/how-to-order';
import { MenuBrowser } from '@/components/vendor/menu-browser';
import { CatalogError, fullMenu, place as getPlace, searchPlaces, vendor, type PlaceDetail, type PlaceKind } from '@/lib/catalog';
import { placeDirectOrder, placePhoneSearch } from '@/lib/contacts';
import { attempt } from '@/lib/data';
import { deliveryArea, googleHandover, type Handover } from '@/lib/delivery';
import { cityName, count, seen } from '@/lib/format';
import { bySection } from '@/lib/menu';
import { menuPhotos, ownPhotos } from '@/lib/menu-photos';
import { menuHistory, menuHistoryLede } from '@/lib/menu-history';
import { menuFromPictures, menuSearchLede, menuSourceText } from '@/lib/menu-research';
import { weeklyHours } from '@/lib/opening';
import { hoursRows, kindInfo, kindPath, placeIdFromSlug, placePath } from '@/lib/places';
import { absolute } from '@/lib/site';
import { AdSlot } from '@/components/ads/ad-slot';
import { PlacingLinks } from '@/components/tops/placing-links';
import { placings } from '@/lib/tops';

export const revalidate = 1800;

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
  takeaway: 'FoodEstablishment',
  fast_food: 'FastFoodRestaurant',
  cafe: 'CafeOrCoffeeShop',
  bar: 'BarOrPub',
  bakery: 'Bakery',
  ice_cream: 'IceCreamShop',
};

/** The place, or null when the catalog does not know it. Other errors propagate to the error page. */
const loadPlace = cache(async (slug: string): Promise<PlaceDetail | null> => {
  const id = placeIdFromSlug(slug);
  if (!id) return null;
  try {
    return await getPlace(id);
  } catch (error) {
    if (error instanceof CatalogError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

/** The place's branch on the delivery app (the first one) and its menu: logo, photos and reviews come from there. */
async function loadBranch(detail: PlaceDetail) {
  const id = detail.vendorIds[0];
  if (!id) return null;
  const [branch, menu] = await Promise.all([attempt(() => vendor(id)), attempt(() => fullMenu(id))]);
  return { detail: branch.ok ? branch.value : null, lines: menu.ok ? menu.value.items.filter((item) => item.price != null) : [] };
}

function cityLabel(detail: PlaceDetail): string {
  return detail.cityName ?? cityName(detail.city);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const detail = await loadPlace((await params).slug);
  if (!detail) return {};
  const city = cityLabel(detail);
  const what = detail.category ?? kindInfo(detail.kind).one;
  const ownMenu = detail.menu?.items.length ?? 0;
  return {
    title: `${detail.name}${city ? ` (${city})` : ''}: ${ownMenu ? 'carta con precios, teléfono y horario' : 'teléfono, horario y cómo pedir'}`,
    description: `${what} en ${detail.address ?? city}. ${ownMenu ? `Carta con ${count(ownMenu)} precios, ` : ''}${detail.phone ? 'teléfono para pedir, ' : ''}horario, ubicación y puntaje en Google Maps${!ownMenu && detail.vendorIds.length ? ', y su carta con precios' : ''}.`,
    alternates: { canonical: placePath(detail) },
    robots: detail.closed === 'permanent' ? { index: false, follow: true } : undefined,
  };
}

function Fact({ label, id, children }: { label: string; id?: string; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-24 space-y-0.5">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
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
  // The name in the URL follows the place's current name.
  if (`/restaurante/${slug}` !== path) permanentRedirect(path);

  const [nearby, branch] = await Promise.all([attempt(() => searchPlaces({ lat: detail.lat, lng: detail.lng, radiusKm: 1, sort: 'distance', limit: 9 })), loadBranch(detail)]);
  const neighbours = nearby.ok ? nearby.value.items.filter((item) => item.id !== detail.id).slice(0, 8) : [];
  const city = cityLabel(detail);
  const hours = hoursRows(detail.openingHours);
  const order = placeDirectOrder(detail);
  const kind = kindInfo(detail.kind);
  const menu = detail.menu ?? null;
  const sections = menu ? bySection(menu.items) : [];
  const history = menuHistory(menu?.changes);
  const media = detail.media ?? null;
  const logo = media?.logo ?? branch?.detail?.logo ?? null;
  // Its own menu says what it charges at the place; the app's stands in when it publishes none.
  const lines = menu?.items.length ? menu.items : (branch?.lines ?? []);
  const photos = [...ownPhotos(media), ...menuPhotos([...(menu?.items ?? []), ...(branch?.lines ?? [])])];

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Restaurantes', href: '/restaurantes' },
          ...(detail.city && city ? [{ name: city, href: `/restaurantes/${detail.city}` }] : []),
          // A closed place is not counted in its city, so that page may not exist.
          ...(detail.city && detail.kind !== 'restaurant' && !detail.closed ? [{ name: kind.label, href: kindPath(detail.city, detail.kind) }] : []),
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
          ...(menu?.url ? { hasMenu: menu.url } : {}),
          sameAs: [detail.website, detail.instagram ? `https://www.instagram.com/${detail.instagram}/` : null, detail.facebook].filter(Boolean),
        }}
      />

      <header className="mb-8 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-start gap-4">
          {logo ? <PlaceLogo src={logo} /> : null}
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium text-primary">{detail.category ?? kind.one}</p>
            <h1 className="text-2xl leading-tight font-extrabold tracking-tight break-words sm:text-3xl">{detail.name}</h1>
            {detail.address ? (
              <p className="flex items-start gap-1.5 text-muted-foreground">
                <MapPin className="mt-1 size-4 shrink-0" aria-hidden="true" />
                {detail.address}
              </p>
            ) : null}
            {detail.rating ? (
              <p className="tabular flex flex-wrap items-center gap-x-1 text-sm">
                <Star className="size-4 fill-gilt text-gilt" aria-hidden="true" />
                <span>
                  {detail.rating.toLocaleString('es-UY', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 5
                  {detail.ratingCount ? ` · ${count(detail.ratingCount)} opiniones` : ''}
                </span>
                <span className="text-muted-foreground">en Google Maps</span>
              </p>
            ) : null}
            {detail.closed === 'permanent' ? null : <HeadlinePhone vendorId={`g${detail.id}`} order={order} />}
            {detail.closed === 'permanent' ? null : <PlacingLinks placings={placings({ placeId: detail.id, vendorIds: detail.vendorIds })} />}
          </div>
        </div>

        {detail.closed ? (
          <div className="mt-4">
            <Notice>{detail.closed === 'permanent' ? 'Google Maps lo marca como cerrado definitivamente.' : 'Google Maps lo marca como cerrado temporalmente.'}</Notice>
          </div>
        ) : null}

        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {hours.length ? (
            <Fact label="Horario" id={HOURS_ID}>
              {hours.map((row) => (
                <span key={row.days} className="tabular block">
                  {row.days}: {row.times}
                </span>
              ))}
            </Fact>
          ) : null}
          {detail.services.length ? <Fact label="Servicios">{detail.services.join(', ')}</Fact> : null}
          {detail.priceRange ? <Fact label="Precios">{detail.priceRange}</Fact> : null}
          {detail.description ? <Fact label="Según Google">{detail.description}</Fact> : null}
        </dl>

        {detail.vendorIds.length ? (
          <div className="mt-5 rounded-xl border border-primary/25 bg-primary/5 p-4">
            <p className="font-heading text-lg font-bold">También está en una app de delivery</p>
            <p className="mt-1 text-sm text-muted-foreground">Mirá su carta con precios, fotos y cambios de precio.</p>
            <div className="mt-3 flex flex-wrap gap-2">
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
          {detail.reservations.map((link) => (
            <OutLink key={link.url} href={link.url} placeId={detail.id} target="reservation" icon={<CalendarCheck aria-hidden="true" />}>
              Reservar{/google\./.test(host(link.url)) ? ' por Google' : ` en ${link.source}`}
            </OutLink>
          ))}
        </div>
        <p className="mt-4 flex items-center gap-1 text-xs text-muted-foreground">
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Datos de Google Maps, {seen(detail.lastSeenAt)}. Confirmá horario y envío con el local.
        </p>
      </header>

      <PlaceBio media={media} placeId={detail.id} />

      {photos.length > 0 ? (
        <section aria-labelledby="fotos" className="mb-10">
          <SectionHeading id="fotos" title="Fotos" lede={`Las que el local publica en su ${media?.photos.length ? 'Instagram' : 'carta'}. Tocá una para verlas una por una.`} />
          <PhotoStrip photos={photos} label={`Fotos de ${detail.name}`} context={`place-strip:${detail.id}`} />
          {media?.photos.length ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Las fotos son del local. ¿Es el tuyo y querés cambiarlas o sacarlas? Escribinos desde «Enviar una sugerencia», al pie de la página.
            </p>
          ) : null}
        </section>
      ) : null}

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

      {branch && !menu?.items.length ? <MenuPreview lines={branch.lines} href={`/local/${detail.vendorIds[0]}#carta`} name={detail.name} /> : null}

      <MenuProfile lines={lines} name={detail.name} />

      {menu && sections.length > 0 ? (
        <section aria-labelledby="carta" className="mb-10">
          <SectionHeading
            id="carta"
            title="Carta y precios"
            lede={`${menuSourceText(menu)}, ${seen(menu.checkedAt).replace('visto', 'leída')}. Son los precios que el local publica (en el salón suelen ser menores que en las apps); pueden haber cambiado.`}
          />
          {menuFromPictures(menu) ? (
            <p className="mb-3 rounded-lg bg-muted/60 px-3 py-2 text-sm">
              Estos precios salen de fotos de la carta, leídas con IA: pueden tener errores. Confirmalos con el local antes de pedir.
            </p>
          ) : null}
          <MenuBrowser vendorId={`g${detail.id}`} vendorName={detail.name} sections={sections} />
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
          <p className="mt-3 text-sm text-muted-foreground">Mientras tanto, pedile la carta por teléfono o WhatsApp. La volvemos a buscar cada tanto.</p>
        </section>
      ) : null}

      {history ? (
        <section aria-labelledby="cambios" className="mb-10">
          <SectionHeading id="cambios" title="Cambios de la carta" lede={`${menuHistoryLede(history)} Volvemos a leer la carta cada tanto y guardamos cada cambio.`} />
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

      <AdSlot kind="multiplex" />
    </>
  );
}
