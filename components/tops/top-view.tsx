import { ListChecks } from 'lucide-react';
import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChipList } from '@/components/layout/chip-list';
import { JsonLd } from '@/components/layout/json-ld';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { CoeliacAdvice } from '@/components/diet/coeliac-advice';
import { TopProgress } from '@/components/my-tops/top-progress';
import { Dedication } from '@/components/tops/dedication';
import { SourceList } from '@/components/tops/source-list';
import { TierBoard } from '@/components/tops/tier-board';
import { TopCard } from '@/components/tops/top-card';
import { TopMethod } from '@/components/tops/top-method';
import { TopReachBar } from '@/components/tops/top-reach';
import { PairSwitch, ViewSwitch } from '@/components/tops/view-switch';
import { attempt } from '@/lib/data';
import { getDish, getDrink } from '@/lib/dish';
import { dishPath } from '@/lib/dish-path';
import { count, shortDate } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { absolute } from '@/lib/site';
import { allTops, topBySlug, topPath, topsUpdated, type Top } from '@/lib/tops';
import { dietOfFood } from '@/lib/tops/carta';
import { brandLines, dishLines, foodLines } from '@/lib/tops/live';
import { CARTA_TIERS, type BroadList, type TopList, type TopView as View } from '@/lib/tops/schema';
import { broadText, cartaText, dishesText, listText } from '@/lib/tops/text';
import { describe, fitTitle, pageMetadata } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { triedEntryId, type NewTried } from '@/lib/tried';

/** Cards that read the place's menu: the rest link to it. Every one is up to four requests to the catalog. */
const WITH_MENU = 30;

/** What a brand's products are called on a menu, to search for them. */
const BRAND_WORD: Record<string, string> = { alfajor: 'alfajor', helado: 'helado', pancho: 'pancho', choripan: 'chorizo' };

/** The list a view shows, and how it is told in words. Null: the food has no such view. */
function ranking(top: Top, view: View): { entries: TopList['entries']; broad: BroadList | null; title: string; counted: string } | null {
  const { list } = top;
  if (view === 'gente' && list.carta && top.carta)
    return {
      entries: list.entries,
      broad: null,
      title: `${top.title} de Uruguay`,
      counted: top.carta.ranks ? dishesText(list.carta, list.entries.length) : cartaText(list.carta, top.carta.one, list.opinions),
    };
  if (view === 'gente') return { entries: list.entries, broad: null, title: `${top.title} de Uruguay según la gente`, counted: listText(list) };
  if (!list.broad) return null;
  return { entries: list.broad.entries, broad: list.broad, title: `${top.title} de Uruguay según todas las fuentes`, counted: broadText(list.broad, list.opinions) };
}

export function topMetadata(top: Top | undefined, view: View): Metadata {
  const shown = top && ranking(top, view);
  if (!top || !shown) return {};
  const { list } = top;
  const first = shown.entries.slice(0, 3).map(({ name }) => name);
  const uruguay = `${top.title} de Uruguay`;
  return pageMetadata({
    title: list.carta
      ? fitTitle(shown.title, top.title)
      : view === 'gente'
        ? fitTitle(`${uruguay} según la gente`, uruguay, top.title)
        : fitTitle(shown.title, `${uruguay}: todas las fuentes`, `${top.title}: todas las fuentes`),
    description: describe(`${first.join(', ')} y más: ${shown.counted}.`, 'En una tier list, con precios de su carta.'),
    path: topPath(top, { view }),
  });
}

