import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { PageHeader, SectionHeading } from '@/components/layout/page-header';
import { FOLLOWS_PATH } from '@/lib/follow/ids';
import { FEEDBACK_HASH, FEEDBACK_HEADING } from '@/lib/feedback';
import { MIN_VOTES } from '@/lib/ratings';
import { SITE } from '@/lib/site';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Privacidad y anuncios',
  description: `Qué datos guarda ${SITE.name}, qué miden las estadísticas y cómo funcionan los anuncios de Google en el sitio.`,
  path: '/privacidad',
});

const LINK = 'font-medium text-primary underline underline-offset-4 hover:text-primary/80';

export default function PrivacyPage() {
  return (
    <>
      <Breadcrumbs
        items={[
          { name: 'Inicio', href: '/' },
          { name: 'Privacidad y anuncios', href: '/privacidad' },
        ]}
      />
      <PageHeader title="Privacidad y anuncios" lede={`${SITE.name} se puede usar sin cuenta. Esto es lo que guarda, lo que mide y lo que muestra.`} />

      <div className="max-w-3xl space-y-10 text-base leading-relaxed">
        <section aria-labelledby="datos" className="space-y-3">
          <SectionHeading id="datos" title="Lo que queda en tu navegador" />
          <p>
            Las direcciones de entrega que agregás, tus favoritos, lo que marcaste como probado, tus calificaciones, los tops que armás, tus búsquedas recientes, los bancos y
            tarjetas que elegiste y qué platos exóticos ya te mostramos se guardan en este navegador (almacenamiento local). No salen de tu equipo salvo que inicies sesión, con
            estas excepciones: tus calificaciones viajan sin tu nombre (más abajo decimos cómo); al abrir tus favoritos le preguntamos a nuestro servidor el precio y los contactos
            de hoy de esos locales y platos, sin decirle quién sos y sin guardar la lista. Si elegiste tus tarjetas, el buscador recibe cuáles son para ordenar los precios y no las
            guarda. Nunca te pedimos el número de una tarjeta. Si pusiste tu dirección, para buscar qué locales te quedan cerca le mandamos sólo el punto del mapa, redondeado (a
            unos 100 metros en la página de un plato, a unos 10 en el buscador), sin la calle ni quién sos. Para ubicar una calle, tu búsqueda pasa por el servicio de direcciones
            del Estado (IDE Uruguay) o por OpenStreetMap, también sin decirles quién sos. Si tocás «Usar mi ubicación» o movés el punto en el mapa, esos servicios reciben el punto
            exacto para decirnos qué calle es. Las coordenadas se borran de toda dirección web que se mide.
          </p>
        </section>

        <section aria-labelledby="cuenta" className="space-y-3">
          <SectionHeading id="cuenta" title="Si iniciás sesión" />
          <p>
            Podés entrar con Google o con un enlace que te mandamos por correo; en los dos casos la cuenta la maneja Google Firebase, que guarda tu correo (y tu nombre y foto, si
            entrás con Google). Ahí guardamos tu libreta de direcciones, tus favoritos, lo que probaste, tus tops y qué tarjetas elegiste, para verlos en otros dispositivos. Sólo
            vos podés leerlos. Tu correo lo usamos sólo para que entres y, si seguís algo, para los avisos. Para borrar todo, cerrá sesión y{' '}
            <a href={FEEDBACK_HASH.suggestion} className={LINK}>
              escribinos
            </a>
            .
          </p>
          <p>
            Un top tuyo es privado hasta que creás su enlace. Entonces cualquiera con el enlace ve el título, los lugares o platos, tus notas y el nombre que elegiste para
            firmarlo; nunca tu correo. Antes de publicarlo te mostramos esa firma: te sugerimos tu primer nombre y podés cambiarlo o dejarla vacía. Les pedimos a los buscadores que
            no lo muestren. Lo dejás de compartir cuando quieras: la página desaparece en un minuto (cinco como mucho) y la imagen del enlace en diez como mucho, aunque una app de
            mensajes puede guardar su propia copia de la vista previa.
          </p>
        </section>

        <section aria-labelledby="avisos" className="space-y-3">
          <SectionHeading id="avisos" title="Si seguís un local, una comida o una búsqueda" />
          <p>
            En nuestro servidor guardamos qué seguís, tu correo y, si activás las notificaciones, la dirección que tu navegador nos da para mandártelas. Lo usamos sólo para
            avisarte cuando algo cambia, un aviso por día como máximo. Si seguís una búsqueda cerca de tu dirección, guardamos el barrio o la ciudad, nunca el punto. Cada correo
            trae un enlace para no recibir más. En{' '}
            <Link href={FOLLOWS_PATH} className={LINK}>
              tus avisos
            </Link>{' '}
            podés pausarlos, apagarlos o dejar de seguir todo: ahí borramos tu correo y tus dispositivos en el momento (al día siguiente, si sacaste las cosas de a una), y de las
            copias de seguridad en siete días.
          </p>
        </section>

        <section aria-labelledby="calificaciones" className="space-y-3">
          <SectionHeading id="calificaciones" title="Si calificás un plato" />
          <p>
            No hace falta una cuenta. Tu navegador crea un número al azar y lo manda con cada calificación, para que puedas cambiarla o sacarla. En nuestro servidor guardamos el
            plato, la carita que elegiste, la fecha y una huella de ese número, que no dice quién sos.
          </p>
          <p>
            Si sacás tu calificación, deja de contar. Quedan el plato, la fecha y la huella, sin la carita, para que nadie vote dos veces. No guardamos tu dirección IP. Para frenar
            los votos repetidos, el servidor recuerda otra huella, la de tu conexión, sólo en su memoria. Mostramos el resultado de un plato desde {MIN_VOTES} calificaciones, sin
            decir quién votó.
          </p>
        </section>

        <section aria-labelledby="mensajes" className="space-y-3">
          <SectionHeading id="mensajes" title="Si nos escribís" />
          <p>
            Lo que mandás desde «{FEEDBACK_HEADING}» (una sugerencia o un error) lo guardamos para leerlo y mejorar el sitio, con tu correo si lo dejás: lo usamos sólo para
            responderte. En un reporte de error podés adjuntar datos técnicos: la página sin su búsqueda, la versión del sitio, el navegador, el tamaño de la pantalla, el idioma y
            la hora. No guardamos tu dirección IP. Para que borremos un mensaje tuyo, pedilo desde el mismo formulario.
          </p>
          <p>
            Un reporte de error de un producto es anónimo. Guardamos el producto, la página, qué está mal y lo que escribas. Una IA (Claude, de Anthropic) lo compara con la carta
            que publica el local.
          </p>
        </section>

        <section aria-labelledby="medicion" className="space-y-3">
          <SectionHeading id="medicion" title="Estadísticas de uso" />
          <p>
            Contamos visitas y búsquedas con Google Analytics, y Microsoft Clarity graba cómo se usa el sitio (clics, desplazamiento, sin lo que escribís en los campos) para
            encontrar lo que confunde. Los errores del sitio llegan a Sentry. Ninguno recibe la ubicación de tu dirección de entrega: la sacamos de los enlaces antes de medir y
            Clarity no graba las páginas que la incluyen. Sirven para saber qué platos se buscan y qué páginas mejorar.
          </p>
        </section>

        <section aria-labelledby="anuncios" className="space-y-3">
          <SectionHeading id="anuncios" title="Anuncios" />
          <p>
            {SITE.name} muestra anuncios de Google AdSense para cubrir sus costos. Google y sus socios usan cookies para mostrar anuncios según tus visitas a este y a otros sitios.
            Los anuncios nunca cambian el orden de los platos ni de los precios: ese orden sale de las cartas.
          </p>
          <ul className="list-disc space-y-1 pl-6">
            <li>
              <a href="https://policies.google.com/technologies/partner-sites?hl=es" className={LINK} rel="noopener noreferrer" target="_blank">
                Cómo usa Google la información de los sitios que usan sus servicios
              </a>
            </li>
            <li>
              <a href="https://adssettings.google.com/" className={LINK} rel="noopener noreferrer" target="_blank">
                Desactivar los anuncios personalizados en la configuración de anuncios de Google
              </a>
            </li>
            <li>
              <a href="https://www.aboutads.info/choices/" className={LINK} rel="noopener noreferrer" target="_blank">
                Desactivar las cookies de otros proveedores en aboutads.info
              </a>
            </li>
          </ul>
        </section>

        <section aria-labelledby="contacto" className="space-y-3">
          <SectionHeading id="contacto" title="Contacto" />
          <p>
            {SITE.name} es un proyecto de código abierto de{' '}
            <a href="https://cambio-uruguay.com" className={LINK}>
              Cambio Uruguay
            </a>
            . Para cualquier consulta sobre tus datos,{' '}
            <a href={FEEDBACK_HASH.suggestion} className={LINK}>
              escribinos
            </a>{' '}
            o abrí un pedido en{' '}
            <a href={SITE.repo} className={LINK} rel="noopener noreferrer" target="_blank">
              el repositorio
            </a>
            .
          </p>
        </section>
      </div>
    </>
  );
}
