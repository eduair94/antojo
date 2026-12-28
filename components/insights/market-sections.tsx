import Link from 'next/link';
import type { ReactNode } from 'react';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import { Notice, SectionHeading, Stat } from '@/components/layout/page-header';
import type { Result } from '@/lib/data';
import { count, monthYear, percent, price, seen } from '@/lib/format';
import { heatLevel, type ChangeSummary, type MixRow } from '@/lib/insights';
import { BARRIO_REACH_KM, competitionLevel, MIN_BARRIO_PLACES, MIN_BARRIO_PRICES, type DatasetFacts, type PlacesMix, type StapleMarket, type TaxonomyFacts } from '@/lib/market';
import { directoryHref, EATING_KINDS } from '@/lib/places';
import { SITE } from '@/lib/site';
import { CATEGORIES, CUISINES, DRINK_TYPES, type CategorySlug, type CuisineSlug, type DrinkTypeSlug } from '@/lib/taxonomy/schema';
import { BarList } from './bar-list';
import { ChartFigure } from './chart-parts';
import { DivergingBars } from './diverging-bars';
import { HeatTable } from './heat-table';
import { RangeChart } from './range-chart';

/**
 * The sections of /analiticas. Each takes what lib/market.ts loaded and turns
 * it into charts; a failed catalog read shows its notice.
 */

/** Groups priced from fewer dish-place offers than this show no typical price. */
const MIN_OFFERS = 20;
const MIN_DRINK_OFFERS = 10;

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const decimal = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 1 });

/** Short column names for the staples, in STAPLE_SLUGS order. */
const SHORT_NAMES: Record<string, string> = {
  'milanesa-napolitana': 'Napolitana',
  'chivito-al-pan': 'Chivito',
  'pizza-muzzarella': 'Pizza',
  hamburguesa: 'Hamburguesa',
  empanadas: 'Empanada',
  'rolls-de-sushi': 'Sushi',
};

export const MARKET_SECTIONS = [
  ['base', 'Los datos'],
  ['clasicos', 'Clásicos'],
  ['barrios', 'Barrios'],
  ['competencia', 'Competencia'],
  ['tipos', 'Tipos de plato'],
  ['cocinas', 'Cocinas'],
  ['bebidas', 'Bebidas'],
  ['subas', 'Subas'],
  ['lugares', 'Lugares'],
  ['como-leer', 'Cómo leerlo'],
] as const;

type SectionId = (typeof MARKET_SECTIONS)[number][0];

function Section({ id, title, lede, action, children }: { id: SectionId; title: string; lede?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-14 scroll-mt-[calc(var(--header-h)+1rem)]">
      <SectionHeading id={id} title={title} lede={lede} action={action} />
      {children}
    </section>
  );
}

/** Jump links to every section, folded to one line on narrow screens. */
export function SectionLinks() {
  return (
    <CollapsibleRow as="nav" label="Secciones de la página">
      {MARKET_SECTIONS.map(([id, label]) => (
        <a
          key={id}
          href={`#${id}`}
          className="inline-flex h-10 shrink-0 items-center rounded-full border border-border bg-card px-4 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {label}
        </a>
      ))}
    </CollapsibleRow>
  );
}

/** "Montevideo" while it is the only city with menus, else a general phrase. */
export function menuScope(facts: DatasetFacts): string {
  const cities = facts.harvest.ok ? facts.harvest.value.coverage.cities.filter((city) => city.withMenu > 0) : [];
  return cities.length === 1 ? cities[0].name : 'las ciudades cuyas cartas ya leímos';
}

