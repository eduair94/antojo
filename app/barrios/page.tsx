import type { Metadata } from 'next';
import Link from 'next/link';
import { Board } from '@/components/Board';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { cities } from '@/lib/catalog';
import { attempt } from '@/lib/data';
import { cityName, count } from '@/lib/format';
import { allZones, montevideoBarrios, zoneSlug } from '@/lib/location';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Barrios y ciudades',
  description: 'Precios de cada plato por barrio de Montevideo y por ciudad de Uruguay, con los lugares más cerca.',
  alternates: { canonical: '/barrios' },
};

export default async function PlacesPage() {
  const [cityList, zoneList, barrios] = await Promise.all([attempt(() => cities()), allZones(), montevideoBarrios()]);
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
      <div className="page">
        <Board aria-labelledby="titulo">
          <h1 id="titulo" className="board-title">
            Barrios y ciudades
          </h1>
          <p className="board-intro">Elegí dónde estás y mirá cuánto cuesta cada plato ahí, con los lugares ordenados por precio y la distancia a cada uno.</p>

          <section className="board-section" aria-labelledby="montevideo">
            <h2 id="montevideo">Barrios de Montevideo</h2>
            <ul className="chip-list chip-list--ink">
              {barrios.map((zone) => (
                <li key={zone.id}>
                  <Link href={`/barrio/${zoneSlug(zone)}`}>{zone.name}</Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="board-section" aria-labelledby="ciudades">
            <h2 id="ciudades">Ciudades</h2>
            {!cityList.ok ? (
              <p className="notice">{cityList.error}</p>
            ) : (
              <ul className="enamel-list">
                {withMenus.map((city) => (
                  <li key={city.city}>
                    <Link href={`/ciudad/${city.city}`}>{cityName(city.city)}</Link>
                    <span className="figure tabular">{count(city.products)}</span>
                    <span className="meta tabular">
                      {count(city.vendorsWithMenu)} cartas leídas de {count(city.vendors)} locales · {count(city.products)} productos con precio
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Board>
      </div>
    </>
  );
}
