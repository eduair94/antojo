/** The sentence that says what people like about each place, from their own words. */
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import type { TopEntry } from '../../lib/tops/schema';
import { mapLimit } from '../taxonomy/claude';
import { IN_FLIGHT, ask } from './ask';
import type { RawVote } from './common';
import { printable } from './sentence';

export interface Quote {
  stance: RawVote['stance'];
  /** Year. */
  at: string;
  text: string;
}

/** A business and its entries: one in each ranking it is in. */
export interface Described {
  food: string;
  entries: TopEntry[];
  quotes: Quote[];
}

/** Fewer than this and a sentence would be one person's comment. */
const MIN_QUOTES = 3;
const BATCH = 6;

const Answer = z.object({ places: z.array(z.object({ i: z.number().int(), why: z.string().nullable() })) });

const SYSTEM = `Escribís una frase para un ranking uruguayo de dónde comer cada comida, hecho con opiniones de gente en Internet. Para cada local te damos la comida y lo que dijeron.

why: qué destacan de esa comida ahí y, si varios lo repiten, qué le critican. Una sola oración de 8 a 24 palabras, en español rioplatense neutro, en presente, que empiece por lo concreto (el pan, la masa, la cocción, el tamaño, el precio, un plato puntual).

Reglas:
- Solo lo que dicen los textos, y solo de ese local: un comentario puede hablar de varios. Nada inventado.
- Tiene que salir de por lo menos dos personas. Si los textos no dicen nada concreto ("es la mejor", "va X"), null.
- Son opiniones: "destacan", "la eligen por", "algunos la notan". Variá el arranque entre locales; no empieces todas igual.
- Nunca higiene, salud, intoxicaciones, problemas legales, empleados, dueños, precios en pesos ni promociones viejas.
- Sin nombre del local, sin citas textuales, sin nombres de usuarios, sin comillas, sin signos de exclamación, sin punto final.`;

export async function describe(wanted: readonly Described[]): Promise<void> {
  const todo = wanted.filter(({ quotes }) => quotes.length >= MIN_QUOTES);
  const batches = Array.from({ length: Math.ceil(todo.length / BATCH) }, (_, batch) => todo.slice(batch * BATCH, (batch + 1) * BATCH));
  let failed = 0;
  await mapLimit(batches, IN_FLIGHT, async (batch) => {
    const content = batch
      .map(
        ({ entries, food, quotes }, i) =>
          `[${i}] ${entries[0].name} · ${food}\n${quotes.map(({ stance, at, text }) => `- (${stance}, ${at}) ${text.replace(/\s+/g, ' ')}`).join('\n')}`,
      )
      .join('\n\n');
    try {
      const { answer } = await ask(
        { max_tokens: 6000, system: SYSTEM, output_config: { effort: 'low', format: zodOutputFormat(Answer) }, messages: [{ role: 'user', content }] },
        'sonnet',
      );
      for (const { i, why } of answer?.places ?? []) for (const entry of batch[i]?.entries ?? []) entry.why = printable(why);
    } catch (error) {
      failed++;
      console.warn((error as Error).message.slice(0, 160));
    }
  });
  console.log(`${todo.length} places described, ${failed} batches failed (run again to retry them)`);
}