export function DatasetSection({ facts, taxonomy, scope }: { facts: DatasetFacts; taxonomy: TaxonomyFacts; scope: string }) {
  const totals = facts.totals.ok ? facts.totals.value : null;
  const harvest = facts.harvest.ok ? facts.harvest.value.coverage : null;
  return (
    <Section id="base" title="De dónde salen los números" lede={`Las cartas que los locales publican en PedidosYa, leídas una y otra vez. Por ahora tenemos cartas de ${scope}.`}>
      <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totals ? (
          <>
            <Stat label="Productos con precio" value={count(totals.products)} />
            <Stat label="Cartas leídas" value={count(totals.vendorsWithMenu)} />
            <Stat label="Cambios de precio" value={count(totals.priceChanges)} />
          </>
        ) : null}
        <Stat label="Platos distintos" value={count(taxonomy.dishes)} />
      </dl>
      {totals ? (
        <p className="mb-6 text-sm text-muted-foreground">
          Última carta leída: {seen(totals.lastMenuObservedAt).replace('visto ', '')}. Los números de esta página se recalculan varias veces por día.
        </p>
      ) : null}
      {!facts.totals.ok ? (
        <div className="mb-6">
          <Notice report>{facts.totals.error}</Notice>
        </div>
      ) : null}
      {harvest ? (
        <ChartFigure
          label="Locales leídos por ciudad"
          note={`Fuente: estado público de la API del catálogo. La app lista ${count(harvest.pages)} locales; leímos ${count(harvest.visited)} y ${count(harvest.withMenu)} tenían carta con precios. Una ciudad en 0 % todavía no entra en los precios.`}
        >
          <BarList
            label="Locales leídos por ciudad"
            track
            max={100}
            rows={[...harvest.cities]
              .sort((a, b) => b.pages - a.pages)
              .slice(0, 8)
              .map((city) => ({
                key: city.city,
                label: city.name,
                detail: `${count(city.visited)} de ${count(city.pages)} locales leídos`,
                value: share(city.visited, city.pages),
                display: `${share(city.visited, city.pages)} %`,
              }))}
          />
        </ChartFigure>
      ) : null}
    </Section>
  );
}

export function StaplesSection({ market, scope }: { market: Result<StapleMarket>; scope: string }) {
  return (
    <Section
      id="clasicos"
      title="Cuánto cuestan los clásicos"
      lede="Dónde cae el precio de cada plato. Si cobrás más que el borde derecho de la banda, estás en el cuarto más caro; si cobrás menos que el izquierdo, en el cuarto más barato."
    >
      {market.ok ? (
        <ChartFigure
          label="Precio de los platos clásicos"
          note={`Cartas de ${scope} leídas en los últimos 30 días. De cada local tomamos su opción más barata del plato (las empanadas, por unidad).${market.value.missing.length ? ` Sin datos ahora: ${market.value.missing.join(', ')}.` : ''}`}
        >
          <RangeChart
            label="Precio de los platos clásicos"
            format={price}
            rows={market.value.staples.flatMap(({ dish, spread }) =>
              spread
                ? [{ key: dish.slug, label: dish.byUnit ? `${dish.name} (c/u)` : dish.name, href: `/plato/${dish.slug}/montevideo`, detail: `${count(spread.n)} lugares`, spread }]
                : [],
            )}
          />
        </ChartFigure>
      ) : (
        <Notice report>{market.error}</Notice>
      )}
    </Section>
  );
}

const NOT_ENOUGH_BARRIOS = 'Todavía no hay barrios con datos suficientes.';

export function BarriosSection({ market }: { market: Result<StapleMarket> }) {
  const barrios = market.ok ? market.value.barrios : null;
  return (
    <Section
      id="barrios"
      title="Barrios más baratos y más caros"
      lede="Cuánto más o menos que la mediana de la ciudad cobran los locales de cada barrio por los mismos platos clásicos."
    >
      {barrios && barrios.indexes.length > 0 ? (
        <ChartFigure
          label="Precio de cada barrio frente a la mediana de la ciudad"
          note={`Cada precio se compara con la mediana de su plato en la ciudad y el barrio toma la mediana de esas comparaciones, así una pizzería no pesa menos que una parrilla. Cada local cuenta en el barrio cuyo centro le queda más cerca (hasta ${decimal.format(BARRIO_REACH_KM)} km). Solo barrios con al menos ${MIN_BARRIO_PRICES} precios de ${MIN_BARRIO_PLACES} locales: ${barrios.indexes.length} barrios, ${count(barrios.placed)} precios en total.`}
        >
          <DivergingBars
            label="Precio de cada barrio frente a la mediana de la ciudad"
            below="Más barato que la mediana"
            above="Más caro que la mediana"
            rows={barrios.indexes.map((row) => ({
              key: row.zone,
              label: row.name,
              href: `/barrio/${row.slug}`,
              detail: `${count(row.observations)} precios de ${count(row.places)} locales`,
              delta: row.index - 100,
              display: percent(row.index - 100),
              hint: `En ${row.name} el precio típico es ${row.index} si la mediana de la ciudad es 100.`,
            }))}
          />
        </ChartFigure>
      ) : (
        <Notice report={!market.ok}>{market.ok ? NOT_ENOUGH_BARRIOS : market.error}</Notice>
      )}
    </Section>
  );
}

