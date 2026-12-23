import { SectionHeading } from '@/components/layout/page-header';

/** How the rankings are made, for readers. The rules live in scripts/tops/rank.ts: change both. */
export function TopMethod({ brands = false }: { brands?: boolean }) {
  return (
    <section aria-labelledby="metodo" className="mb-12">
      <SectionHeading id="metodo" title="Cómo lo hacemos" />
      <div className="max-w-2xl space-y-3 text-muted-foreground">
        <p>
          Juntamos conversaciones públicas donde la gente de Uruguay discute dónde comer, videos de quienes salen a probar, concursos y notas de prensa. Un modelo de IA lee cada
          comentario y lo que se dice en cada video, y anota qué local recomienda o critica y para qué comida. Nosotros contamos.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Cada persona cuenta una vez por local, aunque lo repita en diez conversaciones.</li>
          <li>Pesa más el comentario que otros votaron, el jurado de un concurso y lo reciente: a los tres años, una opinión vale la mitad.</li>
          <li>Las críticas restan. Hacen falta tres opiniones para aparecer, cuatro para el nivel A y seis para el S.</li>
          <li>Si las críticas les ganan a las recomendaciones, el local no figura.</li>
          <li>Los locales que Google Maps marca como cerrados, o que ya no encontramos, quedan afuera.</li>
          {brands ? <li>Las marcas envasadas compiten con los locales, porque la gente las compara entre sí.</li> : null}
        </ul>
        <p>
          Nadie paga por aparecer ni por subir. Son opiniones, no una degustación nuestra: la mayoría viene de Montevideo, y un lugar excelente del interior puede faltar porque
          casi nadie lo nombró en Internet.
        </p>
      </div>
    </section>
  );
}
