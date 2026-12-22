import type { Metadata } from 'next';
import {
  BarriosSection,
  CategoriesSection,
  CompetitionSection,
  CuisinesSection,
  DatasetSection,
  DrinksSection,
  menuScope,
  PlacesSection,
  ReadingNotes,
  SectionLinks,
  StaplesSection,
  TrendSection,
} from '@/components/insights/market-sections';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { PageHeader } from '@/components/layout/page-header';
import { countPagesBy } from '@/lib/dish';
import { keepLastGood } from '@/lib/keep-last-good';
import { datasetFacts, menuMixes, placesMix, priceTrend, stapleMarket, taxonomyFacts } from '@/lib/market';
import { absolute, SITE } from '@/lib/site';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Datos de precios de la comida: barrios, platos, competencia y subas',
  description:
    'Precio típico de cada tipo de plato, cocina y bebida, barrios más caros y más baratos, dónde hay poca competencia y cuánto subieron las cartas. Con el tamaño de cada muestra.',
  alternates: { canonical: '/analiticas' },
};

export default async function AnalyticsPage() {
  const [facts, staples, trend, places] = await Promise.all([datasetFacts(), stapleMarket(), priceTrend(), placesMix()]);
  keepLastGood(facts.totals, staples, trend, places);
  const taxonomy = taxonomyFacts();
  const mix = menuMixes();
  const scope = menuScope(facts);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          name: 'Precios de la comida en las cartas de restaurantes de Uruguay',
          description:
            'Agregados de precios de platos y bebidas en las cartas de restaurantes de Uruguay (PedidosYa y las propias de cada local): precio típico por tipo de plato, cocina y bebida, índice de precios por barrio, competencia por barrio, cambios de precio y lugares para comer por ciudad.',
          url: absolute('/analiticas'),
          isAccessibleForFree: true,
          creator: { '@type': 'Organization', name: SITE.name, url: SITE.url },
          spatialCoverage: { '@type': 'Place', name: 'Uruguay' },
          ...(facts.totals.ok && facts.totals.value.lastMenuObservedAt ? { dateModified: facts.totals.value.lastMenuObservedAt } : {}),
          variableMeasured: ['Precio mediano', 'Cantidad de lugares', 'Cambio de precio (%)', 'Índice de precios por barrio'],
        }}
      />
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Datos y tendencias', href: '/analiticas' },
        ]}
      />
      <PageHeader
        title="La comida en números"
        lede="Precio típico de cada tipo de plato, los barrios más caros y más baratos, dónde hay poca competencia y cuánto subieron las cartas. Sirve para poner bien los precios de un local y para saber dónde rinde más la plata. Cada número dice de cuántos datos sale."
      >
        <SectionLinks />
      </PageHeader>

      <DatasetSection facts={facts} taxonomy={taxonomy} scope={scope} />
      <StaplesSection market={staples} scope={scope} />
      <BarriosSection market={staples} />
      <CompetitionSection market={staples} />
      <CategoriesSection rows={mix.categories} scope={scope} withPage={new Set(countPagesBy('category').map(([slug]) => slug))} />
      <CuisinesSection rows={mix.cuisines} taxonomy={taxonomy} withPage={new Set(countPagesBy('cuisine').map(([slug]) => slug))} />
      <DrinksSection rows={mix.drinks} />
      <TrendSection trend={trend} />
      <PlacesSection places={places} />
      <ReadingNotes />
    </>
  );
}