export function CompetitionSection({ market }: { market: Result<StapleMarket> }) {
  const barrios = market.ok ? market.value.barrios : null;
  const staples = market.ok ? market.value.staples : [];
  return (
    <Section
      id="competencia"
      title="Cuánta competencia hay en cada barrio"
      lede="Cuántos locales venden cada plato en los barrios con más oferta. Un número bajo es poca competencia: puede ser una oportunidad o un plato que ahí se pide poco. Tocá un número para ver esos lugares."
    >
      {barrios && barrios.competition.length > 0 ? (
        <ChartFigure
          label="Locales que venden cada plato, por barrio"
          note="Cada local cuenta en el barrio cuyo centro le queda más cerca. El delivery cruza barrios, así que la competencia real de un local es algo mayor. No medimos cuánto se pide cada plato."
        >
          <HeatTable
            caption="Locales que venden cada plato clásico, por barrio"
            corner="Barrio"
            columns={staples.map(({ dish }) => ({ key: dish.slug, label: SHORT_NAMES[dish.slug] ?? dish.name }))}
            scale={['1 o 2 locales', '3 a 5', '6 a 9', '10 o más']}
            rows={barrios.competition.map((row) => ({
              key: row.slug,
              label: row.name,
              href: `/barrio/${row.slug}`,
              cells: row.counts.map((places, index) => {
                const dish = staples[index].dish;
                return {
                  value: places,
                  display: count(places),
                  level: competitionLevel(places),
                  href: `/plato/${dish.slug}/${row.slug}`,
                  hint: `${dish.name} en ${row.name}: ${count(places)} ${places === 1 ? 'local' : 'locales'}`,
                };
              }),
            }))}
          />
        </ChartFigure>
      ) : (
        <Notice report={!market.ok}>{market.ok ? NOT_ENOUGH_BARRIOS : market.error}</Notice>
      )}
    </Section>
  );
}

/** Rows priced from enough offers, most expensive first. */
function byTypicalPrice<K extends string>(rows: MixRow<K>[], minOffers: number): (MixRow<K> & { median: number })[] {
  return rows.filter((row): row is MixRow<K> & { median: number } => row.offers >= minOffers && row.median != null).sort((a, b) => b.median - a.median);
}

export function CategoriesSection({ rows, scope, withPage }: { rows: MixRow<CategorySlug>[]; scope: string; withPage: ReadonlySet<CategorySlug> }) {
  return (
    <Section
      id="tipos"
      title="Precio típico por tipo de plato"
      lede="Lo que cuesta, en el medio del mercado, un plato de cada tipo. Sirve para ubicar una carta nueva o comparar la tuya."
    >
      <ChartFigure
        label="Precio típico por tipo de plato"
        note={`Índice de platos de ${scope}. Precio típico: la mediana de los precios medianos de cada plato del tipo, donde cada plato pesa según cuántos locales lo venden. Una oferta es un plato en un local. Tipos con menos de ${MIN_OFFERS} ofertas no se muestran.`}
      >
        <BarList
          label="Precio típico por tipo de plato"
          rows={byTypicalPrice(rows, MIN_OFFERS).map((row) => ({
            key: row.key,
            label: CATEGORIES[row.key],
            href: withPage.has(row.key) ? `/categoria/${row.key}` : undefined,
            detail: `${count(row.dishes)} platos · ${count(row.offers)} ofertas`,
            value: row.median,
            display: price(row.median),
          }))}
        />
      </ChartFigure>
    </Section>
  );
}