/** The page of a ranking, in either of its views (app/tops/[comida]). */
export async function TopView({ top, view }: { top: Top; view: View }) {
  const shown = ranking(top, view);
  if (!shown) return null;
  const { list } = top;
  const { entries } = shown;
  const diet = dietOfFood(top.food);
  const pair = top.carta?.pair ? topBySlug(top.carta.pair) : undefined;
  const switches = list.broad !== undefined || pair !== undefined;
  const ofDishes = top.carta?.ranks === 'platos';
  const dishes = [...(top.dish ? [top.dish] : []), ...(top.carta?.dishes ?? [])].flatMap((slug) => getDish(slug) ?? getDrink(slug) ?? []);
  // A brand has no page here: its products are found by searching for it.
  const brandQuery = (name: string) => (BRAND_WORD[top.food] ? `${BRAND_WORD[top.food]} ${name}` : name);
  const reads = await Promise.all(
    entries
      .slice(0, WITH_MENU)
      .map((entry) =>
        attempt(() => (entry.kind === 'marca' ? brandLines(entry.name, brandQuery(entry.name)) : entry.kind === 'plato' ? dishLines(entry, top) : foodLines(entry, top))),
      ),
  );
  keepLastGood(...reads);
  const lines = reads.map((read) => (read.ok ? read.value : []));
  const checklist = entries.map((entry): NewTried => ({
    id: triedEntryId(top.slug, entry.slug),
    name: entry.name,
    ...(entry.href ? { href: entry.href } : {}),
    detail: entry.kind === 'marca' ? 'Marca envasada' : entry.dish ? `En ${count(entry.dish.places)} lugares` : entry.cities.slice(0, 2).join(', '),
    ...(entry.logo ? { image: entry.logo } : {}),
  }));

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Tops', href: '/tops' },
          { name: top.name, href: topPath(top) },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: shown.title,
          itemListOrder: 'https://schema.org/ItemListOrderDescending',
          numberOfItems: entries.length,
          itemListElement: entries.map((entry, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: entry.name,
            url: absolute(entry.href ?? topPath(top, { view, entry })),
          })),
        }}
      />
      <PageHeader
        title={`${top.title} de Uruguay`}
        lede={list.carta ? `Comparamos ${shown.counted}.` : `${view === 'gente' ? 'Según la gente' : 'Según todas las fuentes'}: ${shown.counted}.`}
      >
        {/* From lg, what there is to choose on the left and the rest beside it. */}
        <div className={cn('space-y-3', switches && 'lg:flex lg:items-start lg:justify-between lg:gap-8 lg:space-y-0')}>
          {switches ? (
            <div className="space-y-3 lg:flex-1">
              {list.broad ? <ViewSwitch top={top} view={view} /> : null}
              {pair ? <PairSwitch top={top} pair={pair} /> : null}
              {diet === 'sin-tacc' ? <CoeliacAdvice /> : null}
            </div>
          ) : null}
          <div className={cn('space-y-3', switches && 'lg:space-y-1 lg:text-right')}>
            <p className="text-sm text-muted-foreground">
              {list.carta ? 'Comparados' : 'Contadas'} el {shortDate(`${topsUpdated()}T12:00:00Z`)}.{' '}
              {ofDishes ? 'Tocá un plato para ver dónde lo venden y a cuánto.' : 'Tocá un local para ver qué dicen y qué pedir.'}
            </p>
            {/* The checklist is under the board, which on a phone is several screens long. */}
            <a href="#probaste" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary underline underline-offset-4 hover:decoration-2">
              <ListChecks className="size-4" aria-hidden="true" />
              Marcá los que probaste y armá tu top
            </a>
          </div>
        </div>
      </PageHeader>

      <section aria-label="Tier list" className="mb-12">
        <TopReachBar places={entries.flatMap(({ points }) => (points.length > 0 ? [points] : []))} />
        <TierBoard entries={entries} label={`Tier list: ${top.name.toLowerCase()}`} names={list.carta ? CARTA_TIERS : undefined} top={top.slug} />
        <TopProgress food={top.name} entries={checklist} />
      </section>

      <section aria-labelledby="detalle" className="mb-12">
        <SectionHeading
          id="detalle"
          title="Puesto por puesto"
          lede={ofDishes ? 'En qué cartas está, y su precio de hoy en algunas.' : 'Qué dicen de cada uno, y lo que vende hoy con su precio.'}
        />
        <ol className="grid gap-3">
          {entries.map((entry, index) => (
            <TopCard
              key={entry.slug}
              entry={entry}
              position={index + 1}
              lines={lines[index] ?? []}
              fromMenus={list.carta !== undefined}
              byDiet={diet !== undefined}
              tried={checklist[index]}
              buyHref={entry.kind === 'marca' && lines[index]?.length > 0 ? `/buscar?q=${encodeURIComponent(brandQuery(entry.name))}` : null}
            />
          ))}
        </ol>
      </section>

      {dishes.length > 0 ? (
        <section aria-labelledby="precios" className="mb-12">
          <SectionHeading
            id="precios"
            title={dishes.length === 1 ? `${dishes[0].name}, por precio` : 'Por precio'}
            lede="La misma comida en todas las cartas del país, de la más barata a la más cara."
          />
          <ChipList items={dishes.map((dish) => ({ href: dishPath(dish), label: `${dish.drinkType ? 'Dónde tomar' : 'Dónde comer'} ${dish.name.toLowerCase()}` }))} />
        </section>
      ) : null}

      <div className={cn(list.links.length > 0 && 'lg:grid lg:grid-cols-2 lg:gap-x-12')}>
        <TopMethod wide={list.links.length === 0} view={ofDishes ? 'platos' : diet ? 'dieta' : list.carta ? 'carta' : view} brands={entries.some(({ kind }) => kind === 'marca')} />

        {list.links.length > 0 ? (
          <section aria-labelledby="fuentes" className="mb-12">
            <SectionHeading id="fuentes" title="De dónde salen" lede={`Las conversaciones, los videos y las notas con más opiniones, de las ${list.threads} fuentes que leímos.`} />
            <SourceList links={list.links} />
          </section>
        ) : null}
      </div>

      <section aria-labelledby="otros" className={top.dedicated ? 'mb-12' : 'mb-4'}>
        <SectionHeading id="otros" title="Otros tops" />
        <ChipList
          items={allTops()
            .filter(({ slug }) => slug !== top.slug)
            // Keeps the view, where the other food has it.
            .map((other) => ({ href: topPath(other, { view: other.list.broad ? view : 'gente' }), label: other.name }))}
        />
      </section>

      {top.dedicated ? <Dedication to={top.dedicated} /> : null}
    </>
  );
}
