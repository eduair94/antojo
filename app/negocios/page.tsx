import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { overview } from '@/lib/catalog';
import { attempt, dishSummary } from '@/lib/data';
import { getDish } from '@/lib/dish';
import { count, price, seen } from '@/lib/format';
import { STAPLE_SLUGS } from '@/lib/market';
import { SITE } from '@/lib/site';
import { pageMetadata } from '@/lib/seo';

export const revalidate = 1800;

export const metadata: Metadata = pageMetadata({
  title: 'Precios de la competencia para restaurantes',
  description: 'Precio de mercado de cada plato por barrio, la competencia alrededor de tu local y los cambios de precio en las cartas de Uruguay. También por API.',
  path: '/negocios',
});

const MONTEVIDEO = { city: 'montevideo' };

export default async function BusinessPage() {
  const dishes = STAPLE_SLUGS.map((slug) => getDish(slug)!);
  const [totals, summaries] = await Promise.all([attempt(() => overview()), Promise.all(dishes.map((dish) => dishSummary(dish, MONTEVIDEO)))]);

  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Para negocios', href: '/negocios' },
        ]}
      />
      <PageHeader
        title="¿A cuánto lo vende tu competencia?"
        lede={`Antes de cambiar un precio, mirá cuánto cobran los demás por el mismo plato en tu barrio.${
          totals.ok
            ? ` Hoy tenemos ${count(totals.value.products)} productos con precio de ${count(totals.value.vendorsWithMenu)} cartas, y ${count(totals.value.priceChanges)} cambios de precio anotados. Última carta leída: ${seen(totals.value.lastMenuObservedAt).replace('visto ', '')}.`
            : ''
        }`}
      />

      <section aria-labelledby="mercado" className="mb-12">
        <SectionHeading
          id="mercado"
          title="Precio de mercado en Montevideo"
          lede="La mediana es el precio del medio: la mitad de los lugares cobra menos y la otra mitad, más."
          action={
            <Link href="/analiticas" className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline underline-offset-4">
              Barrios, competencia y subas
            </Link>
          }
        />
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {dishes.map((dish, index) => {
            const summary = summaries[index];
            return (
              <li key={dish.slug}>
                <Link
                  href={`/plato/${dish.slug}/montevideo`}
                  className="flex h-full flex-col gap-1 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="font-bold">{dish.name}</span>
                  <span className="tabular text-2xl font-bold text-primary">{price(summary?.median)}</span>
                  <span className="tabular text-sm text-muted-foreground">
                    {summary && summary.vendors > 0 ? `${count(summary.vendors)} lugares · de ${price(summary.min)} a ${price(summary.max)}` : 'Sin precios recientes'}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="usos" className="mb-12">
        <SectionHeading id="usos" title="Qué podés mirar" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="mb-1 font-bold">Tu plato en tu barrio</h3>
            <p className="text-muted-foreground">
              Cada plato tiene una página por barrio de Montevideo y por ciudad, con los lugares a menos de 2 km ordenados por precio. Empezá por{' '}
              <Link href="/barrios" className="text-primary underline underline-offset-4">
                tu barrio
              </Link>
              .
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="mb-1 font-bold">Cómo se mueven los precios</h3>
            <p className="text-muted-foreground">
              Volvemos a leer las cartas seguido y anotamos cada cambio. En{' '}
              <Link href="/subas" className="text-primary underline underline-offset-4">
                subas y bajas
              </Link>{' '}
              ves quién subió qué y cuánto.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="mb-1 font-bold">La carta de cada local</h3>
            <p className="text-muted-foreground">Cada local tiene su página con la carta completa, sus fotos, sus precios y sus cambios de precio.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="mb-1 font-bold">El mercado en números</h3>
            <p className="text-muted-foreground">
              Qué barrios cobran más, cuánta competencia tiene cada plato en cada barrio y el precio típico de cada tipo de comida, en{' '}
              <Link href="/analiticas" className="text-primary underline underline-offset-4">
                datos y tendencias
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="api" className="mb-4 rounded-2xl bg-primary p-6 text-primary-foreground sm:p-8">
        <h2 id="api" className="text-2xl font-bold">
          Los mismos datos, por API
        </h2>
        <p className="mt-2 max-w-2xl text-primary-foreground/85">
          Búsqueda de productos con filtros por ubicación, precio, unidades y descuento, estadísticas por ciudad o por local, cartas completas y cambios de precio, en JSON. Sin
          clave para empezar, y también como servidor MCP para Claude, ChatGPT o Cursor.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="secondary" asChild>
            <Link href="/desarrolladores">API, MCP y skill para IA</Link>
          </Button>
          <Button
            variant="outline"
            className="border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
            asChild
          >
            <a href={SITE.apiDocs}>Documentación de la API</a>
          </Button>
        </div>
      </section>
    </>
  );
}