export function CuisinesSection({ rows, taxonomy, withPage }: { rows: MixRow<CuisineSlug>[]; taxonomy: TaxonomyFacts; withPage: ReadonlySet<CuisineSlug> }) {
  return (
    <Section
      id="cocinas"
      title="Cuánta oferta tiene cada cocina"
      lede={`Platos de cada cocina en las cartas, de la más ofrecida a la menos. Abajo quedan los nichos: cocinas que casi nadie hace. De todos los platos, el ${share(taxonomy.singlePlace, taxonomy.dishes)} % lo vende un solo local.`}
    >
      <ChartFigure
        label="Ofertas por cocina"
        note={`Una oferta es un plato en un local: un local con tres pizzas cuenta tres veces. "Internacional" junta lo que no es de ninguna cocina en particular (papas fritas, ensaladas). La cocina de cada plato la decide una clasificación con IA, que puede equivocarse.`}
      >
        <BarList
          label="Ofertas por cocina"
          rows={rows.map((row) => ({
            key: row.key,
            label: CUISINES[row.key],
            href: withPage.has(row.key) ? `/cocina/${row.key}` : undefined,
            detail: `${count(row.dishes)} platos${row.offers >= MIN_OFFERS && row.median != null ? ` · precio típico ${price(row.median)}` : ''}`,
            value: row.offers,
            display: count(row.offers),
          }))}
        />
      </ChartFigure>
      <p className="mt-4 text-sm text-muted-foreground">
        Por rareza: {count(taxonomy.rarity[0])} platos clásicos, {count(taxonomy.rarity[1])} habituales, {count(taxonomy.rarity[2])} poco comunes y {count(taxonomy.rarity[3])}{' '}
        exóticos.{' '}
        <Link href="/exoticos" className="text-primary underline underline-offset-4">
          Ver los exóticos y poco comunes
        </Link>
        .
      </p>
    </Section>
  );
}

export function DrinksSection({ rows }: { rows: MixRow<DrinkTypeSlug>[] }) {
  return (
    <Section id="bebidas" title="Cuánto sale tomar algo" lede="Precio típico de cada tipo de bebida en las cartas.">
      <ChartFigure
        label="Precio típico por tipo de bebida"
        note={`Mezcla tamaños: una lata y un litro de la misma bebida cuentan igual, así que el precio es el de la presentación más común. Tipos con menos de ${MIN_DRINK_OFFERS} ofertas no se muestran.`}
      >
        <BarList
          label="Precio típico por tipo de bebida"
          rows={byTypicalPrice(rows, MIN_DRINK_OFFERS).map((row) => ({
            key: row.key,
            label: DRINK_TYPES[row.key],
            href: `/bebidas?bebida=${row.key}`,
            detail: `${count(row.dishes)} bebidas · ${count(row.offers)} ofertas`,
            value: row.median,
            display: price(row.median),
          }))}
        />
      </ChartFigure>
    </Section>
  );
}

/** "jul 2022", or "entre jul 2022 y mar 2023" when the readings span months. */
function period(from: string | null, to: string | null): string {
  const start = monthYear(from);
  const end = monthYear(to);
  return start === end ? start : `entre ${start} y ${end}`;
}

export function TrendSection({ trend }: { trend: Result<ChangeSummary<CategorySlug>> }) {
  const summary = trend.ok && trend.value.products > 0 ? trend.value : null;
  const rows = summary
    ? summary.groups.map((group) => ({
        key: group.key,
        label: CATEGORIES[group.key],
        detail: `${count(group.products)} productos de ${count(group.places)} locales`,
        value: group.median,
        delta: group.median,
        display: percent(group.median),
      }))
    : [];
  return (
    <Section
      id="subas"
      title="Cuánto subieron las cartas"
      lede="El precio de hoy de cada producto frente a la lectura anterior de la misma carta."
      action={
        <Link href="/subas" className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline underline-offset-4">
          Ver producto por producto
        </Link>
      }
    >
      {summary ? (
        <>
          <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Suba típica por local" value={percent(summary.placeMedian)} accent />
            <Stat label="Productos que subieron" value={`${Math.round(summary.upShare ?? 0)} %`} />
            <Stat label="Productos comparados" value={count(summary.products)} />
            <Stat label="Locales" value={count(summary.places)} />
          </dl>
          <p className="mb-6 max-w-2xl text-sm text-muted-foreground">
            Ojo: no es la suba de un mes. La lectura anterior de estos productos es de {period(summary.previousFrom, summary.previousTo)} y la nueva, de{' '}
            {period(summary.from, summary.to)}: es todo lo que cambió en ese tiempo. Son los locales cuyas cartas volvimos a leer hace poco, no toda la ciudad.
          </p>
          {rows.length > 0 ? (
            <ChartFigure
              label="Cambio de precio mediano por tipo de producto"
              note="Mediana del cambio de los productos de cada tipo. Solo tipos con al menos 10 productos de 3 locales. Quedan afuera los productos de menos de $150 y los saltos de más de 300 %, que casi siempre son otra porción con el mismo nombre."
            >
              {rows.every((row) => row.value >= 0) ? (
                <BarList label="Cambio de precio mediano por tipo de producto" rows={rows} />
              ) : (
                <DivergingBars label="Cambio de precio mediano por tipo de producto" below="Bajó" above="Subió" rows={rows} />
              )}
            </ChartFigure>
          ) : null}
        </>
      ) : (
        <Notice report={!trend.ok}>{trend.ok ? 'Todavía no hay cambios de precio comparables.' : trend.error}</Notice>
      )}
    </Section>
  );
}

