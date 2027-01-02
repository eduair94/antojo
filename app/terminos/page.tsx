import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMetadata({
  title: 'Términos de uso',
  description: `Qué es ${SITE.name} y qué no es, qué esperar de los precios, las opiniones y los descuentos, y de quién son las fotos, las marcas y los datos.`,
  path: '/terminos',
});

const LINK = 'font-medium text-primary underline underline-offset-4 hover:text-primary/80';
const PANEL = 'space-y-3 rounded-2xl border border-border bg-card p-5 sm:p-6';

export default function TermsPage() {
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Términos de uso', href: '/terminos' },
        ]}
      />
      <PageHeader title="Términos de uso" lede={`${SITE.name} es gratis y se puede usar sin cuenta. Responsable: ${SITE.owner}. Vigentes desde el 1 de enero de 2027.`} />
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="precios" className={PANEL}>
          <SectionHeading id="precios" title="Los precios son una referencia" />
          <p>Confirmá el precio con el local antes de pedir. El que mostramos es el que leímos en su carta en la fecha que figura al lado, y puede haber cambiado.</p>
          <p>No incluye el envío, los agregados ni los descuentos de los bancos.</p>
        </section>
        <section aria-labelledby="pedidos" className={PANEL}>
          <SectionHeading id="pedidos" title="No vendemos ni entregamos comida" />
          <p>El pedido, el pago, la entrega y los reclamos son entre vos y el local o la app donde comprás.</p>
          <p>La zona de envío que mostramos es una estimación. El local la confirma.</p>
        </section>
        <section aria-labelledby="salud" className={PANEL}>
          <SectionHeading id="salud" title="Alergias y celiaquía" />
          <p>Si tenés alergia o celiaquía, preguntale siempre al local. Mostramos lo que dice la carta, y no controlamos ingredientes ni contaminación cruzada.</p>
        </section>
        <section aria-labelledby="opiniones" className={PANEL}>
          <SectionHeading id="opiniones" title="Las opiniones son de quien las da" />
          <p>Los tops cuentan opiniones públicas. Los videos son de sus creadores. Los resúmenes los hace una IA y pueden tener errores.</p>
          <p>
            Si un texto habla de vos o de tu local y no es correcto, escribinos desde{' '}
            <Link href="/contacto" className={LINK}>
              contacto
            </Link>
            .
          </p>
        </section>
        <section aria-labelledby="derechos" className={PANEL}>
          <SectionHeading id="derechos" title="De quién es cada cosa" />
          <p>Las fotos, los logos y las marcas son de cada local. Los datos de OpenStreetMap tienen la licencia ODbL.</p>
          <p>
            El código de {SITE.name} tiene la licencia MIT y está{' '}
            <a href={SITE.repo} className={LINK}>
              en GitHub
            </a>
            . Para usar los datos, mirá los límites de la{' '}
            <Link href="/desarrolladores" className={LINK}>
              API
            </Link>
            .
          </p>
        </section>
        <section aria-labelledby="uso" className={PANEL}>
          <SectionHeading id="uso" title="Lo que publicás vos" />
          <p>Podés compartir tops y calificar platos. No publiques insultos, datos de otras personas ni publicidad. Podemos sacar lo que no cumpla esto.</p>
          <p>
            Qué guardamos de vos está en{' '}
            <Link href="/privacidad" className={LINK}>
              privacidad y anuncios
            </Link>
            .
          </p>
        </section>
      </div>
    </>
  );
}
