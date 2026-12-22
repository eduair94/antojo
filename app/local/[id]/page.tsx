import type { Metadata } from 'next';
import { ExternalLink, Star } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache, type ReactNode } from 'react';
import { TrackLink } from '@/components/analytics/track-link';
import { ChangeList } from '@/components/dish/change-list';
import { PhotoStrip } from '@/components/dish/photo-strip';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { HeadlinePhone } from '@/components/vendor/direct-order';
import { HOURS_ID, HowToOrder } from '@/components/vendor/how-to-order';
import { MenuBrowser } from '@/components/vendor/menu-browser';
import { CatalogError, fullMenu, vendor, vendorPriceChanges, type VendorDetail } from '@/lib/catalog';
import { directOrder, phoneSearch } from '@/lib/contacts';
import { attempt, comparableChanges } from '@/lib/data';
import { appHandover, deliveryArea, googleHandover } from '@/lib/delivery';
import { cityName, count, price, seen, thumbnail, weekdays } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { bySection } from '@/lib/menu';
import { ownMenuOf } from '@/lib/own-menus';
import { menuSavings, ownPriceOf } from '@/lib/own-price';
import { weeklyHours } from '@/lib/opening';
import { hoursRows, placePath } from '@/lib/places';
import { absolute } from '@/lib/site';
import { AdSlot } from '@/components/ads/ad-slot';

export const revalidate = 1800;

export function generateStaticParams() {
  return [];
}

type Params = Promise<{ id: string }>;

