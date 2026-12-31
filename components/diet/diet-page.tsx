import { MapPinned, Trophy, Utensils } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { ItemListLd } from '@/components/layout/item-list-ld';
import { Notice, PageHeader, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { APTO_LABEL, DIET_PAGES, DIET_PAGE_SLUGS, MIN_DIET_PLACES, dietPairs, dietPath, dishDietWords } from '@/lib/diet-pages';
import { dietCities, middlePoint } from '@/lib/diet-places';
import { dietPlaceLists } from '@/lib/diet-reads';
import { cityName, count } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { montevideoBarrios, zoneSlug } from '@/lib/location';
import { mapHref, parseMapState } from '@/lib/map';
import { parseSearch, searchHref } from '@/lib/search';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { DIETS, type DietSlug } from '@/lib/taxonomy/schema';
import { topOfDiet, topPath } from '@/lib/tops';
import { CoeliacAdvice } from './coeliac-advice';
import { DietExplorer } from './diet-explorer';

export interface DietParams {
  params: Promise<{ ciudad?: string[] }>;
}

/** The places of a diet in the whole country or in one city; undefined for an address that is neither, `ok: false` when the catalog fails. */
async function load(diet: DietSlug, params: DietParams['params']) {
  const [city, ...rest] = (await params).ciudad ?? [];
  if (rest.length > 0) return undefined;
  const lists = await dietPlaceLists();
  if (!lists.ok) return { ok: false as const, city, lists };
  const all = lists.value[diet];
  const places = city ? all.filter((place) => place.city === city) : all;
  return places.length > 0 || !city ? { ok: true as const, city, lists, all, places } : undefined;
}

export async function dietMetadata(diet: DietSlug, params: DietParams['params']): Promise<Metadata> {
  const found = await load(diet, params);
  if (!found) return {};
  const { places: heading, options } = DIET_PAGES[diet];
  const where = found.city ? cityName(found.city) : 'Uruguay';
  const title = fitTitle(`${heading} en ${where}: platos y precios`, `${heading} en ${where}`);
  const path = dietPath(diet, found.city);
  if (!found.ok) return pageMetadata({ title, description: `Lugares para comer en ${where} con ${options} en su carta, con ejemplos y precios.`, path });
  const { places } = found;
  const dedicated = places.filter((place) => place.dedicated).length;
  return pageMetadata({
    title,
    description: describe(
      `${count(places.length)} ${places.length === 1 ? 'lugar' : 'lugares'} para comer en ${where} con ${options} en su carta, con ejemplos y precios.`,
      dedicated > 1 && `${count(dedicated)} son especializados.`,
      'Filtrá por zona, tipo de lugar y delivery.',
    ),
    path,
    index: !found.city || places.length >= MIN_DIET_PLACES,
  });
}

/** /sin-gluten, /vegetariano and /vegano, for the country or one city. */
export async function DietPage({ diet, params }: { diet: DietSlug } & DietParams) {
  const found = await load(diet, params);
  if (!found) notFound();
  keepLastGood(found.lists);
  const { city } = found;
  const ranking = topOfDiet(diet);
  const page = DIET_PAGES[diet];
  const where = city ? cityName(city) : 'Uruguay';
  const title = city ? `${page.title} en ${where}` : page.title;
  const places = found.ok ? found.places : [];
  const dedicated = places.filter((place) => place.dedicated).length;
  const middle = city ? middlePoint(places) : null;
  const cities = found.ok ? dietCities(found.all) : [];
  const barrios = await montevideoBarrios();
  // Only the names the list uses: they travel to the browser with it.
  const used = new Set(places.flatMap((place) => place.zones));
  const zones = Object.fromEntries(barrios.map((zone) => [zoneSlug(zone), zone.name] as const).filter(([slug]) => used.has(slug)));

  return (
    <>
      <Breadcrumbs items={[{ name: 'Inicio', href: '/' }, { name: DIETS[diet], href: dietPath(diet) }, ...(city ? [{ name: where, href: dietPath(diet, city) }] : [])]} />
      <ItemListLd name={`${page.places} en ${where}`} path={dietPath(diet, city)} items={places.map(({ name, path }) => ({ name, path }))} />
      <PageHeader
        className="mb-5"
        title={title}
        lede={
          found.ok
            ? `${count(places.length)} ${places.length === 1 ? 'lugar' : 'lugares'} con ${page.options} en su carta${dedicated > 0 ? `, primero ${dedicated === 1 ? 'el especializado' : `los ${count(dedicated)} especializados`}` : ''}.`
            : `Lugares con ${page.options} en su carta.`
        }
      >
        {diet === 'sin-tacc' ? <CoeliacAdvice /> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={searchHref(parseSearch({ dieta: diet, ...(city ? { zona: city } : {}) }))}>
              <Utensils aria-hidden="true" /> Platos {page.dishes}
            </Link>
          </Button>
          {diet === 'sin-tacc' ? (
            <Button variant="outline" asChild>
              <Link href={searchHref(parseSearch({ dieta: diet, apto: '1', ...(city ? { zona: city } : {}) }))}>
                <Utensils aria-hidden="true" /> Platos aptos para celíacos
              </Link>
            </Button>
          ) : null}
          {dietPairs(diet).map((pair) => (
            <Button key={pair.join()} variant="outline" asChild>
              <Link href={searchHref(parseSearch({ dieta: pair.join(','), ...(city ? { zona: city } : {}) }))}>
                <Utensils aria-hidden="true" /> Platos {dishDietWords(pair)}
              </Link>
            </Button>
          ))}
          <Button variant="outline" asChild>
            <Link href={mapHref({ ...parseMapState({ dieta: diet }), ...(middle ? { ...middle, located: true } : {}) })}>
              <MapPinned aria-hidden="true" /> Ver en el mapa
            </Link>
          </Button>
          {ranking ? (
            <Button variant="outline" asChild>
              <Link href={topPath(ranking)}>
                <Trophy aria-hidden="true" /> Los mejores del país
              </Link>
            </Button>
          ) : null}
          {DIET_PAGE_SLUGS.filter((other) => other !== diet).map((other) => (
            <Button key={other} variant="ghost" asChild>
              <Link href={dietPath(other)}>{DIETS[other]}</Link>
            </Button>
          ))}
        </div>
      </PageHeader>

      {found.ok ? <DietExplorer diet={diet} places={places} zones={zones} /> : <Notice report>No pudimos leer las cartas en este momento. Probá de nuevo en un rato.</Notice>}

      {cities.length > 1 ? (
        <section aria-labelledby="ciudades" className="mt-12">
          <SectionHeading id="ciudades" title={`${page.places} por ciudad`} />
          <ChipList
            label="Ciudades"
            items={[
              ...(city ? [{ href: dietPath(diet), label: 'Todo Uruguay', meta: count(found.ok ? found.all.length : 0) }] : []),
              ...cities
                .filter((row) => row.city !== city)
                .map((row) => ({ href: dietPath(diet, row.city), label: cityName(row.city), meta: count(row.places), thin: row.places < MIN_DIET_PLACES })),
            ]}
          />
        </section>
      ) : null}

      <section aria-labelledby="como" className="mt-12">
        <SectionHeading id="como" title="De dónde sale esta lista" />
        <ul className="grid list-disc gap-x-12 gap-y-2 text-sm text-muted-foreground *:ml-5 lg:grid-cols-2">
          <li>
            Un lugar aparece porque su carta lo escribe: en el nombre del plato, en su descripción o en la sección donde está. Nunca lo deducimos de los ingredientes. Puede haber
            lugares con opciones que su carta no aclara.
          </li>
          <li>
            «Especializado» es el lugar que Google Maps pone en esa categoría, el que lo dice en su nombre o el que lo escribe en casi toda su carta. De algunos no tenemos la
            carta: conviene llamar.
          </li>
          {diet === 'sin-tacc' ? (
            <li>
              Que un plato no lleve gluten no quiere decir que sea apto para celíacos: puede tocar harina en la cocina. Si la carta avisa de trazas, el lugar figura con ese aviso.
              «{APTO_LABEL}» deja solo los que lo escriben en su carta y no avisan de nada. Si la carta no dice nada, preguntalo.
            </li>
          ) : null}
          <li>Los precios son los de cada carta, sin envío. El tipo de lugar y el puntaje son de Google Maps.</li>
        </ul>
      </section>
    </>
  );
}
