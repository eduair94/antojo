import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { JsonLd } from '@/components/layout/json-ld';
import { PageHeader, SectionHeading, Stat } from '@/components/layout/page-header';
import { ALL_CARD_DISCOUNTS } from '@/lib/card-discounts';
import { overview, placeFacets } from '@/lib/catalog';
import { attempt } from '@/lib/data';
import { count, shortDate } from '@/lib/format';
import { pageMetadata } from '@/lib/seo';
import { FAMILY, SITE, absolute } from '@/lib/site';

export const revalidate = 1800;

export const metadata: Metadata = pageMetadata({
  title: 'Quiénes somos',
  description: `${SITE.name} lo hace ${SITE.owner}. De dónde salen los precios, cómo se ordenan, qué hace la IA, cómo se corrige un error y cómo se paga el sitio.`,
  path: '/acerca',
});

const LINK = 'font-medium text-primary underline underline-offset-4 hover:text-primary/80';
const PANEL = 'space-y-3 rounded-2xl border border-border bg-card p-5 sm:p-6';

export default async function AboutPage() {
  const [totals, places] = await Promise.all([attempt(() => overview()), attempt(() => placeFacets())]);
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Quiénes somos', href: '/acerca' },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          url: absolute('/acerca'),
          mainEntity: {
            '@type': 'Organization',
            name: SITE.name,
            url: absolute('/'),
            email: SITE.email,
            founder: { '@type': 'Person', name: SITE.owner },
            sameAs: [SITE.instagram, SITE.repo],
          },
        }}
      />
      <PageHeader
        title="Quiénes somos"
        lede={`${SITE.name} responde una pregunta: dónde venden un plato en Uruguay y a qué precio. Lo hace ${SITE.owner}, con código abierto. Ningún local paga por aparecer.`}
      />

      {totals.ok && places.ok ? (
        <dl className="mb-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Productos con precio" value={count(totals.value.products)} />
          <Stat label="Cartas de PedidosYa" value={count(totals.value.vendorsWithMenu)} />
          <Stat label="Lugares para comer" value={count(places.value.total)} />
          <Stat label="Última carta leída" value={totals.value.lastMenuObservedAt ? shortDate(totals.value.lastMenuObservedAt) : '—'} />
        </dl>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="quien" className={PANEL}>
          <SectionHeading id="quien" title="Quién lo hace" />
          <p>
            {SITE.owner} hace y mantiene {SITE.name}. Responde por lo que se publica acá.
          </p>
          <p>
            Es uno de los cuatro sitios de{' '}
            <a href={FAMILY.page} className={LINK}>
              {FAMILY.name}
            </a>
            , junto con Cambio Uruguay, Con la tuya y Trama.
          </p>
          <p>
            El código está{' '}
            <a href={SITE.repo} className={LINK}>
              en GitHub
            </a>
            : cualquiera puede ver cómo se arma cada página.
          </p>
        </section>

        <section aria-labelledby="datos" className={PANEL}>
          <SectionHeading id="datos" title="De dónde salen los datos" />
          <ul className="list-disc space-y-2 pl-5">
            <li>Precios: las cartas que los locales publican en PedidosYa, en su web o en su Instagram. Cada precio dice qué día lo leímos.</li>
            <li>Nombre, dirección, horario y puntaje: Google Maps. Algunos teléfonos: OpenStreetMap.</li>
            <li>
              Descuentos con tarjeta:{' '}
              <a href={ALL_CARD_DISCOUNTS} className={LINK}>
                Cambio Uruguay
              </a>
              .
            </li>
            <li>
              Opiniones de los{' '}
              <Link href="/tops" className={LINK}>
                tops
              </Link>
              : conversaciones públicas de Reddit, YouTube y la prensa, con el enlace a cada una.
            </li>
          </ul>
        </section>

        <section aria-labelledby="ia" className={PANEL}>
          <SectionHeading id="ia" title="Qué hace la IA" />
          <p>Una IA agrupa los nombres de las cartas en platos, describe cada plato, lee las cartas publicadas como foto y resume los videos.</p>
          <p>
            También redacta la{' '}
            <Link href="/novedades" className={LINK}>
              nota de la semana
            </Link>
            . Los hechos los eligen reglas fijas y un control automático frena las cifras que no están en los datos. Ninguna persona la lee antes de publicarla, y la nota lo dice.
          </p>
          <p>La IA puede equivocarse. Cuando una carta se leyó de una foto, la página del local lo avisa.</p>
        </section>

        <section aria-labelledby="orden" className={PANEL}>
          <SectionHeading id="orden" title="Cómo ordenamos y cómo se paga" />
          <p>Ningún local paga por aparecer ni por subir en una lista. El orden sale del precio, la distancia, el puntaje o las opiniones, y cada lista dice cuál usa.</p>
          <p>
            El sitio muestra anuncios de Google para cubrir sus costos. Los anuncios no cambian el orden. Más detalles en{' '}
            <Link href="/privacidad" className={LINK}>
              privacidad y anuncios
            </Link>
            .
          </p>
          <p>{SITE.name} no vende comida, no toma pedidos y no está afiliado a PedidosYa ni a Google.</p>
        </section>

        <section aria-labelledby="errores" className={`${PANEL} md:col-span-2`}>
          <SectionHeading id="errores" title="Cómo corregimos un error" />
          <p>
            Un precio cambia entre una lectura y la siguiente. Si ves un dato mal, avisanos desde{' '}
            <Link href="/contacto" className={LINK}>
              contacto
            </Link>
            . Si es tu local, podés pedir que corrijamos o saquemos lo que no corresponde.
          </p>
        </section>
      </div>
    </>
  );
}