export function PlacesSection({ places }: { places: Result<PlacesMix> }) {
  return (
    <Section
      id="lugares"
      title="Lugares para comer en todo el país"
      lede="Qué tipo de locales hay en cada ciudad, estén o no en apps de delivery. Para ver qué falta en una ciudad antes de abrir algo."
    >
      {places.ok ? (
        <div className="space-y-6">
          <ChartFigure
            label="Lugares para comer por tipo"
            note={`Fuente: Google Maps. ${count(places.value.facets.total)} lugares en Uruguay; ${count(places.value.facets.onPedidosYa)} los encontramos también en PedidosYa.`}
          >
            <BarList
              label="Lugares para comer por tipo"
              rows={EATING_KINDS.map((info) => ({ info, total: places.value.facets.kinds.find((kind) => kind.kind === info.kind)?.places ?? 0 }))
                .filter((row) => row.total > 0)
                .sort((a, b) => b.total - a.total)
                .map(({ info, total }) => ({
                  key: info.kind,
                  label: info.label,
                  href: directoryHref({ kind: info }),
                  detail: `${share(total, places.value.facets.total)} % del total`,
                  value: total,
                  display: count(total),
                }))}
            />
          </ChartFigure>
          <ChartFigure label="Tipos de lugar en las ciudades con más locales" note="El tono marca qué parte de los lugares de la ciudad es de ese tipo. Fuente: Google Maps.">
            <HeatTable
              caption="Lugares para comer por tipo en las ciudades con más locales"
              corner="Ciudad"
              columns={EATING_KINDS.map((info) => ({ key: info.kind, label: info.label }))}
              scale={['Menos del 10 %', '10 a 19 %', '20 a 29 %', '30 % o más']}
              rows={places.value.byCity.map((city) => ({
                key: city.city,
                label: city.name,
                href: `/restaurantes/${city.city}`,
                cells: EATING_KINDS.map((info) => {
                  const total = city.kinds[info.kind] ?? 0;
                  return {
                    value: total,
                    display: count(total),
                    level: heatLevel(share(total, city.places), [10, 20, 30]),
                    href: directoryHref({ city: city.city, kind: info }),
                    hint: `${info.label} en ${city.name}: ${count(total)}, el ${share(total, city.places)} % de sus ${count(city.places)} lugares`,
                  };
                }),
              }))}
            />
          </ChartFigure>
        </div>
      ) : (
        <Notice report>{places.error}</Notice>
      )}
    </Section>
  );
}

export function ReadingNotes() {
  return (
    <section aria-labelledby="como-leer" className="mb-4 scroll-mt-[calc(var(--header-h)+1rem)] rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 id="como-leer" className="mb-3 text-2xl font-bold tracking-tight">
        Cómo leer estos datos
      </h2>
      <ul className="max-w-3xl list-disc space-y-2 pl-5 text-muted-foreground">
        <li>Son precios de delivery: muchos locales cobran algo más en la app que en el salón.</li>
        <li>La mediana es el precio del medio: la mitad cobra menos y la otra mitad, más. No la mueven unos pocos precios rarísimos, como pasa con el promedio.</li>
        <li>Cada gráfico dice de cuántos datos sale. Con pocos locales, un número puede cambiar bastante de una semana a otra.</li>
        <li>Qué es cada plato, su cocina y su rareza lo decide una clasificación con IA a partir del nombre en la carta. Puede equivocarse con nombres raros o de fantasía.</li>
        <li>Los cambios de precio comparan con la lectura anterior de la misma carta, que en muchos casos es de varios años antes.</li>
        <li>
          ¿Querés los datos crudos para tu propio análisis? Mirá la{' '}
          <Link href="/negocios" className="text-primary underline underline-offset-4">
            página para negocios
          </Link>{' '}
          o la{' '}
          <a href={SITE.apiDocs} className="text-primary underline underline-offset-4">
            documentación de la API
          </a>
          .
        </li>
      </ul>
    </section>
  );
}
