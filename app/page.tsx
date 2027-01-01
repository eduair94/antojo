import { ArrowRight } from 'lucide-react';
import { CollapsibleRow } from '@/components/layout/collapsible-row';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { DietIcon } from '@/components/dish/diet-tags';
import { DishRail } from '@/components/dish/dish-rail';
import { RareRail } from '@/components/dish/rare-rail';
import { OfferList } from '@/components/dish/offer-list';
import { HeroScene } from '@/components/home/hero-scene';
import { PictureTiles } from '@/components/layout/picture-tiles';
import { JsonLd } from '@/components/layout/json-ld';
import { Notice, SectionHeading } from '@/components/layout/page-header';
import { ViewToggle } from '@/components/layout/view-toggle';
import { SearchBox } from '@/components/search/search-box';
import { Button } from '@/components/ui/button';
import { cardDiscounts } from '@/lib/card-discounts-data';
import { overview } from '@/lib/catalog';
import { attempt, dishOffers } from '@/lib/data';
import { DIET_PAGE_SLUGS, dietPath } from '@/lib/diet-pages';
import { countPagesBy, curatedDishes, getDish, rareDishes } from '@/lib/dish';
import { count } from '@/lib/format';
import { keepLastGood } from '@/lib/keep-last-good';
import { rareBatch, seedAt } from '@/lib/rare-rail';
import { CATEGORY_IMAGES, CUISINE_IMAGES, illustration } from '@/lib/og/illustrations';
import { pageMetadata } from '@/lib/seo';
import { SITE, absolute } from '@/lib/site';
import { CATEGORIES, CUISINES, DIETS, NON_DISH_CATEGORIES } from '@/lib/taxonomy/schema';
import { AdSlot } from '@/components/ads/ad-slot';
import { SiteReviewsSection } from '@/components/reviews/site-reviews';
import { TopIndexCard } from '@/components/tops/top-index-card';
import { topBySlug } from '@/lib/tops';

export const revalidate = 1800;

export const metadata: Metadata = pageMetadata({ title: `${SITE.name}: ${SITE.tagline}`, description: SITE.description, path: '/', whole: true });

const FEATURED = 'milanesa-napolitana';
const POPULAR = ['milanesa-napolitana', 'chivito-al-pan', 'pizza-muzzarella', 'hamburguesa', 'empanadas', 'rolls-de-sushi', 'ravioles', 'asado'];
const CLASSICS = ['chivito-al-pan', 'pizza-muzzarella', 'hamburguesa', 'empanadas', 'milanesa-al-pan', 'ravioles', 'faina', 'chaja'];

const HERO_PILL =
  'inline-flex h-10 items-center gap-1.5 rounded-full border whitespace-nowrap border-primary-foreground/25 px-4 text-sm font-medium transition-colors hover:bg-primary-foreground/10 focus-visible:ring-3 focus-visible:ring-primary-foreground/50 focus-visible:outline-none';

const HOME_TOPS = ['hamburguesas', 'pizzas', 'chivitos'];

const MORE = [
  {
    href: '/barrios',
    image: 'barrios',
    title: 'Por barrio',
    text: 'Elegí un barrio de Montevideo o una ciudad y mirá qué cuesta cada plato ahí, con la distancia a cada lugar.',
    cta: 'Barrios y ciudades',
  },
  { href: '/subas', image: 'subas', title: 'Subas de precio', text: 'Cada vez que una carta cambia, lo anotamos. Mirá qué platos subieron y dónde.', cta: 'Ver las subas' },
  {
    href: '/negocios',
    image: 'negocios',
    title: 'Para negocios',
    text: 'Precio de mercado de cada plato por barrio, competencia alrededor de tu local y cambios de precio, también por API.',
    cta: 'Datos para tu negocio',
  },
];

