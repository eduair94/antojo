import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Board } from '@/components/Board';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { CatalogError, fullMenu, vendor, vendorPriceChanges, type Product, type VendorDetail } from '@/lib/catalog';
import { attempt, saneChanges } from '@/lib/data';
import { cityName, count, percent, price, seen, thumbnail, weekdays } from '@/lib/format';
import { absolute } from '@/lib/site';
import { normalize } from '@/lib/text';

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

/** A description worth printing: not empty and not the name repeated. */
function addsToName(item: Product): boolean {
  if (!item.description) return false;
  const clean = (text: string) => normalize(text).replace(/[.\s]+$/, '');
  return !clean(item.name).startsWith(clean(item.description)) && !clean(item.description).startsWith(clean(item.name));
}

/** Menu grouped by its own sections, in the order the place lists them. */
function bySection(items: Product[]): [string, Product[]][] {
  const groups = new Map<string, Product[]>();
  for (const item of items) {
    const section = item.section?.trim() || 'Otros';
    groups.set(section, [...(groups.get(section) ?? []), item]);
  }
  return [...groups.entries()];
}

export default async function VendorPage({ params }: { params: Params }) {
  const detail = await loadVendor((await params).id);
  if (!detail) notFound();

  const [menu, changes] = await Promise.all([attempt(() => fullMenu(detail.id)), attempt(() => vendorPriceChanges(detail.id, { kind: 'price', limit: 50 }))]);
  const sections = menu.ok ? bySection(menu.value.items.filter((item) => item.price != null)) : [];
  const recentChanges = changes.ok ? saneChanges(changes.value.items).slice(0, 12) : [];
  const name = detail.name ?? 'Local sin nombre';
  const hours = detail.openingHours.filter((slot) => slot.opens && slot.closes);
  const address = place(detail);
  const path = `/local/${detail.id}`;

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
          ...(detail.cuisines.length ? { servesCuisine: detail.cuisines } : {}),
          ...(address
            ? { address: { '@type': 'PostalAddress', streetAddress: detail.address?.street ?? undefined, addressLocality: cityName(detail.city), addressCountry: 'UY' } }
            : {}),
          ...(detail.lat != null && detail.lng != null ? { geo: { '@type': 'GeoCoordinates', latitude: detail.lat, longitude: detail.lng } } : {}),
          ...(detail.openingHours.length
            ? {
                openingHoursSpecification: detail.openingHours
                  .filter((slot) => slot.opens && slot.closes)
                  .map((slot) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: slot.days, opens: slot.opens, closes: slot.closes })),
              }
            : {}),
        }}
      />
      <div className="page">
        <Board as="article" aria-labelledby="local">
          <header className="vendor-head">
            {detail.logo ? <Image src={thumbnail(detail.logo, 88)} alt="" width={88} height={88} unoptimized /> : null}
            <div>
              <h1 id="local" className="board-title">
                {name}
              </h1>
              {address ? <p className="board-lede">{address}</p> : null}
            </div>
          </header>

          <dl className="facts">
            {detail.cuisines.length ? (
              <div>
                <dt>Cocina</dt>
                <dd>{detail.cuisines.join(', ')}</dd>
              </div>
            ) : null}
            {detail.rating != null ? (
              <div>
                <dt>Puntaje en la app de delivery</dt>
                <dd className="tabular">
                  {detail.rating.toLocaleString('es-UY', { maximumFractionDigits: 1 })} / 5{detail.ratingCount ? ` · ${count(detail.ratingCount)} opiniones` : ''}
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Carta</dt>
              <dd className="tabular">
                {count(detail.menuProducts)} productos · {seen(detail.menuObservedAt)}
              </dd>
            </div>
            {hours.length ? (
              <div>
                <dt>Horario</dt>
                <dd>
                  {hours.map((slot, index) => (
                    <span key={index} className="tabular line">
                      {weekdays(slot.days)}: {slot.opens} a {slot.closes}
                    </span>
                  ))}
                </dd>
              </div>
            ) : null}
            {detail.deliveryMethods.length ? (
              <div>
                <dt>Entrega</dt>
                <dd>{[...new Set(detail.deliveryMethods.map((method) => (/pick/i.test(method) ? 'retiro en el local' : 'envío a domicilio')))].join(', ')}</dd>
              </div>
            ) : null}
          </dl>

          {detail.url ? (
            <p className="board-foot">
              <span>Para pedir, entrá a su carta online.</span>
              <a href={detail.url} rel="nofollow noopener" target="_blank">
                Ver su carta online
              </a>
            </p>
          ) : null}

          {detail.reviews.length > 0 ? (
            <section className="board-section" aria-labelledby="opiniones">
              <h2 id="opiniones">Lo que dicen los clientes</h2>
              <p>Opiniones publicadas en la app de delivery, sin editar.</p>
              <ul className="reviews">
                {detail.reviews.slice(0, 3).map((review, index) => (
                  <li key={index}>
                    <q>{review.text}</q>
                    {reviewDate(review.date) ? <small>{reviewDate(review.date)}</small> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </Board>
        <section className="sheet" aria-labelledby="carta">
          <h2 id="carta">Carta y precios</h2>
          {!menu.ok ? (
            <p className="notice">{menu.error}</p>
          ) : sections.length === 0 ? (
            <p className="notice">Todavía no leímos la carta de este lugar.</p>
          ) : (
            <>
              <p>Carta {seen(menu.value.observedAt).replace('visto', 'leída')}. Los precios pueden haber cambiado desde entonces.</p>
              {sections.map(([section, items]) => (
                <div key={section} className="menu-section">
                  <h3>{section}</h3>
                  {items.map((item) => (
                    <div key={item.id} className="menu-item">
                      <span className="name">{item.name}</span>
                      {addsToName(item) ? <span className="desc">{item.description}</span> : null}
                      <span className="figure tabular">
                        {item.originalPrice && item.originalPrice > (item.price ?? 0) ? <s>{price(item.originalPrice)}</s> : null}
                        {price(item.price)}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </>
          )}
        </section>

        {recentChanges.length > 0 ? (
          <section className="sheet" aria-labelledby="cambios">
            <h2 id="cambios">Cambios de precio</h2>
            <p>Lo que cambió desde la lectura anterior de esta carta.</p>
            <ul className="enamel-list">
              {recentChanges.map((change) => (
                <li key={`${change.product.id}-${change.at}`}>
                  <span>{change.product.name}</span>
                  <span className={`figure tabular ${(change.changePct ?? 0) > 0 ? 'up' : 'down'}`}>{percent(change.changePct)}</span>
                  <span className="meta tabular">
                    {price(change.previousPrice)} → {price(change.price)} · {seen(change.at).replace('visto', 'cambió')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
