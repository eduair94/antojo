import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { FEEDBACK_HASH } from '@/lib/feedback';
import { pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMetadata({
  title: 'Contacto',
  description: `Cómo escribirle a ${SITE.name}: avisar de un precio o un dato mal, corregir la página de tu local o proponer una mejora. Responsable: ${SITE.owner}.`,
  path: '/contacto',
});

const PANEL = 'flex h-full flex-col items-start gap-3 rounded-2xl border border-border bg-card p-5 sm:p-6';

export default function ContactPage() {
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Contacto', href: '/contacto' },
        ]}
      />
      <PageHeader title="Contacto" lede={`El responsable de ${SITE.name} es ${SITE.owner}. Elegí el camino que va con tu mensaje.`} />
      <p className="mb-6 rounded-xl bg-secondary p-4 text-secondary-foreground">
        {SITE.name} no toma pedidos. Si tenés un problema con una compra, hablá con el local o con la app donde pediste.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        <section aria-labelledby="error" className={PANEL}>
          <h2 id="error" className="text-xl font-bold">
            Un dato está mal
          </h2>
          <p>Un precio viejo, un teléfono que no es, un local que cerró. Contanos qué página es.</p>
          <Button className="mt-auto h-10" asChild>
            <a href={FEEDBACK_HASH.bug}>Reportar un error</a>
          </Button>
        </section>
        <section aria-labelledby="idea" className={PANEL}>
          <h2 id="idea" className="text-xl font-bold">
            Tenés una idea
          </h2>
          <p>Un plato que no encontrás, un filtro que falta, algo que te costó entender.</p>
          <Button variant="outline" className="mt-auto h-10" asChild>
            <a href={FEEDBACK_HASH.suggestion}>Enviar una sugerencia</a>
          </Button>
        </section>
        <section aria-labelledby="correo" className={PANEL}>
          <h2 id="correo" className="text-xl font-bold">
            Es tu local, o es otra cosa
          </h2>
          <p>Para corregir o sacar datos de tu local, prensa o temas legales, escribí por correo. Poné el enlace de la página.</p>
          <Button variant="outline" className="mt-auto h-10" asChild>
            <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
          </Button>
        </section>
      </div>
    </>
  );
}