/** The vendor, or null when the catalog does not know it. Other errors propagate to the error page. */
const loadVendor = cache(async (id: string): Promise<VendorDetail | null> => {
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  try {
    return await vendor(id);
  } catch (error) {
    if (error instanceof CatalogError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});

function place(detail: VendorDetail): string {
  const parts = [detail.address?.street, detail.address?.locality, cityName(detail.city)].filter((part): part is string => Boolean(part));
  return [...new Set(parts)].join(', ');
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const detail = await loadVendor((await params).id);
  if (!detail) return {};
  const name = detail.name ?? 'Local';
  return {
    title: `${name}: carta y precios`,
    description: `Carta con precios de ${name}${detail.city ? ` en ${cityName(detail.city)}` : ''}: ${count(detail.menuProducts)} productos, horarios y cambios de precio.`,
    alternates: { canonical: `/local/${detail.id}` },
    robots: detail.menuProducts > 0 ? undefined : { index: false, follow: true },
  };
}

/** Review dates come as ISO dates or as words relative to when we read them ("Hoy"); only real dates are shown. */
function reviewDate(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  return new Date(value).toLocaleDateString('es-UY', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Montevideo' });
}

function Fact({ label, id, children }: { label: string; id?: string; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-24 space-y-0.5">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export default async function VendorPage({ params }: { params: Params }) {
  const detail = await loadVendor((await params).id);
  if (!detail) notFound();

  const google = detail.googlePlace ?? null;
  const [menu, changes, own] = await Promise.all([
    attempt(() => fullMenu(detail.id)),
    attempt(() => vendorPriceChanges(detail.id, { kind: 'price', limit: 100 })),
    // The same place's own menu (its website), when it publishes one: one read, only for those branches.
    google?.menuItems ? ownMenuOf(google) : null,
  ]);
  keepLastGood(menu);
  const priced = menu.ok ? menu.value.items.filter((item) => item.price != null) : [];
  const sections = bySection(priced, own ? (item) => ownPriceOf(own.prices, item) : undefined);
  const savings = own ? menuSavings(priced.map((item) => ({ price: item.price!, ownPrice: ownPriceOf(own.prices, item) }))) : null;
  const photos = sections.flatMap(([, items]) =>
    items.filter((item) => item.image).map((item) => ({ src: item.image!, alt: item.name, title: item.name, detail: price(item.price) })),
  );
  const priceMoves = changes.ok ? comparableChanges(changes.value.items).slice(0, 12) : [];
  const name = detail.name ?? 'Local sin nombre';
  const hours = detail.openingHours.filter((slot) => slot.opens && slot.closes);
  const address = place(detail);
  const path = `/local/${detail.id}`;
  const order = directOrder(detail);
  // Google's hours only when the delivery app publishes none.
  const googleHours = hours.length ? [] : hoursRows(google?.openingHours);
  const telephone = order?.kind === 'direct' ? order.contact.phone : undefined;
  const point = detail.lat != null && detail.lng != null ? { lat: detail.lat, lng: detail.lng } : null;
  const handover = appHandover(detail.deliveryMethods) ?? (google ? googleHandover(google.services) : null);

  return (
    <>
      <Breadcrumbs items={[{ name: 'Inicio', href: '/' }, ...(detail.city ? [{ name: cityName(detail.city), href: `/ciudad/${detail.city}` }] : []), { name, href: path }]} />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Restaurant',
          name,
          url: absolute(path),
          ...(detail.logo ? { image: detail.logo } : {}),
          ...(telephone ? { telephone } : {}),
          ...(detail.cuisines.length ? { servesCuisine: detail.cuisines } : {}),
          ...(address
            ? { address: { '@type': 'PostalAddress', streetAddress: detail.address?.street ?? undefined, addressLocality: cityName(detail.city), addressCountry: 'UY' } }
            : {}),
          ...(detail.lat != null && detail.lng != null ? { geo: { '@type': 'GeoCoordinates', latitude: detail.lat, longitude: detail.lng } } : {}),
          ...(hours.length
            ? { openingHoursSpecification: hours.map((slot) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: slot.days, opens: slot.opens, closes: slot.closes })) }
            : {}),
        }}
      />

      <header className="mb-8 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-start gap-4">
          {detail.logo ? (
            <Image
              src={thumbnail(detail.logo, 88)}
              alt=""
              width={72}
              height={72}
              unoptimized
              className="size-16 shrink-0 rounded-xl border border-border object-cover sm:size-[72px]"
            />
          ) : null}
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl leading-tight font-extrabold tracking-tight break-words sm:text-3xl">{name}</h1>
            {address ? <p className="text-muted-foreground">{address}</p> : null}
            {detail.rating != null ? (
              <p className="tabular inline-flex items-center gap-1 text-sm">
                <Star className="size-4 fill-gilt text-gilt" aria-hidden="true" />
                <span>
                  {detail.rating.toLocaleString('es-UY', { maximumFractionDigits: 1 })} / 5{detail.ratingCount ? ` · ${count(detail.ratingCount)} opiniones` : ''}
                </span>
                <span className="text-muted-foreground">en la app de delivery</span>
              </p>
            ) : null}
            {google?.rating != null ? (
              <p className="tabular flex items-center gap-1 text-sm">
                <Star className="size-4 fill-gilt text-gilt" aria-hidden="true" />
                <span>
                  {google.rating.toLocaleString('es-UY', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 5
                  {google.ratingCount ? ` · ${count(google.ratingCount)} opiniones` : ''}
                </span>
                <Link href={placePath(google)} className="text-muted-foreground underline underline-offset-2">
                  en Google Maps
                </Link>
              </p>
            ) : null}
            <HeadlinePhone vendorId={detail.id} order={order} />
          </div>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {detail.cuisines.length ? <Fact label="Cocina">{detail.cuisines.join(', ')}</Fact> : null}
          <Fact label="Carta">
            <span className="tabular">
              {count(detail.menuProducts)} productos · {seen(detail.menuObservedAt)}
            </span>
          </Fact>
          {hours.length ? (
            <Fact label="Horario" id={HOURS_ID}>
              {hours.map((slot, index) => (
                <span key={index} className="tabular block">
                  {weekdays(slot.days)}: {slot.opens} a {slot.closes}
                </span>
              ))}
            </Fact>
          ) : null}
          {googleHours.length ? (
            <Fact label="Horario (Google Maps)" id={HOURS_ID}>
              {googleHours.map((row) => (
                <span key={row.days} className="tabular block">
                  {row.days}: {row.times}
                </span>
              ))}
            </Fact>
          ) : null}
        </dl>
      </header>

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

      {photos.length > 1 ? (
        <section aria-labelledby="fotos" className="mb-10">
          <SectionHeading id="fotos" title="Fotos" lede="Las que el local publica en su carta. Tocá una para verlas una por una." />
          <PhotoStrip photos={photos} label={`Fotos de ${name}`} context={`vendor-strip:${detail.id}`} />
        </section>
      ) : null}

      <section aria-labelledby="carta" className="mb-10">
        <SectionHeading
          id="carta"
          title="Carta y precios"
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
            <MenuBrowser vendorId={detail.id} vendorName={name} sections={sections} />
          </>
        )}
      </section>

      {detail.reviews.length > 0 ? (
        <section aria-labelledby="opiniones" className="mb-10">
          <SectionHeading id="opiniones" title="Lo que dicen los clientes" lede="Opiniones publicadas en la app de delivery, sin editar." />
          <ul className="grid gap-3 md:grid-cols-3">
            {detail.reviews.slice(0, 3).map((review, index) => (
              <li key={index} className="rounded-xl border border-border bg-card p-4">
                <blockquote className="text-pretty">“{review.text}”</blockquote>
                {reviewDate(review.date) ? <p className="mt-2 text-xs text-muted-foreground">{reviewDate(review.date)}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {priceMoves.length > 0 ? (
        <section aria-labelledby="cambios" className="mb-10">
          <SectionHeading id="cambios" title="Cambios de precio" lede="Precio de hoy contra la lectura anterior de esta carta, con la fecha de cada una." />
          <ChangeList items={priceMoves} label="Cambios de precio de este local" showVendor={false} />
        </section>
      ) : null}

      <AdSlot kind="multiplex" />
    </>
  );
}
