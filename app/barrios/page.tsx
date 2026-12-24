import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { cities } from '@/lib/catalog';
import { attempt } from '@/lib/data';
import { cityName, count } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { allZones, montevideoBarrios, zoneSlug } from '@/lib/location';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

export const metadata: Metadata = pageMetadata({
  title: 'Precios de la comida por barrio y ciudad',
  description: 'Cuánto cuestan la milanesa, el chivito, la pizza y más platos en cada barrio de Montevideo y en cada ciudad de Uruguay, con los lugares más cerca.',
  path: '/barrios',
});

export default async function PlacesPage() {
  const [cityList, zoneList, barrios] = await Promise.all([attempt(() => cities()), allZones(), montevideoBarrios()]);
  keepLastGood(cityList);
  const known = new Set(zoneList.filter((zone) => zone.kind === 'city').map((zone) => zone.city));
  const withMenus = cityList.ok ? cityList.value.items.filter((city) => city.vendorsWithMenu > 0 && known.has(city.city)).sort((a, b) => b.products - a.products) : [];

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Barrios y ciudades', href: '/barrios' },
        ]}
      />
      <PageHeader title="Barrios y ciudades" lede="Elegí dónde estás y mirá cuánto cuesta cada plato ahí, con los lugares ordenados por precio y la distancia a cada uno." />

      <section aria-labelledby="montevideo" className="mb-12">
        <SectionHeading id="montevideo" title="Barrios de Montevideo" />
        {barrios.length > 0 ? (
          <ChipList items={barrios.map((zone) => ({ href: `/barrio/${zoneSlug(zone)}`, label: zone.name }))} />
        ) : (
          <Notice report>No pudimos leer los barrios en este momento.</Notice>
        )}
      </section>

      <section aria-labelledby="ciudades" className="mb-12">
        <SectionHeading id="ciudades" title="Ciudades" lede="Ordenadas por cantidad de productos con precio." />
        {!cityList.ok ? (
          <Notice report>{cityList.error}</Notice>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {withMenus.map((city) => (
              <li key={city.city}>
                <Link
                  href={`/ciudad/${city.city}`}
                  className="flex h-full flex-col gap-1 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="text-lg font-bold">{cityName(city.city)}</span>
                  <span className="tabular text-sm text-muted-foreground">
                    {count(city.vendorsWithMenu)} cartas de {count(city.vendors)} locales · {count(city.products)} productos
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