export default async function Home() {
  const featured = getDish(FEATURED)!;
  const curated = curatedDishes();
  const classics = CLASSICS.map((slug) => curated.find((dish) => dish.slug === slug)).filter((dish) => dish !== undefined);
  const seed = seedAt(Date.now());
  const exotic = rareBatch(rareDishes(), seed);
  const categories = countPagesBy('category').filter(([slug]) => !NON_DISH_CATEGORIES.has(slug));
  const cuisines = countPagesBy('cuisine').filter(([slug]) => slug !== 'internacional');

  const [offers, totals] = await Promise.all([dishOffers(featured, { city: 'montevideo' }), attempt(() => overview())]);
  keepLastGood(offers);
  const hits = offers.ok ? offers.value.hits.slice(0, 6) : [];

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebSite',
              '@id': `${SITE.url}/#sitio`,
              name: SITE.name,
              alternateName: SITE.alternateNames,
              description: SITE.description,
              url: SITE.url,
              inLanguage: 'es-UY',
              publisher: { '@id': `${SITE.url}/#organizacion` },
              potentialAction: { '@type': 'SearchAction', target: `${absolute('/buscar')}?q={q}`, 'query-input': 'required name=q' },
            },
            {
              '@type': 'Organization',
              '@id': `${SITE.url}/#organizacion`,
              name: SITE.name,
              url: SITE.url,
              logo: { '@type': 'ImageObject', url: absolute('/icon.png'), width: 512, height: 512 },
              areaServed: { '@type': 'Country', name: 'Uruguay' },
              sameAs: [SITE.instagram, SITE.repo],
            },
          ],
        }}
      />

      <section
        aria-labelledby="pregunta"
        className="relative -mx-4 -mt-6 bg-primary px-4 pb-4 text-primary-foreground max-sm:first-screen max-sm:flex max-sm:flex-col sm:mx-0 sm:mt-0 sm:mb-10 sm:rounded-3xl sm:px-10 sm:pb-12 md:mb-12 md:py-14"
      >
        {/* On phones the picture takes the height the words leave. */}
        <HeroScene className="relative -mx-4 max-sm:min-h-28 max-sm:flex-1 sm:-mx-10 sm:h-72 sm:rounded-t-3xl md:absolute md:inset-y-0 md:right-0 md:left-[40%] md:mx-0 md:h-auto md:rounded-l-none md:rounded-r-3xl" />
        <div className="relative -mt-10 md:mt-0 md:max-w-[56%]">
          <h1 id="pregunta" className="text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl">
            ¿Qué tenés ganas de comer?
          </h1>
          <p className="mt-2 max-w-2xl text-primary-foreground/80 sm:mt-3 sm:text-lg">
            {totals.ok
              ? `Buscá un plato y mirá quién lo vende y a qué precio: ${count(totals.value.products)} productos de ${count(totals.value.vendorsWithMenu)} cartas de todo Uruguay.`
              : 'Buscá un plato y mirá quién lo vende y a qué precio, en las cartas de restaurantes de todo Uruguay.'}
          </p>
          <SearchBox size="lg" className="mt-4 sm:mt-6" />
          <div className="mt-4 sm:mt-5">
            <p className="mb-2 text-sm text-primary-foreground/70">Lo más buscado</p>
            <CollapsibleRow label="Lo más buscado">
              {POPULAR.map((slug) => curated.find((dish) => dish.slug === slug))
                .filter((dish) => dish !== undefined)
                .map((dish) => (
                  <li key={dish.slug}>
                    <Link href={`/plato/${dish.slug}`} className={HERO_PILL}>
                      {dish.name}
                    </Link>
                  </li>
                ))}
            </CollapsibleRow>
          </div>
          <div className="mt-3 sm:mt-4">
            <p className="mb-2 text-sm text-primary-foreground/70">Lugares con opciones</p>
            <ul aria-label="Lugares según la dieta" className="flex flex-wrap gap-2">
              {DIET_PAGE_SLUGS.map((diet) => (
                <li key={diet}>
                  <Link href={dietPath(diet)} className={HERO_PILL}>
                    <DietIcon diet={diet} className="hidden size-4 sm:block" />
                    {DIETS[diet]}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {exotic.dishes.length > 0 ? (
        <section aria-labelledby="exoticos" className="relative -mx-4 mb-8 bg-secondary px-4 py-8 sm:mx-0 sm:mb-12 sm:rounded-3xl sm:px-8">
          {/* It stands on the band's top edge, clear of the title and of "Ver todos"; on phones the band touches the panel above, and it stays inside. */}
          <Image
            src={illustration('exoticos')}
            alt=""
            width={256}
            height={198}
            className="pointer-events-none absolute top-1.5 right-3 w-20 sm:-top-12 sm:right-8 sm:w-28 lg:-top-14 lg:right-44 lg:w-40"
          />
          <SectionHeading
            id="exoticos"
            title="Exóticos y poco comunes"
            lede="Platos que casi nadie vende en Uruguay, encontrados leyendo miles de cartas."
            action={
              <Button variant="outline" asChild>
                <Link href="/exoticos">
                  Ver todos <ArrowRight />
                </Link>
              </Button>
            }
          />
          <RareRail first={exotic} seed={seed} label="Platos exóticos" />
        </section>
      ) : null}

      <section aria-labelledby="tops" className="mb-8 sm:mb-12">
        <SectionHeading
          id="tops"
          title="Los mejores, según la gente"
          lede="Contamos miles de opiniones publicadas en Internet y armamos una tier list por comida."
          action={
            <Button variant="outline" asChild>
              <Link href="/tops">
                Todos los tops <ArrowRight />
              </Link>
            </Button>
          }
        />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HOME_TOPS.flatMap((slug) => topBySlug(slug) ?? []).map((top, index) => (
            <li key={top.slug} className={index > 1 ? 'max-lg:hidden' : index > 0 ? 'max-sm:hidden' : undefined}>
              <TopIndexCard top={top} heading="h3" />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="destacado" className="mb-8 sm:mb-12">
        <SectionHeading
          id="destacado"
          title={`${featured.name} más barata en Montevideo`}
          lede="Del más barato al más caro. Elegí tu barrio en el buscador para ver distancias."
          action={
            <div className="flex flex-wrap items-center gap-2">
              {hits.length > 0 ? <ViewToggle context="home-featured" /> : null}
              <Button variant="outline" asChild>
                <Link href={`/plato/${featured.slug}`}>
                  Ver todos los lugares <ArrowRight />
                </Link>
              </Button>
            </div>
          }
        />
        {hits.length > 0 ? (
          <OfferList
            hits={hits}
            discounts={await cardDiscounts()}
            caption={`Los lugares más baratos para ${featured.name.toLowerCase()} en Montevideo`}
            context="home-featured"
            dish={{ name: featured.name, illustration: featured.illustration }}
          />
        ) : (
          <Notice report={!offers.ok}>{offers.ok ? 'Todavía no hay precios recientes para este plato.' : offers.error}</Notice>
        )}
      </section>

      <AdSlot kind="display" className="mt-0 mb-8 sm:mb-12" />

      <section aria-labelledby="clasicos" className="mb-8 sm:mb-12">
        <SectionHeading
          id="clasicos"
          title="Los clásicos"
          action={
            <Button variant="outline" asChild>
              <Link href="/platos">
                Todos los platos <ArrowRight />
              </Link>
            </Button>
          }
        />
        <DishRail dishes={classics} label="Platos clásicos" />
      </section>

      {categories.length > 0 ? (
        <section aria-labelledby="categorias" className="mb-8 sm:mb-12">
          <SectionHeading id="categorias" title="Por tipo de comida" />
          <PictureTiles
            label="Tipos de comida"
            unit="platos"
            items={categories.map(([slug, total]) => ({ href: `/categoria/${slug}`, label: CATEGORIES[slug], meta: count(total), image: CATEGORY_IMAGES[slug] }))}
          />
        </section>
      ) : null}

      {cuisines.length > 0 ? (
        <section aria-labelledby="cocinas" className="mb-8 sm:mb-12">
          <SectionHeading id="cocinas" title="Por cocina del mundo" />
          <PictureTiles
            label="Cocinas"
            unit="platos"
            items={cuisines.map(([slug, total]) => ({ href: `/cocina/${slug}`, label: CUISINES[slug], meta: count(total), image: CUISINE_IMAGES[slug] }))}
          />
        </section>
      ) : null}

      <section aria-label="Más formas de buscar" className="mb-4 grid gap-4 md:grid-cols-3">
        {MORE.map((item) => (
          <div key={item.href} className="group/more flex flex-col gap-3 rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between gap-3 md:flex-col-reverse md:items-start">
              <h2 className="text-xl font-bold">{item.title}</h2>
              <Image
                src={illustration(item.image)}
                alt=""
                width={240}
                height={186}
                className="h-20 w-auto transition-transform duration-300 group-hover/more:scale-105 group-hover/more:-rotate-2 md:h-28"
              />
            </div>
            <p className="text-muted-foreground">{item.text}</p>
            <Button variant="outline" className="mt-auto self-start" asChild>
              <Link href={item.href}>{item.cta}</Link>
            </Button>
          </div>
        ))}
      </section>

      <SiteReviewsSection className="mt-12" />
    </>
  );
}
