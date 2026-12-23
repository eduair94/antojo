/**
 * Reads every video with Claude Haiku, one per request, and writes down which
 * places its creator gives an opinion of: .cache/creators/read/<video>.json. A
 * video already read is not sent again, unless its transcript now has times.
 *
 *   npx tsx scripts/creators/read.ts [--limit 20]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { mapLimit } from '../taxonomy/claude';
import { IN_FLIGHT, ask } from '../tops/ask';
import { CREATORS_CACHE, allVideos, flag, isTimed, type SourceVideo } from './common';

const DIR = join(CREATORS_CACHE, 'read');
/** An hour of talk. */
const MAX_SPOKEN = 60_000;
const MAX_CAPTION = 2500;

const Answer = z.object({
  opinions: z.array(
    z.object({
      name: z.string(),
      account: z.string().nullable(),
      where: z.string().nullable(),
      product: z.string().nullable(),
      verdict: z.enum(['mejor', 'bueno', 'regular', 'malo', 'muestra']),
      said: z.string(),
      second: z.number().int(),
      ad: z.string().nullable(),
      own: z.boolean(),
    }),
  ),
});

export type ReadOpinion = z.infer<typeof Answer>['opinions'][number];

/** What a video says, as kept in the cache. */
export interface ReadVideo {
  id: string;
  platform: SourceVideo['platform'];
  /** Whether it was read with the second of each phrase. */
  timed: boolean;
  opinions: ReadOpinion[];
}

const SYSTEM = `Leés un video de alguien que sale a comer en Uruguay: su texto y, si hay, lo que dice (transcripción automática, con el segundo entre corchetes). Anotás de qué locales de comida de Uruguay opina y qué dice de cada uno, para mostrar el video en la página de ese local.

Una entrada por local. Si no visita ni opina de ningún local de comida de Uruguay (recetas, supermercados, sorteos de productos, viajes a otro país, un evento de un día con entradas), lista vacía.

- name: el nombre del local bien escrito. La transcripción oye mal los nombres: si el texto o una cuenta mencionada lo escriben, usá ese. Nunca una zona, un plato, una feria ni un nombre que no aparezca. Si no se sabe cómo se llama, no lo anotes.
- account: la cuenta (@) que el texto menciona y que es la de ese local, sin @. Null si no hay o si es de otra persona o marca.
- where: la dirección, el barrio o la ciudad que da para ese local, o null.
- product: lo principal que come ahí, en pocas palabras ("chivito al plato"), o null.
- verdict: "mejor" (dice que ese local es el mejor o su favorito, o le pone 9 o más de 10; que un plato sea su preferido de la carta es "bueno"), "bueno" (le gusta, lo recomienda), "regular" (le ve peros importantes, 5 o 6 de 10), "malo" (no le gusta, no vuelve), "muestra" (lo muestra o cuenta qué hay, sin decir si le gustó).
- said: qué opina, en una sola oración de 6 a 22 palabras, con tus palabras, en tercera persona y en presente, que empiece por el verbo o por lo concreto ("Destaca la carne jugosa, aunque el pan le resulta seco"). Solo lo que dice el video sobre ese local. Si da una nota, incluila. Sin el nombre del local ni del creador, sin comillas, sin exclamaciones, sin punto final, sin precios, sin promociones, entradas ni horarios, y sin mencionar el video.
- second: el segundo en que empieza a hablar de ese local, según las marcas; 0 si no hay marcas o es desde el principio.
- ad: las palabras exactas del video (copiadas tal cual, de 2 a 12) en que declara que es publicidad, #ad, canje, colaboración o invitación de ese local, que sortea algo junto con él o que da un código de descuento propio. Null si no lo declara: que suene a aviso, que sea la inauguración o que enlace al local no alcanza.
- own: true si el local es de quien hace el video o trabaja ahí.

Dudá de la ironía. No deduzcas una opinión del entusiasmo del texto: si solo describe, "muestra".`;

const file = ({ platform, id }: Pick<SourceVideo, 'platform' | 'id'>) => join(DIR, `${platform}-${id}.json`);

export function allRead(): ReadVideo[] {
  if (!existsSync(DIR)) return [];
  return readdirSync(DIR).map((name) => JSON.parse(readFileSync(join(DIR, name), 'utf8')) as ReadVideo);
}

async function main() {
  mkdirSync(DIR, { recursive: true });
  const todo = allVideos()
    .filter((video) => !existsSync(file(video)) || (isTimed(video) && !(JSON.parse(readFileSync(file(video), 'utf8')) as ReadVideo).timed))
    .slice(0, Number(flag('--limit') ?? Infinity));
  console.log(`${todo.length} videos to read`);
  let done = 0;
  let failed = 0;
  await mapLimit(todo, IN_FLIGHT, async (video) => {
    try {
      const { answer } = await ask({
        max_tokens: 8000,
        system: SYSTEM,
        output_config: { effort: 'low', format: zodOutputFormat(Answer) },
        messages: [
          {
            role: 'user',
            content:
              `Video de ${video.creator} (${video.platform}, ${video.at})\n\nTexto: ${video.caption.slice(0, MAX_CAPTION) || '(sin texto)'}\n\nLo que dice: ${video.spoken.slice(0, MAX_SPOKEN) || '(sin transcripción)'}`.toWellFormed(),
          },
        ],
      });
      if (!answer) throw new Error('no answer');
      writeFileSync(file(video), JSON.stringify({ id: video.id, platform: video.platform, timed: isTimed(video), opinions: answer.opinions } satisfies ReadVideo));
    } catch (error) {
      failed++;
      if (failed <= 10) console.warn(`${video.platform} ${video.id}: ${(error as Error).message.slice(0, 160)}`);
    }
    if (++done % 100 === 0) console.log(`${done}/${todo.length}`);
  });
  console.log(`${done - failed} videos read, ${failed} failed (run again to retry them)`);
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('creators/read.ts')) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
