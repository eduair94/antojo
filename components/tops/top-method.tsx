import type { ReactNode } from 'react';
import { SectionHeading } from '@/components/layout/page-header';
import type { TopView } from '@/lib/tops/schema';

const Rules = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;

/** How the rankings are made, for readers. The rules live in scripts/tops/rank.ts, broad.ts and carta.ts: change both. */
export function TopMethod({ brands = false, view = 'gente' }: { brands?: boolean; view?: TopView | 'carta' }) {
  return (
    <section aria-labelledby="metodo" className="mb-12">
      <SectionHeading id="metodo" title="Cómo lo hacemos" />
      <div className="max-w-2xl space-y-3 text-muted-foreground">
        {view === 'carta' ? (
          <>
            <p>
              De esto casi nadie discute en Internet, así que no alcanza para un top de opiniones. Partimos de las cartas: buscamos quién lo vende, en PedidosYa o en la carta
              propia del lugar, y comparamos esos lugares.
            </p>
            <Rules>
              <li>La mitad es el puntaje de Google Maps. Es del lugar entero, no de este producto, y hacen falta cien reseñas para que cuente.</li>
              <li>Casi un tercio es lo que la gente dice de este producto en Reddit, YouTube y la prensa, cuando alguien lo nombró.</li>
              <li>El resto es la carta: suma tener varias versiones y que PedidosYa lo marque entre lo más pedido del local.</li>
              <li>Entra también un lugar que la gente recomienda para esto, aunque no figure en la carta que leímos.</li>
              <li>Si las críticas les ganan a las recomendaciones, el local no figura. Los cerrados tampoco.</li>
            </Rules>
            <p>Nadie paga por aparecer ni por subir. No los probamos nosotros: sirve para saber por dónde empezar.</p>
          </>
        ) : view === 'fuentes' ? (
          <>
            <p>
              Cruzamos tres fuentes: el puntaje de Google Maps, lo que la gente recomienda o critica en Reddit y YouTube, y los concursos y notas de prensa. Arriba quedan los
              lugares en los que coinciden.
            </p>
            <Rules>
              <li>Google Maps pesa la mitad, la gente en Internet algo más de un tercio, y la prensa el resto.</li>
              <li>Un 4,8 con miles de reseñas vale más que un 5 con pocas. Hacen falta cien reseñas para aparecer.</li>
              <li>Entran también lugares que nadie nombró en Internet, si se dedican a esta comida. Para el nivel S tiene que coincidir más de una fuente.</li>
              <li>El puntaje de Google es del lugar entero: cuenta la atención y el ambiente, no solo la comida.</li>
              <li>Si en Internet las críticas les ganan a las recomendaciones, el local no figura. Los cerrados tampoco.</li>
            </Rules>
            <p>Nadie paga por aparecer ni por subir. PedidosYa no publica puntajes de sus locales, por eso no está entre las fuentes.</p>
          </>
        ) : (
          <>
            <p>
              Juntamos conversaciones públicas donde la gente de Uruguay discute dónde comer, videos de quienes salen a probar, concursos y notas de prensa. Un modelo de IA lee
              cada comentario y lo que se dice en cada video, y anota qué local recomienda o critica y para qué comida. Nosotros contamos.
            </p>
            <Rules>
              <li>Cada persona cuenta una vez por local, aunque lo repita en diez conversaciones.</li>
              <li>Pesa más el comentario que otros votaron, el jurado de un concurso y lo reciente: a los tres años, una opinión vale la mitad.</li>
              <li>Las críticas restan. Hacen falta tres opiniones para aparecer, cuatro para el nivel A y seis para el S.</li>
              <li>Si las críticas les ganan a las recomendaciones, el local no figura.</li>
              <li>Los locales que Google Maps marca como cerrados, o que ya no encontramos, quedan afuera.</li>
              {brands ? <li>Las marcas envasadas compiten con los locales, porque la gente las compara entre sí.</li> : null}
            </Rules>
            <p>
              Nadie paga por aparecer ni por subir. Son opiniones, no una degustación nuestra: la mayoría viene de Montevideo, y un lugar excelente del interior puede faltar porque
              casi nadie lo nombró en Internet.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
